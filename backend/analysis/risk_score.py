"""
Composite maintainability risk score.

Risk(module) = Σ (wᵢ / Σwⱼ) · percentile_rank(metricᵢ)

percentile_rank(x) = |{v : v < x}| / N   →  [0, 1]
Higher score = harder to maintain.
"""

from typing import Dict, List, Any

from pipeline.aggregator import SUM_METRICS

DEFAULT_WEIGHTS: Dict[str, float] = {
    "cbo": 0.25,
    "wmc": 0.25,
    "lcom_star": 0.20,
    "loc": 0.15,
    "dit": 0.10,
    "noc": 0.05,
}


def compute_risk(db_rows, weights: Dict[str, float]) -> List[Dict[str, Any]]:
    # Build module × metric matrix from DB rows
    modules: Dict[str, Dict[str, float]] = {}
    for row in db_rows:
        module = row["module"]
        metric = row["metric"]
        mean_val = float(row["mean_value"] or 0)
        sum_val = float(row["sum_value"] or 0)

        if module not in modules:
            modules[module] = {}
        modules[module][metric] = sum_val if metric in SUM_METRICS else mean_val

    if not modules:
        return []

    # Which risk metrics are actually present in data
    all_metrics_present = {m for md in modules.values() for m in md}
    active = {m: w for m, w in weights.items() if m in all_metrics_present and w > 0}
    total_w = sum(active.values()) or 1.0

    # Per-metric sorted value lists for percentile rank
    sorted_vals: Dict[str, List[float]] = {
        m: sorted(md.get(m, 0) for md in modules.values())
        for m in active
    }

    def pctrank(metric: str, val: float) -> float:
        vals = sorted_vals[metric]
        if not vals or vals[-1] == vals[0]:
            return 0.0
        return sum(1 for v in vals if v < val) / len(vals)

    results = []
    for mod, md in modules.items():
        score = sum(
            (active[m] / total_w) * pctrank(m, md.get(m, 0))
            for m in active
        )
        results.append({
            "module": mod,
            "risk_score": round(score, 4),
            **{k: round(v, 2) for k, v in md.items()},
        })

    results.sort(key=lambda x: x["risk_score"], reverse=True)
    return results
