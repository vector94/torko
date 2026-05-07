import asyncio
import os
from pathlib import Path

import pandas as pd

from .base import AdapterBase

CK_JAR = os.environ.get("CK_JAR", "/app/tools/ck.jar")

# CK CSV column → normalised metric name stored in DB
CK_COLUMNS = {
    "cbo": "cbo",
    "cboModified": "cbo_modified",
    "fanin": "fanin",
    "fanout": "fanout",
    "wmc": "wmc",
    "dit": "dit",
    "noc": "noc",
    "rfc": "rfc",
    "lcom": "lcom",
    "lcom*": "lcom_star",
    "totalMethodsQty": "nom",
    "totalFieldsQty": "nof",
    "loc": "loc",
}


class CKAdapter(AdapterBase):
    async def run(self, source_dir: Path, output_dir: Path) -> pd.DataFrame:
        output_dir.mkdir(parents=True, exist_ok=True)
        cmd = [
            "java", "-jar", CK_JAR,
            str(source_dir),
            "false",   # use-jars: false (source mode)
            "0",       # max-files-per-partition: 0 = no limit
            str(output_dir),
        ]
        # CK ignores the output-dir argument and writes to its CWD,
        # so we set cwd=output_dir to ensure files land there.
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            cwd=str(output_dir),
        )
        _, stderr = await proc.communicate()
        if proc.returncode != 0:
            raise RuntimeError(f"CK exited {proc.returncode}: {stderr.decode()[:500]}")
        return self.parse(output_dir, source_dir)

    def parse(self, output_dir: Path, source_dir: Path = None) -> pd.DataFrame:
        class_csv = output_dir / "class.csv"
        if not class_csv.exists():
            raise FileNotFoundError(f"class.csv not found in {output_dir}")

        df = pd.read_csv(class_csv, low_memory=False)

        # Keep only production source classes
        df = df[
            df["file"].str.contains("/src/main/java/", na=False) &
            (df["type"] == "class")
        ].copy()

        if df.empty:
            return pd.DataFrame(columns=["file", "class", "module", "group_name", "package", "tool", "metric", "value"])

        df["module"] = df["file"].apply(_module_from_path)
        df = df[~df["module"].str.endswith("-bundle")].copy()

        if df.empty:
            return pd.DataFrame(columns=["file", "class", "module", "group_name", "package", "tool", "metric", "value"])

        df["group_name"] = df["file"].apply(lambda p: _group_from_path(p, source_dir))
        df["package"] = df["file"].apply(_package_from_path)

        available = {ck: norm for ck, norm in CK_COLUMNS.items() if ck in df.columns}

        rows = []
        for _, row in df.iterrows():
            for ck_col, metric in available.items():
                val = row.get(ck_col)
                if pd.notna(val) and float(val) >= 0:
                    rows.append({
                        "file": row["file"],
                        "class": row["class"],
                        "module": row["module"],
                        "group_name": row["group_name"],
                        "package": row["package"],
                        "tool": "ck",
                        "metric": metric,
                        "value": float(val),
                    })

        return pd.DataFrame(rows)


def _module_from_path(path: str) -> str:
    parts = path.split("/src/main/java/")
    if len(parts) < 2:
        return "unknown"
    prefix = parts[0]
    return prefix.rstrip("/").split("/")[-1] or "unknown"


def _group_from_path(path: str, source_dir) -> str:
    try:
        from pathlib import Path as _Path
        rel = str(_Path(path).relative_to(source_dir))
        parts = rel.split("/src/main/java/")
        if len(parts) < 2:
            return "root"
        segments = [s for s in parts[0].split("/") if s]
        return segments[-2] if len(segments) >= 2 else "root"
    except Exception:
        return "root"


def _package_from_path(path: str) -> str:
    parts = path.split("/src/main/java/")
    if len(parts) < 2:
        return "default"
    remainder = parts[1]
    segments = remainder.rsplit("/", 1)
    return segments[0].replace("/", ".") if len(segments) > 1 else "default"
