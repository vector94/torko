from abc import ABC, abstractmethod
from pathlib import Path
import pandas as pd


class AdapterBase(ABC):
    @abstractmethod
    async def run(self, source_dir: Path, output_dir: Path) -> pd.DataFrame:
        """Run the tool on source_dir, write to output_dir, return normalised long DataFrame."""
        ...

    @abstractmethod
    def parse(self, output_dir: Path) -> pd.DataFrame:
        """Parse existing tool output from output_dir into normalised long DataFrame."""
        ...
