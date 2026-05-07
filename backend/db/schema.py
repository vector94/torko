import sqlite3
import os
from contextlib import contextmanager

DB_PATH = os.environ.get("DB_PATH", "/data/torko.db")


def get_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


@contextmanager
def get_db():
    conn = get_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
    with get_db() as conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS projects (
                id          TEXT PRIMARY KEY,
                name        TEXT NOT NULL,
                github_url  TEXT NOT NULL,
                created_at  TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS jobs (
                id           TEXT PRIMARY KEY,
                project_id   TEXT,
                status       TEXT NOT NULL DEFAULT 'queued',
                progress     TEXT,
                releases     TEXT,
                tools        TEXT,
                error        TEXT,
                created_at   TEXT NOT NULL,
                updated_at   TEXT NOT NULL,
                completed_at TEXT
            );

            CREATE TABLE IF NOT EXISTS metrics (
                project_id  TEXT NOT NULL,
                release     TEXT NOT NULL,
                module      TEXT NOT NULL,
                group_name  TEXT NOT NULL DEFAULT 'root',
                package     TEXT NOT NULL,
                class       TEXT NOT NULL,
                tool        TEXT NOT NULL,
                metric      TEXT NOT NULL,
                value       REAL,
                PRIMARY KEY (project_id, release, class, tool, metric)
            );

            CREATE INDEX IF NOT EXISTS idx_metrics_project_release
                ON metrics (project_id, release);

            CREATE INDEX IF NOT EXISTS idx_metrics_module
                ON metrics (project_id, release, module);
        """)
        # Migration: add group_name for existing databases
        try:
            conn.execute("ALTER TABLE metrics ADD COLUMN group_name TEXT DEFAULT 'root'")
        except Exception:
            pass
