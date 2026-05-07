"""
Aggregation strategies for class-level → module-level metrics.

Sum metrics:  LOC, NOM, NOF, FanIn, FanOut (additive by definition)
Mean metrics: CBO, WMC, RFC, DIT, LCOM, LCOM*, NOC (averaged across classes)
"""

from typing import Dict, Any, List
import pandas as pd

SUM_METRICS = {"loc", "nom", "nof", "fanin", "fanout"}
MEAN_METRICS = {"cbo", "cbo_modified", "wmc", "rfc", "dit", "noc", "lcom", "lcom_star"}


def aggregate_to_module(df: pd.DataFrame) -> pd.DataFrame:
    """Given long-format class metrics, return long-format module metrics."""
    if df.empty:
        return df

    results = []
    for (module, metric), group in df.groupby(["module", "metric"]):
        values = group["value"].dropna()
        if values.empty:
            continue
        if metric in SUM_METRICS:
            agg_val = float(values.sum())
        else:
            agg_val = float(values.mean())
        results.append({
            "module": module,
            "metric": metric,
            "value": round(agg_val, 4),
            "class_count": int(group["class"].nunique()),
        })

    return pd.DataFrame(results)


def aggregate_value(metric: str, mean_val: float, sum_val: float) -> float:
    """Pick the right aggregated value for a metric when querying from DB."""
    if metric in SUM_METRICS:
        return round(float(sum_val or 0), 2)
    return round(float(mean_val or 0), 2)
