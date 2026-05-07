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
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric,
                      AVG(value) AS mean_value,
                      SUM(value) AS sum_value
               FROM metrics
               WHERE project_id=? AND release=?
               GROUP BY module, metric""",
            (project_id, release),
        ).fetchall()

    modules: dict = {}
    for r in rows:
        m = r["module"]
        if m not in modules:
            modules[m] = []
        modules[m].append({
            "x": r["metric"],
            "y": aggregate_value(r["metric"], r["mean_value"], r["sum_value"]),
        })
    return [{"id": m, "data": data} for m, data in modules.items()]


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
            """SELECT release, module,
                      AVG(value) AS mean_value,
                      SUM(value) AS sum_value
               FROM metrics
               WHERE project_id=? AND metric=?
               GROUP BY release, module
               ORDER BY release""",
            (project_id, metric),
        ).fetchall()
    return compute_trends(rows, metric)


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
):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module, metric,
                      AVG(value) AS mean_value,
                      SUM(value) AS sum_value
               FROM metrics
               WHERE project_id=? AND release=?
               GROUP BY module, metric""",
            (project_id, release),
        ).fetchall()

    weights = {
        "cbo": w_cbo, "wmc": w_wmc, "lcom_star": w_lcom,
        "loc": w_loc, "dit": w_dit, "noc": w_noc,
    }
    return compute_risk(rows, weights)


@app.get("/correlation/{project_id}/{release}")
async def get_correlation(project_id: str, release: str, x: str = "loc", y: str = "cbo"):
    with get_db() as conn:
        rows = conn.execute(
            """SELECT module,
                      MAX(CASE WHEN metric=? THEN
                            CASE WHEN metric IN ('loc','nom','nof','fanin','fanout') THEN sum_val ELSE mean_val END
                          END) AS x_val,
                      MAX(CASE WHEN metric=? THEN
                            CASE WHEN metric IN ('loc','nom','nof','fanin','fanout') THEN sum_val ELSE mean_val END
                          END) AS y_val
               FROM (
                 SELECT module, metric,
                        AVG(value) AS mean_val,
                        SUM(value) AS sum_val
                 FROM metrics
                 WHERE project_id=? AND release=? AND metric IN (?,?)
                 GROUP BY module, metric
               )
               GROUP BY module""",
            (x, y, project_id, release, x, y),
        ).fetchall()
    return [{"module": r["module"], "x": r["x_val"], "y": r["y_val"]} for r in rows if r["x_val"] is not None]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _project_id(github_url: str) -> str:
    return github_url.rstrip("/").split("/")[-1].lower().replace(".", "-")
