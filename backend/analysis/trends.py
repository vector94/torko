"""Cross-release trend computation — returns Nivo line-chart format."""

from typing import List, Dict, Any

from pipeline.aggregator import SUM_METRICS


def compute_trends(db_rows, metric: str) -> List[Dict[str, Any]]:
    series: Dict[str, List[Dict]] = {}

    for row in db_rows:
        release = row["release"]
        module = row["module"]
        mean_val = float(row["mean_value"] or 0)
        sum_val = float(row["sum_value"] or 0)
        val = sum_val if metric in SUM_METRICS else mean_val

        if module not in series:
            series[module] = []
        series[module].append({"x": release, "y": round(val, 2)})

    return [
        {"id": m, "data": sorted(pts, key=lambda p: p["x"])}
        for m, pts in series.items()
    ]
