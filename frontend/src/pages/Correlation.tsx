import { useState } from "react";
import { useParams, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveScatterPlot } from "@nivo/scatterplot";
import { api } from "../api/client";
import { METRICS } from "../types";

const AVAILABLE_METRICS = ["cbo", "cbo_modified", "wmc", "rfc", "lcom_star", "dit", "noc", "loc", "nom", "nof", "fanin", "fanout"];

const STAT_OPTIONS = [
  { key: "mean",   label: "Mean",   desc: "Arithmetic average across all classes in the module" },
  { key: "median", label: "Median", desc: "Middle value — robust to outlier classes" },
  { key: "p90",    label: "P90",    desc: "90th percentile — upper tail of the distribution" },
  { key: "max",    label: "Max",    desc: "Highest single class value in the module" },
  { key: "sd",     label: "SD",     desc: "Standard Deviation — spread of class values" },
  { key: "iqr",    label: "IQR",    desc: "Interquartile Range — spread of the middle 50% of classes" },
  { key: "cv",     label: "CV",     desc: "Coefficient of Variation (SD ÷ Mean) — relative spread" },
  { key: "sum",    label: "Sum",    desc: "Total across all classes — best for size metrics (LOC, NOM)" },
] as const;

type StatKey = "mean" | "median" | "p90" | "max" | "sd" | "iqr" | "cv" | "sum";

const NAV = (projectId: string) => [
  { label: "Overview",     to: `/project/${projectId}` },
  { label: "Structure",    to: `/project/${projectId}/structure` },
  { label: "Heatmap",      to: `/project/${projectId}/heatmap` },
  { label: "Trends",       to: `/project/${projectId}/trends` },
  { label: "Module Stats", to: `/project/${projectId}/module-stats` },
  { label: "Correlation",  to: `/project/${projectId}/correlation` },
  { label: "Packages",     to: `/project/${projectId}/packages` },
          { label: "Risk Score",   to: `/project/${projectId}/risk` },
          { label: "Stats",        to: `/project/${projectId}/stats` },
];

export default function Correlation() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease]   = useState("");
  const [xMetric, setXMetric]   = useState("loc");
  const [yMetric, setYMetric]   = useState("cbo");
  const [stat, setStat]         = useState<StatKey>("median");
  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: points = [], isLoading } = useQuery({
    queryKey: ["correlation", projectId, activeRelease, xMetric, yMetric, stat],
    queryFn: () => api.getCorrelation(projectId!, activeRelease, xMetric, yMetric, stat),
    enabled: !!projectId && !!activeRelease,
  });

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const spearman = computeSpearman(xs, ys);
  const pearson  = computePearson(xs, ys);

  const scatterData = [{
    id: "modules",
    data: points.map((p) => ({ x: p.x, y: p.y, module: p.module })),
  }];

  const activeStat = STAT_OPTIONS.find((s) => s.key === stat)!;

  function rColour(r: number) {
    const a = Math.abs(r);
    return a > 0.7 ? "text-red-400" : a > 0.4 ? "text-yellow-400" : "text-gray-300";
  }

  return (
    <div>
      {/* Nav */}
      <div className="flex items-center gap-1 mb-6 text-sm flex-wrap">
        {NAV(projectId!).map(({ label, to }) => (
          <NavLink
            key={to}
            to={to}
            end={label === "Overview"}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-md transition-colors ${
                isActive ? "bg-torko-700 text-white" : "text-gray-400 hover:text-white hover:bg-gray-800"
              }`
            }
          >
            {label}
          </NavLink>
        ))}
        <div className="ml-auto flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">Stat</label>
            <select
              value={stat}
              onChange={(e) => setStat(e.target.value as StatKey)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {STAT_OPTIONS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">Release</label>
            <select
              value={activeRelease}
              onChange={(e) => setRelease(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {releases.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Description box */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-4 py-3 mb-4 max-w-3xl space-y-2">
        <p className="text-xs text-gray-400 font-semibold uppercase tracking-wide">How correlation is measured</p>
        <div className="text-xs text-gray-400 leading-relaxed space-y-1">
          <p>
            <span className="text-gray-200">Spearman ρ</span> (primary) — rank-based correlation. Each module is ranked by its X value and separately by its Y value. ρ measures how consistently a module that ranks high on X also ranks high on Y. Range: −1 (perfect inverse) to +1 (perfect). Formula: ρ = 1 − (6 × Σdᵢ²) / (N × (N² − 1)), where dᵢ is the difference in ranks for module i.
          </p>
          <p>
            <span className="text-gray-200">Pearson r</span> (reference) — linear correlation on raw values. Assumes a linear relationship and is sensitive to outlier modules. Shown for comparison only.
          </p>
          <p>
            <span className="text-gray-200">Interpretation:</span> |ρ| &gt; 0.7 = strong <span className="text-red-400">■</span> · |ρ| &gt; 0.4 = moderate <span className="text-yellow-400">■</span> · below = weak <span className="text-gray-400">■</span>
          </p>
        </div>
        <div className="border-t border-gray-700 pt-2">
          <p className="text-xs text-gray-500">
            <span className="text-gray-300">Stat ({activeStat.label}):</span> {activeStat.desc} — each dot represents the {activeStat.label.toLowerCase()} of that metric across all classes in the module.
          </p>
        </div>
      </div>

      {/* Metric selectors + correlation badges */}
      <div className="flex items-center gap-4 mb-4 flex-wrap">
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">X axis</label>
          <select
            value={xMetric}
            onChange={(e) => setXMetric(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {AVAILABLE_METRICS.map((m) => <option key={m} value={m}>{METRICS[m] ?? m}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-500">Y axis</label>
          <select
            value={yMetric}
            onChange={(e) => setYMetric(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {AVAILABLE_METRICS.map((m) => <option key={m} value={m}>{METRICS[m] ?? m}</option>)}
          </select>
        </div>

        {points.length > 0 && (
          <div className="ml-auto flex items-center gap-3">
            <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-sm">
              <span className="text-gray-500 text-xs">Spearman ρ</span>
              <span className={`ml-2 font-mono font-bold ${rColour(spearman)}`}>
                {spearman.toFixed(3)}
              </span>
            </div>
            <div className="bg-gray-900 border border-gray-800 rounded-lg px-4 py-2 text-sm">
              <span className="text-gray-500 text-xs">Pearson r</span>
              <span className={`ml-2 font-mono font-bold ${rColour(pearson)}`}>
                {pearson.toFixed(3)}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Scatter plot */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-1">
          {METRICS[xMetric] ?? xMetric} vs {METRICS[yMetric] ?? yMetric} — {activeStat.label} per module
        </h2>
        <p className="text-xs text-gray-600 mb-4">Each dot is a Maven module. Click a dot to drill into its classes.</p>
        {isLoading ? (
          <div className="h-96 flex items-center justify-center text-gray-600">Loading…</div>
        ) : points.length === 0 ? (
          <div className="h-96 flex items-center justify-center text-gray-600">No data</div>
        ) : (
          <div style={{ height: 420 }}>
            <ResponsiveScatterPlot
              data={scatterData}
              margin={{ top: 20, right: 20, bottom: 60, left: 70 }}
              xScale={{ type: "linear", min: "auto", max: "auto" }}
              yScale={{ type: "linear", min: "auto", max: "auto" }}
              colors={["#4a5eff"]}
              nodeSize={10}
              theme={nivoTheme}
              axisBottom={{ legend: `${METRICS[xMetric] ?? xMetric} (${activeStat.label})`, legendPosition: "middle", legendOffset: 46 }}
              axisLeft={{ legend: `${METRICS[yMetric] ?? yMetric} (${activeStat.label})`, legendPosition: "middle", legendOffset: -56 }}
              tooltip={({ node }) => (
                <div className="bg-gray-800 text-xs px-2 py-1 rounded">
                  <strong>{(node.data as any).module}</strong><br />
                  {METRICS[xMetric] ?? xMetric}: {Number(node.data.x).toFixed(2)} · {METRICS[yMetric] ?? yMetric}: {Number(node.data.y).toFixed(2)}
                </div>
              )}
              onClick={(node) => {
                const module = (node.data as any).module;
                if (module) navigate(`/project/${projectId}/heatmap/${encodeURIComponent(module)}`);
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function rank(arr: number[]): number[] {
  const sorted = [...arr].map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array(arr.length);
  let j = 0;
  while (j < sorted.length) {
    let k = j;
    while (k < sorted.length - 1 && sorted[k + 1].v === sorted[j].v) k++;
    const avgRank = (j + k) / 2 + 1;
    for (let m = j; m <= k; m++) ranks[sorted[m].i] = avgRank;
    j = k + 1;
  }
  return ranks;
}

function computeSpearman(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  return computePearson(rank(xs), rank(ys));
}

function computePearson(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 2) return 0;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0);
  const dx = Math.sqrt(xs.reduce((s, x) => s + (x - mx) ** 2, 0));
  const dy = Math.sqrt(ys.reduce((s, y) => s + (y - my) ** 2, 0));
  return dx && dy ? num / (dx * dy) : 0;
}

const nivoTheme = {
  background: "transparent",
  text: { fill: "#9ca3af", fontSize: 11 },
  axis: { ticks: { text: { fill: "#6b7280" } }, legend: { text: { fill: "#9ca3af" } } },
  grid: { line: { stroke: "#1f2937" } },
  tooltip: { container: { background: "#111827", color: "#f9fafb" } },
};
