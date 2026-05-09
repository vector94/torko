"""
Async analysis job runner.

Flow per job:
  1. Clone repo at each release tag  (git clone --depth 1 --branch <tag>)
  2. Run CK on the cloned source
  3. Parse CK output via CKAdapter
  4. Store metrics in SQLite
  5. Update job status throughout
"""

import asyncio
import os
import shutil
from datetime import datetime
from pathlib import Path
from typing import List

from db.schema import get_db
from adapters.ck import CKAdapter
from adapters.ckjm import CKJMAdapter

WORK_DIR = os.environ.get("WORK_DIR", "/tmp/torko")


def _update_job(job_id: str, status: str, progress: str, error: str = None):
    now = datetime.utcnow().isoformat()
    with get_db() as conn:
        if status in ("completed", "failed"):
            conn.execute(
                "UPDATE jobs SET status=?, progress=?, error=?, updated_at=?, completed_at=? WHERE id=?",
                (status, progress, error, now, now, job_id),
            )
        else:
            conn.execute(
                "UPDATE jobs SET status=?, progress=?, updated_at=? WHERE id=?",
                (status, progress, now, job_id),
            )


async def run_analysis_job(
    job_id: str,
    project_id: str,
    github_url: str,
    releases: List[str],
    tools: List[str],
):
    work_dir = Path(WORK_DIR) / job_id
    try:
        _update_job(job_id, "running", "Starting analysis…")
        work_dir.mkdir(parents=True, exist_ok=True)

        ck = CKAdapter()
        ckjm = CKJMAdapter()

        for i, release in enumerate(releases):
            prefix = f"[{i + 1}/{len(releases)}] {release}"

            _update_job(job_id, "running", f"{prefix}: cloning repository…")
            clone_dir = work_dir / release
            await _git_clone(github_url, release, clone_dir)

            if "ck" in tools:
                _update_job(job_id, "running", f"{prefix}: running CK…")
                ck_out = work_dir / f"ck-{release}"
                df = await ck.run(clone_dir, ck_out)
                if not df.empty:
                    _update_job(job_id, "running", f"{prefix}: storing {len(df)} CK rows…")
                    _store_metrics(project_id, release, df)

            if "ckjm" in tools:
                _update_job(job_id, "running", f"{prefix}: running CKJM (downloading JARs)…")
                ckjm_out = work_dir / f"ckjm-{release}"
                try:
                    df_jm = await ckjm.run(clone_dir, ckjm_out)
                    if not df_jm.empty:
                        _update_job(job_id, "running", f"{prefix}: storing {len(df_jm)} CKJM rows…")
                        _store_metrics(project_id, release, df_jm)
                except Exception as exc:
                    _update_job(job_id, "running", f"{prefix}: CKJM skipped — {str(exc)[:120]}")

            # Clean up cloned source immediately to save disk
            shutil.rmtree(clone_dir, ignore_errors=True)

        _update_job(job_id, "completed", f"Done — {len(releases)} release(s) analysed.")

    except Exception as exc:
        _update_job(job_id, "failed", "Analysis failed.", error=str(exc))
        raise
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


async def _git_clone(url: str, tag: str, dest: Path):
    proc = await asyncio.create_subprocess_exec(
        "git", "clone",
        "--depth", "1",
        "--branch", tag,
        url, str(dest),
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    _, stderr = await proc.communicate()
    if proc.returncode != 0:
        raise RuntimeError(f"git clone failed for tag '{tag}': {stderr.decode()[:400]}")


def _store_metrics(project_id: str, release: str, df):
    with get_db() as conn:
        # Replace any existing data for this project+release+tool
        conn.execute(
            "DELETE FROM metrics WHERE project_id=? AND release=? AND tool='ck'",
            (project_id, release),
        )
        conn.executemany(
            """INSERT OR REPLACE INTO metrics
               (project_id, release, module, group_name, package, class, tool, metric, value)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            [
                (
                    project_id, release,
                    row["module"], row.get("group_name", "root"),
                    row["package"], row["class"],
                    row["tool"], row["metric"], row["value"],
                )
                for _, row in df.iterrows()
            ],
        )
