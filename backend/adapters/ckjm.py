"""
CKJM adapter — extracts Ca (afferent coupling) and NPM (public methods)
from compiled Java bytecode.

Strategy:
  1. Read root pom.xml to get groupId and version.
  2. For each Maven module, download the published JAR from Maven Central.
  3. Extract .class files from the JAR (JAR = ZIP).
  4. Run ckjm-1.9 on the class files and parse output.

Skips modules not published to Maven Central (e.g. test/example modules).
Auto-downloads ckjm-1.9.jar on first use.
"""

import asyncio
import os
import urllib.request
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path
from typing import Optional

import pandas as pd

from .base import AdapterBase

CKJM_JAR = os.environ.get("CKJM_JAR", str(Path(__file__).parent.parent / "tools" / "ckjm.jar"))
CKJM_DOWNLOAD = "https://repo1.maven.org/maven2/gr/spinellis/ckjm/1.9/ckjm-1.9.jar"
MAVEN_CENTRAL = "https://repo1.maven.org/maven2"

# ckjm-1.9 output: className wmc dit noc cbo rfc lcom ca npm
# Indices after className (0-indexed):
#   0=wmc 1=dit 2=noc 3=cbo 4=rfc 5=lcom 6=ca 7=npm
CKJM_NEW = {6: "ca", 7: "npm"}


class CKJMAdapter(AdapterBase):
    def parse(self, output_dir: Path) -> pd.DataFrame:
        return pd.DataFrame(columns=["class", "module", "group_name", "package", "tool", "metric", "value"])

    async def run(self, source_dir: Path, output_dir: Path) -> pd.DataFrame:
        output_dir.mkdir(parents=True, exist_ok=True)
        _ensure_ckjm_jar()

        group_id, version = _pom_coords(source_dir / "pom.xml")
        if not group_id or not version:
            raise RuntimeError("Cannot read groupId/version from root pom.xml")

        group_path = group_id.replace(".", "/")
        all_rows: list = []

        for pom_file in sorted(source_dir.rglob("pom.xml")):
            if "target" in pom_file.parts or "packaging" in pom_file.parts:
                continue
            artifact_id = _artifact_id(pom_file)
            if not artifact_id or artifact_id.endswith("-bundle"):
                continue

            jar_url = f"{MAVEN_CENTRAL}/{group_path}/{artifact_id}/{version}/{artifact_id}-{version}.jar"
            jar_path = output_dir / f"{artifact_id}.jar"

            if not jar_path.exists():
                try:
                    urllib.request.urlretrieve(jar_url, jar_path)
                except Exception:
                    continue  # not on Maven Central — skip

            extract_dir = output_dir / artifact_id
            extract_dir.mkdir(exist_ok=True)
            try:
                with zipfile.ZipFile(jar_path, "r") as zf:
                    for name in zf.namelist():
                        if name.endswith(".class") and not name.endswith("module-info.class"):
                            zf.extract(name, extract_dir)
            except Exception:
                continue

            class_files = list(extract_dir.rglob("*.class"))
            if not class_files:
                continue

            rows = await _run_ckjm(artifact_id, class_files, extract_dir)
            all_rows.extend(rows)

        if not all_rows:
            return pd.DataFrame(columns=["class", "module", "group_name", "package", "tool", "metric", "value"])
        return pd.DataFrame(all_rows)


async def _run_ckjm(module: str, class_files: list, base_dir: Path) -> list:
    rel_paths = [str(f.relative_to(base_dir)) for f in class_files]
    proc = await asyncio.create_subprocess_exec(
        "java", "-jar", CKJM_JAR, *[str(f) for f in class_files],
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
        cwd=str(base_dir),
    )
    stdout, _ = await proc.communicate()
    return _parse(stdout.decode(), module)


def _parse(output: str, module: str) -> list:
    rows = []
    for line in output.strip().splitlines():
        parts = line.split()
        if len(parts) < 9:
            continue
        class_name = parts[0]
        package = class_name.rsplit(".", 1)[0] if "." in class_name else "default"
        for idx, metric in CKJM_NEW.items():
            try:
                val = float(parts[idx + 1])  # +1 because parts[0] is className
                if val >= 0:
                    rows.append({
                        "class": class_name,
                        "module": module,
                        "group_name": "root",
                        "package": package,
                        "tool": "ckjm",
                        "metric": metric,
                        "value": val,
                    })
            except (ValueError, IndexError):
                pass
    return rows


def _pom_coords(pom_path: Path):
    try:
        tree = ET.parse(pom_path)
        ns = {"m": "http://maven.apache.org/POM/4.0.0"}
        root = tree.getroot()
        group_id = (root.findtext("m:groupId", namespaces=ns) or
                    root.findtext("m:parent/m:groupId", namespaces=ns))
        version = (root.findtext("m:version", namespaces=ns) or
                   root.findtext("m:parent/m:version", namespaces=ns))
        return group_id, version
    except Exception:
        return None, None


def _artifact_id(pom_path: Path) -> Optional[str]:
    try:
        tree = ET.parse(pom_path)
        ns = {"m": "http://maven.apache.org/POM/4.0.0"}
        return tree.getroot().findtext("m:artifactId", namespaces=ns)
    except Exception:
        return None


def _ensure_ckjm_jar():
    jar = Path(CKJM_JAR)
    if jar.exists():
        return
    jar.parent.mkdir(parents=True, exist_ok=True)
    urllib.request.urlretrieve(CKJM_DOWNLOAD, jar)
