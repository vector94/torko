import statistics as _stats
import uuid
from contextlib import asynccontextmanager
from dotenv import load_dotenv
load_dotenv()
from datetime import datetime
from typing import List, Optional

from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from analysis.risk_score import DEFAULT_WEIGHTS, compute_risk
from analysis.trends import compute_trends
from db.schema import get_db, init_db
from pipeline.aggregator import aggregate_value
from pipeline.runner import run_analysis_job


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="Torko", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------

class AnalyseRequest(BaseModel):
    github_url: str
    releases: List[str]
    tools: List[str] = ["ck"]


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.post("/analyse")
async def analyse(req: AnalyseRequest, background_tasks: BackgroundTasks):
    if not req.releases:
        raise HTTPException(400, "Provide at least one release tag.")
    if not req.github_url.startswith("https://github.com/"):
        raise HTTPException(400, "Only GitHub URLs are supported.")

    project_id = _project_id(req.github_url)
    job_id = str(uuid.uuid4())
    now = datetime.utcnow().isoformat()

    with get_db() as conn:
        conn.execute(
            "INSERT OR IGNORE INTO projects (id, name, github_url, created_at) VALUES (?,?,?,?)",
            (project_id, project_id, req.github_url, now),
        )
        conn.execute(
            """INSERT INTO jobs (id, project_id, status, progress, releases, tools, created_at, updated_at)
               VALUES (?,?,'queued','Queued',?,?,?,?)""",
            (job_id, project_id, ",".join(req.releases), ",".join(req.tools), now, now),
        )

    background_tasks.add_task(
        run_analysis_job, job_id, project_id, req.github_url, req.releases, req.tools
    )
    return {"job_id": job_id, "status": "queued", "project_id": project_id}


@app.get("/jobs/{job_id}")
async def get_job(job_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Job not found.")
    return dict(row)


@app.get("/projects")
async def list_projects():
    with get_db() as conn:
        rows = conn.execute(
            """SELECT p.id, p.name, p.github_url, p.created_at,
                      GROUP_CONCAT(DISTINCT m.release) AS releases,
                      COUNT(DISTINCT m.class)           AS total_classes,
                      COUNT(DISTINCT m.module)          AS total_modules
               FROM projects p
               LEFT JOIN metrics m ON m.project_id = p.id
               GROUP BY p.id
               ORDER BY p.created_at DESC"""
        ).fetchall()
    return [dict(r) for r in rows]


@app.delete("/projects/{project_id}")
async def delete_project(project_id: str):
    with get_db() as conn:
        exists = conn.execute(
            "SELECT id FROM projects WHERE id=?", (project_id,)
        ).fetchone()
        if not exists:
            raise HTTPException(404, "Project not found.")
        conn.execute("DELETE FROM metrics WHERE project_id=?", (project_id,))
        conn.execute("DELETE FROM jobs    WHERE project_id=?", (project_id,))
        conn.execute("DELETE FROM projects WHERE id=?",        (project_id,))
    return {"deleted": project_id}


@app.get("/releases/{project_id}")
async def get_releases(project_id: str):
    with get_db() as conn:
        rows = conn.execute(
            "SELECT DISTINCT release FROM metrics WHERE project_id=? ORDER BY release",
            (project_id,),
        ).fetchall()
    return [r["release"] for r in rows]


@app.get("/modules/{project_id}/{release}")
async def get_modules(project_id: str, release: str):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric,
                      AVG(value) AS mean_value,
                      SUM(value) AS sum_value,
                      COUNT(DISTINCT class) AS class_count
               FROM metrics
               WHERE project_id=? AND release=?
               GROUP BY module, metric
               ORDER BY module, metric""",
            (project_id, release),
        ).fetchall()

    modules: dict = {}
    for r in rows:
        m = r["module"]
        if m not in modules:
            modules[m] = {"module": m, "class_count": r["class_count"]}
        modules[m][r["metric"]] = aggregate_value(r["metric"], r["mean_value"], r["sum_value"])
    return list(modules.values())


@app.get("/structure/{project_id}/{release}")
async def get_structure(project_id: str, release: str):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT group_name, module,
                      COUNT(DISTINCT class) AS class_count,
                      SUM(CASE WHEN metric='loc' THEN value ELSE 0 END) AS loc
               FROM metrics
               WHERE project_id=? AND release=?
               GROUP BY group_name, module
               ORDER BY group_name, module""",
            (project_id, release),
        ).fetchall()

    groups: dict = {}
    for r in rows:
        g = r["group_name"] or "root"
        if g not in groups:
            groups[g] = {"group": g, "modules": []}
        groups[g]["modules"].append({
            "module": r["module"],
            "class_count": r["class_count"],
            "loc": r["loc"] or 0,
        })

    return sorted(groups.values(), key=lambda g: (g["group"] == "root", g["group"]))


@app.get("/heatmap/{project_id}/{release}")
async def get_heatmap(project_id: str, release: str):
    from pipeline.aggregator import SUM_METRICS
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric, value
               FROM metrics
               WHERE project_id=? AND release=?""",
            (project_id, release),
        ).fetchall()

    # Group raw values per module per metric
    raw: dict = {}
    for r in rows:
        raw.setdefault(r["module"], {}).setdefault(r["metric"], []).append(r["value"])

    result = []
    for module, metrics in raw.items():
        data = []
        for metric, values in metrics.items():
            vs = sorted(v for v in values if v is not None)
            if not vs:
                continue
            n        = len(vs)
            mean_val = _stats.mean(vs)
            sd_val   = _stats.stdev(vs) if n > 1 else 0.0
            q1       = _quantile(vs, 0.25)
            q3       = _quantile(vs, 0.75)
            data.append({
                "x":      metric,
                "mean":   round(mean_val, 2),
                "median": round(_quantile(vs, 0.50), 2),
                "p90":    round(_quantile(vs, 0.90), 2),
                "max":    round(vs[-1], 2),
                "sum":    round(sum(vs), 2),
                "sd":     round(sd_val, 2),
                "iqr":    round(q3 - q1, 2),
                "cv":     round(sd_val / mean_val, 3) if mean_val != 0 else None,
            })
        result.append({"id": module, "data": data})
    return result


@app.get("/drilldown/{project_id}/{release}/{module}")
async def get_drilldown(project_id: str, release: str, module: str):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT class, package, metric, value, tool
               FROM metrics
               WHERE project_id=? AND release=? AND module=?
               ORDER BY class, metric""",
            (project_id, release, module),
        ).fetchall()

    classes: dict = {}
    for r in rows:
        c = r["class"]
        if c not in classes:
            classes[c] = {"class": c, "package": r["package"]}
        classes[c][f"{r['tool']}_{r['metric']}"] = r["value"]
    return list(classes.values())


@app.get("/trends/{project_id}")
async def get_trends(project_id: str, metric: str = "cbo"):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT release, module, value
               FROM metrics
               WHERE project_id=? AND metric=?
               ORDER BY release""",
            (project_id, metric),
        ).fetchall()

    # Group raw values per module per release
    raw: dict = {}
    for r in rows:
        raw.setdefault(r["module"], {}).setdefault(r["release"], []).append(r["value"])

    result = []
    for module, releases in raw.items():
        data = []
        for release, values in releases.items():
            vs = sorted(v for v in values if v is not None)
            if not vs:
                continue
            n        = len(vs)
            mean_val = _stats.mean(vs)
            sd_val   = _stats.stdev(vs) if n > 1 else 0.0
            q1       = _quantile(vs, 0.25)
            q3       = _quantile(vs, 0.75)
            data.append({
                "x":      release,
                "mean":   round(mean_val, 2),
                "median": round(_quantile(vs, 0.50), 2),
                "p90":    round(_quantile(vs, 0.90), 2),
                "max":    round(vs[-1], 2),
                "sum":    round(sum(vs), 2),
                "sd":     round(sd_val, 2),
                "iqr":    round(q3 - q1, 2),
                "cv":     round(sd_val / mean_val, 3) if mean_val != 0 else 0,
            })
        result.append({"id": module, "data": sorted(data, key=lambda p: p["x"])})
    return result


@app.get("/risk/{project_id}/{release}")
async def get_risk(
    project_id: str,
    release: str,
    w_cbo: float = DEFAULT_WEIGHTS["cbo"],
    w_wmc: float = DEFAULT_WEIGHTS["wmc"],
    w_lcom: float = DEFAULT_WEIGHTS["lcom_star"],
    w_loc: float = DEFAULT_WEIGHTS["loc"],
    w_dit: float = DEFAULT_WEIGHTS["dit"],
    w_noc: float = DEFAULT_WEIGHTS["noc"],
    stat: str = "median",
):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric, value
               FROM metrics
               WHERE project_id=? AND release=?""",
            (project_id, release),
        ).fetchall()

    # Group raw values per module per metric
    raw: dict = {}
    for r in rows:
        raw.setdefault(r["module"], {}).setdefault(r["metric"], []).append(r["value"])

    def _pick(vs: list) -> float:
        vs = sorted(v for v in vs if v is not None)
        if not vs:
            return 0.0
        n       = len(vs)
        mean_v  = _stats.mean(vs)
        sd_v    = _stats.stdev(vs) if n > 1 else 0.0
        q1      = _quantile(vs, 0.25)
        q3      = _quantile(vs, 0.75)
        return {
            "mean":   mean_v,
            "median": _quantile(vs, 0.50),
            "p90":    _quantile(vs, 0.90),
            "max":    vs[-1],
            "sum":    sum(vs),
            "sd":     sd_v,
            "iqr":    q3 - q1,
            "cv":     sd_v / mean_v if mean_v != 0 else 0.0,
        }.get(stat, _quantile(vs, 0.50))

    # Build module × metric matrix using selected stat
    modules: dict = {
        mod: {metric: _pick(vals) for metric, vals in metrics.items()}
        for mod, metrics in raw.items()
    }

    weights = {
        "cbo": w_cbo, "wmc": w_wmc, "lcom_star": w_lcom,
        "loc": w_loc, "dit": w_dit, "noc": w_noc,
    }
    return compute_risk(modules, weights)


@app.get("/correlation/{project_id}/{release}")
async def get_correlation(project_id: str, release: str, x: str = "loc", y: str = "cbo", stat: str = "median"):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric, value
               FROM metrics
               WHERE project_id=? AND release=? AND metric IN (?,?)""",
            (project_id, release, x, y),
        ).fetchall()

    raw: dict = {}
    for r in rows:
        raw.setdefault(r["module"], {}).setdefault(r["metric"], []).append(r["value"])

    def _pick(vs: list) -> float:
        vs = sorted(v for v in vs if v is not None)
        if not vs:
            return 0.0
        n      = len(vs)
        mean_v = _stats.mean(vs)
        sd_v   = _stats.stdev(vs) if n > 1 else 0.0
        q1     = _quantile(vs, 0.25)
        q3     = _quantile(vs, 0.75)
        return {
            "mean":   mean_v,
            "median": _quantile(vs, 0.50),
            "p90":    _quantile(vs, 0.90),
            "max":    vs[-1],
            "sum":    sum(vs),
            "sd":     sd_v,
            "iqr":    q3 - q1,
            "cv":     sd_v / mean_v if mean_v != 0 else 0.0,
        }.get(stat, _quantile(vs, 0.50))

    result = []
    for module, metrics in raw.items():
        if x not in metrics or y not in metrics:
            continue
        xv = _pick(metrics[x])
        yv = _pick(metrics[y])
        result.append({"module": module, "x": round(xv, 3), "y": round(yv, 3)})
    return result


@app.get("/packages/{project_id}/{release}")
async def get_packages(project_id: str, release: str, depth: int = 4):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT package, class, metric, value
               FROM metrics
               WHERE project_id=? AND release=? AND tool='ck'
               AND LOWER(package) NOT LIKE '%test%'""",
            (project_id, release),
        ).fetchall()

    _TEST_SUFFIXES = ("Test", "Tests", "TestCase", "IT", "Spec", "Suite")

    class_pkg: dict = {}
    class_metrics: dict = {}
    for r in rows:
        cls = r["class"]
        simple = cls.rsplit(".", 1)[-1]
        if any(simple.endswith(s) for s in _TEST_SUFFIXES):
            continue
        parts = r["package"].split(".")
        pkg = ".".join(parts[:depth]) if depth and len(parts) > depth else r["package"]
        class_pkg[cls] = pkg
        if cls not in class_metrics:
            class_metrics[cls] = {}
        class_metrics[cls][r["metric"]] = r["value"]

    pkg_classes: dict = {}
    for cls, pkg in class_pkg.items():
        pkg_classes.setdefault(pkg, []).append(class_metrics[cls])

    _AGGS = [
        ("cbo",       ["mean", "median", "max"]),
        ("wmc",       ["mean", "median", "max", "sum"]),
        ("lcom_star", ["mean", "median"]),
        ("loc",       ["mean", "sum"]),
        ("rfc",       ["mean", "max"]),
        ("dit",       ["mean", "max"]),
        ("fanin",     ["mean", "sum"]),
        ("fanout",    ["mean", "sum"]),
        ("nom",       ["mean", "sum"]),
        ("nof",       ["mean", "sum"]),
    ]

    result = []
    for pkg in sorted(pkg_classes):
        classes = pkg_classes[pkg]
        row_out: dict = {"package": pkg, "num_classes": len(classes)}
        for metric, agg_types in _AGGS:
            vals = [c[metric] for c in classes if metric in c and c[metric] is not None]
            if not vals:
                continue
            for agg_type in agg_types:
                key = f"{'total' if agg_type == 'sum' else agg_type}_{metric}"
                if agg_type == "mean":
                    row_out[key] = round(_stats.mean(vals), 4)
                elif agg_type == "median":
                    row_out[key] = round(_stats.median(vals), 4)
                elif agg_type == "max":
                    row_out[key] = round(max(vals), 4)
                elif agg_type == "sum":
                    row_out[key] = round(sum(vals), 4)
        result.append(row_out)

    return sorted(result, key=lambda r: -r["num_classes"])


# ---------------------------------------------------------------------------
# Descriptive statistics endpoints
# ---------------------------------------------------------------------------

def _quantile(sv: list, q: float) -> float:
    """Linear interpolation quantile on a pre-sorted list."""
    n = len(sv)
    if n == 0:
        return 0.0
    pos = q * (n - 1)
    lo = int(pos)
    hi = lo + 1
    if hi >= n:
        return float(sv[-1])
    return sv[lo] + (pos - lo) * (sv[hi] - sv[lo])


@app.get("/stats/{project_id}")
async def get_stats(project_id: str):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT release, metric, value
               FROM metrics
               WHERE project_id=? AND tool='ck'
               ORDER BY release, metric""",
            (project_id,),
        ).fetchall()

    raw: dict = {}
    for r in rows:
        raw.setdefault(r["release"], {}).setdefault(r["metric"], []).append(r["value"])

    result: dict = {}
    for rel, metrics in raw.items():
        result[rel] = {}
        for met, values in metrics.items():
            if not values:
                continue
            vs = sorted(v for v in values if v is not None)
            n = len(vs)
            if n == 0:
                continue
            q1       = _quantile(vs, 0.25)
            med      = _quantile(vs, 0.50)
            q3       = _quantile(vs, 0.75)
            p90      = _quantile(vs, 0.90)
            iqr      = q3 - q1
            lo_fence = q1 - 1.5 * iqr
            hi_fence = q3 + 1.5 * iqr
            wlo      = next((v for v in vs if v >= lo_fence), vs[0])
            whi      = next((v for v in reversed(vs) if v <= hi_fence), vs[-1])
            mean_val = _stats.mean(vs)
            std_val  = _stats.stdev(vs) if n > 1 else 0.0
            zero_count = sum(1 for v in vs if v == 0)
            result[rel][met] = {
                "n":             n,
                "min":           round(vs[0], 4),
                "q1":            round(q1, 4),
                "median":        round(med, 4),
                "mean":          round(mean_val, 4),
                "q3":            round(q3, 4),
                "p90":           round(p90, 4),
                "max":           round(vs[-1], 4),
                "std":           round(std_val, 4),
                "iqr":           round(iqr, 4),
                "cv":            round(std_val / mean_val, 4) if mean_val != 0 else None,
                "whisker_low":   round(wlo, 4),
                "whisker_high":  round(whi, 4),
                "outlier_count": sum(1 for v in vs if v < lo_fence or v > hi_fence),
                "zero_count":    zero_count,
                "zero_pct":      round(zero_count / n * 100, 2),
            }
    return result


@app.get("/module-stats/{project_id}/{release}")
async def get_module_stats(project_id: str, release: str):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric, value
               FROM metrics
               WHERE project_id=? AND release=? AND tool='ck'
               ORDER BY module, metric""",
            (project_id, release),
        ).fetchall()

    raw: dict = {}
    for r in rows:
        raw.setdefault(r["module"], {}).setdefault(r["metric"], []).append(r["value"])

    result: dict = {}
    for mod, metrics in raw.items():
        result[mod] = {}
        for met, values in metrics.items():
            if not values:
                continue
            vs = sorted(v for v in values if v is not None)
            n = len(vs)
            if n == 0:
                continue
            q1       = _quantile(vs, 0.25)
            med      = _quantile(vs, 0.50)
            q3       = _quantile(vs, 0.75)
            p90      = _quantile(vs, 0.90)
            iqr      = q3 - q1
            lo_fence = q1 - 1.5 * iqr
            hi_fence = q3 + 1.5 * iqr
            wlo      = next((v for v in vs if v >= lo_fence), vs[0])
            whi      = next((v for v in reversed(vs) if v <= hi_fence), vs[-1])
            mean_val = _stats.mean(vs)
            std_val  = _stats.stdev(vs) if n > 1 else 0.0
            zero_count = sum(1 for v in vs if v == 0)
            result[mod][met] = {
                "n":             n,
                "min":           round(vs[0], 4),
                "q1":            round(q1, 4),
                "median":        round(med, 4),
                "mean":          round(mean_val, 4),
                "q3":            round(q3, 4),
                "p90":           round(p90, 4),
                "max":           round(vs[-1], 4),
                "std":           round(std_val, 4),
                "iqr":           round(iqr, 4),
                "cv":            round(std_val / mean_val, 4) if mean_val != 0 else None,
                "whisker_low":   round(wlo, 4),
                "whisker_high":  round(whi, 4),
                "outlier_count": sum(1 for v in vs if v < lo_fence or v > hi_fence),
                "zero_count":    zero_count,
                "zero_pct":      round(zero_count / n * 100, 2),
            }
    return result


@app.get("/histogram/{project_id}/{release}/{metric}")
async def get_histogram(project_id: str, release: str, metric: str, bins: int = 20):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT value FROM metrics
               WHERE project_id=? AND release=? AND metric=? AND tool='ck'""",
            (project_id, release, metric),
        ).fetchall()

    values = [r["value"] for r in rows if r["value"] is not None]
    if not values:
        return []

    vs = sorted(values)
    n = len(vs)
    cap = _quantile(vs, 0.95)          # cap Y at P95 so skewed tails don't compress the chart
    min_v = 0.0
    max_v = max(cap, vs[0] + 1e-9)     # avoid zero-width range

    bin_size = (max_v - min_v) / bins
    counts = [0] * bins
    beyond = 0
    for v in values:
        if v > max_v:
            beyond += 1
        else:
            idx = min(int((v - min_v) / bin_size), bins - 1)
            counts[idx] += 1

    result = [
        {"bin": f"{min_v + i * bin_size:.2g}–{min_v + (i + 1) * bin_size:.2g}", "count": counts[i]}
        for i in range(bins)
    ]
    if beyond:
        result.append({"bin": f">{max_v:.2g}", "count": beyond})
    return result


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _project_id(github_url: str) -> str:
    return github_url.rstrip("/").split("/")[-1].lower().replace(".", "-")
