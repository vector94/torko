import { useState } from "react";
import { useParams, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveBar } from "@nivo/bar";
import { api } from "../api/client";
import { METRICS } from "../types";

const NAV = (id: string) => [
  { label: "Overview",    to: `/project/${id}` },
  { label: "Structure",   to: `/project/${id}/structure` },
  { label: "Heatmap",     to: `/project/${id}/heatmap` },
  { label: "Trends",      to: `/project/${id}/trends` },
  { label: "Stats",        to: `/project/${id}/stats` },
  { label: "Module Stats", to: `/project/${id}/module-stats` },
  { label: "Correlation",  to: `/project/${id}/correlation` },
  { label: "Packages",     to: `/project/${id}/packages` },
];

const STAT_METRICS = ["cbo", "wmc", "lcom_star", "loc", "rfc", "dit", "noc", "fanin", "fanout", "nom", "nof"];
const STAT_ROWS: { key: string; label: string; fmt: (v: number) => string; tip: string }[] = [
  { key: "n",             label: "N (classes)",   fmt: (v) => v.toLocaleString(), tip: "Total number of production Java classes measured" },
  { key: "min",           label: "Min",           fmt: (v) => v.toFixed(2),       tip: "Lowest value observed across all classes" },
  { key: "q1",            label: "Q1 (25th)",     fmt: (v) => v.toFixed(2),       tip: "25th percentile — 25% of classes are at or below this value" },
  { key: "median",        label: "Median (50th)", fmt: (v) => v.toFixed(2),       tip: "50th percentile — half of classes fall below, half above. Preferred over mean for skewed distributions" },
  { key: "mean",          label: "Mean",          fmt: (v) => v.toFixed(2),       tip: "Arithmetic average — sum of all values divided by N. Sensitive to extreme outlier classes" },
  { key: "q3",            label: "Q3 (75th)",     fmt: (v) => v.toFixed(2),       tip: "75th percentile — 75% of classes are at or below this value" },
  { key: "p90",           label: "P90",           fmt: (v) => v.toFixed(2),       tip: "90th percentile — 90% of classes are at or below this value. Highlights the upper tail" },
  { key: "max",           label: "Max",           fmt: (v) => v.toFixed(2),       tip: "Highest value observed — the single worst class in the project" },
  { key: "std",           label: "Std Dev",       fmt: (v) => v.toFixed(2),       tip: "Standard Deviation — square root of the average squared deviation from the mean. Measures spread" },
  { key: "iqr",           label: "IQR",           fmt: (v) => v.toFixed(2),       tip: "Interquartile Range (Q3 − Q1) — spread of the middle 50% of classes. Not affected by extreme outliers" },
  { key: "cv",            label: "CV",            fmt: (v) => v.toFixed(3),       tip: "Coefficient of Variation (Std Dev ÷ Mean) — relative spread. Comparable across metrics with different scales. CV > 1 indicates high variability" },
  { key: "outlier_count", label: "Outliers",      fmt: (v) => v.toLocaleString(), tip: "Classes beyond the Tukey upper fence (Q3 + 1.5 × IQR). These are statistically extreme values" },
  { key: "zero_count",    label: "Zero count",    fmt: (v) => v.toLocaleString(), tip: "Number of classes with a value of exactly 0 for this metric" },
  { key: "zero_pct",      label: "Zero %",        fmt: (v) => `${v.toFixed(1)}%`, tip: "Percentage of classes with value = 0. High zero % can indicate the metric is not applicable to most classes" },
];

// ── Custom SVG box plot ──────────────────────────────────────────────────────

interface BoxData {
  release: string;
  q1: number; median: number; q3: number;
  whisker_low: number; whisker_high: number;
  outlier_count: number;
}

function BoxPlot({ data, yLabel }: { data: BoxData[]; yLabel: string }) {
  const W = 700, H = 380;
  const m = { top: 24, right: 20, bottom: 52, left: 58 };
  const iW = W - m.left - m.right;
  const iH = H - m.top - m.bottom;

  const allVals = data.flatMap((d) => [d.whisker_low, d.whisker_high]);
  const yMax = Math.max(...allVals) * 1.08 || 1;
  const yMin = 0;

  const yScale = (v: number) => iH - ((v - yMin) / (yMax - yMin)) * iH;
  const colW = iW / data.length;
  const boxW = Math.min(colW * 0.45, 56);
  const cx = (i: number) => colW * i + colW / 2;

  // Y-axis ticks
  const tickCount = 6;
  const ticks = Array.from({ length: tickCount }, (_, i) =>
    yMin + (i / (tickCount - 1)) * (yMax - yMin)
  );

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      <g transform={`translate(${m.left},${m.top})`}>
        {/* Grid + Y axis */}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={0} x2={iW} y1={yScale(t)} y2={yScale(t)} stroke="#1f2937" strokeWidth={1} />
            <text x={-8} y={yScale(t) + 4} textAnchor="end" fill="#6b7280" fontSize={10}>
              {t >= 1000 ? `${(t / 1000).toFixed(1)}k` : t.toFixed(t >= 10 ? 0 : 1)}
            </text>
          </g>
        ))}
        {/* Y axis label */}
        <text
          transform={`translate(-44,${iH / 2}) rotate(-90)`}
          textAnchor="middle" fill="#9ca3af" fontSize={11}
        >
          {yLabel}
        </text>

        {/* Boxes */}
        {data.map((d, i) => {
          const q1y  = yScale(d.q1);
          const q3y  = yScale(d.q3);
          const medy = yScale(d.median);
          const wly  = yScale(d.whisker_low);
          const why  = yScale(d.whisker_high);
          const x    = cx(i);
          const label = d.release.replace(/^release-/, "");

          return (
            <g key={d.release}>
              {/* Whisker vertical line */}
              <line x1={x} y1={wly} x2={x} y2={why} stroke="#6b7280" strokeWidth={1.5} strokeDasharray="3 2" />
              {/* Whisker caps */}
              <line x1={x - boxW / 4} y1={wly} x2={x + boxW / 4} y2={wly} stroke="#6b7280" strokeWidth={1.5} />
              <line x1={x - boxW / 4} y1={why} x2={x + boxW / 4} y2={why} stroke="#6b7280" strokeWidth={1.5} />
              {/* IQR box */}
              <rect
                x={x - boxW / 2} y={q3y}
                width={boxW} height={Math.max(q1y - q3y, 1)}
                fill="#6366f1" fillOpacity={0.25} stroke="#6366f1" strokeWidth={1.5} rx={2}
              />
              {/* Median line */}
              <line x1={x - boxW / 2} y1={medy} x2={x + boxW / 2} y2={medy}
                stroke="#a5b4fc" strokeWidth={2.5} />
              {/* Median value label */}
              <text x={x + boxW / 2 + 5} y={medy + 4} fill="#a5b4fc" fontSize={9}>
                {d.median.toFixed(1)}
              </text>
              {/* Outlier badge */}
              {d.outlier_count > 0 && (
                <g>
                  <circle cx={x} cy={wly - 10} r={8} fill="#ef4444" fillOpacity={0.2} stroke="#ef4444" strokeWidth={1} />
                  <text x={x} y={wly - 6} textAnchor="middle" fill="#f87171" fontSize={8}>
                    {d.outlier_count}
                  </text>
                </g>
              )}
              {/* X label */}
              <text x={x} y={iH + 32} textAnchor="middle" fill="#9ca3af" fontSize={10}>
                {label}
              </text>
            </g>
          );
        })}

        {/* Border */}
        <line x1={0} y1={iH} x2={iW} y2={iH} stroke="#374151" strokeWidth={1} />
        <line x1={0} y1={0}  x2={0}  y2={iH} stroke="#374151" strokeWidth={1} />
      </g>
    </svg>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function Stats() {
  const { projectId } = useParams<{ projectId: string }>();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [metric, setMetric]   = useState("cbo");
  const [histRelease, setHistRelease] = useState("");

  const activeHistRelease = histRelease || releases[releases.length - 1] || "";

  const { data: statsData = {}, isLoading: statsLoading } = useQuery({
    queryKey: ["stats", projectId],
    queryFn: () => api.getStats(projectId!),
    enabled: !!projectId,
  });

  const { data: histData = [], isLoading: histLoading } = useQuery({
    queryKey: ["histogram", projectId, activeHistRelease, metric],
    queryFn: () => api.getHistogram(projectId!, activeHistRelease, metric),
    enabled: !!projectId && !!activeHistRelease,
  });

  // Build box plot data in release order
  const boxData: BoxData[] = releases
    .map((rel) => {
      const s = statsData[rel]?.[metric];
      if (!s) return null;
      return { release: rel, q1: s.q1, median: s.median, q3: s.q3,
               whisker_low: s.whisker_low, whisker_high: s.whisker_high,
               outlier_count: s.outlier_count } satisfies BoxData;
    })
    .filter((d): d is BoxData => d !== null);

  const metricLabel = METRICS[metric] ?? metric;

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
        <div className="ml-auto flex items-center gap-2">
          <label className="text-xs text-gray-500">Metric</label>
          <select
            value={metric}
            onChange={(e) => setMetric(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {STAT_METRICS.map((m) => (
              <option key={m} value={m}>{METRICS[m] ?? m}</option>
            ))}
          </select>
        </div>
      </div>

      {statsLoading ? (
        <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
      ) : (
        <>
          {/* Row 1: Box plot + Summary table */}
          <div className="grid grid-cols-5 gap-4 mb-4">
            {/* Box plot */}
            <div className="col-span-3 bg-gray-900 border border-gray-800 rounded-xl p-4">
              <h2 className="text-sm font-semibold text-gray-400 mb-0.5">
                {metricLabel} — distribution across releases
              </h2>
              <p className="text-xs text-gray-600 mb-1">
                <span className="text-gray-500">Box</span> = IQR (Q1–Q3) ·
                <span className="text-indigo-400"> line</span> = median ·
                <span className="text-gray-500"> dashed</span> = Tukey whiskers (Q1 − 1.5×IQR, Q3 + 1.5×IQR) ·
                <span className="text-red-400"> red badge</span> = classes beyond upper fence
              </p>
              <p className="text-xs text-gray-600 mb-3">
                Scope: all production classes across all modules pooled together · for per-module breakdown see Module Stats
              </p>
              {boxData.length === 0 ? (
                <div className="h-48 flex items-center justify-center text-gray-600">No data.</div>
              ) : (
                <BoxPlot data={boxData} yLabel={metricLabel} />
              )}
            </div>

            {/* Summary stats table */}
            <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-800">
                <h2 className="text-sm font-semibold text-gray-400">
                  {metricLabel} — summary statistics
                </h2>
                <p className="text-xs text-gray-600">All production classes across all modules · hover a row label for definition</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-800 text-gray-500 uppercase tracking-wide">
                      <th className="text-left px-3 py-2">Statistic</th>
                      {releases.map((r) => (
                        <th key={r} className="text-right px-3 py-2">
                          {r.replace(/^release-/, "")}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {STAT_ROWS.map(({ key, label, fmt, tip }) => (
                      <tr key={key} className="border-b border-gray-800/50 hover:bg-gray-800/20">
                        <td className={`px-3 py-2 text-gray-400 ${
                          key === "median" ? "font-semibold text-gray-200" : ""
                        }`}>
                          <span title={tip} className="cursor-help border-b border-dotted border-gray-700">{label}</span>
                        </td>
                        {releases.map((r) => {
                          const val = statsData[r]?.[metric]?.[key as keyof typeof statsData[string][string]];
                          return (
                            <td key={r} className={`px-3 py-2 text-right tabular-nums ${
                              key === "median" ? "font-semibold text-gray-200" : "text-gray-400"
                            }`}>
                              {val != null ? fmt(val as number) : "—"}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Row 2: Histogram */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-1">
              <div>
                <h2 className="text-sm font-semibold text-gray-400">
                  {metricLabel} — frequency distribution
                </h2>
                <p className="text-xs text-gray-600 mb-3">
                  Class-level values · capped at P95 to reduce extreme outlier distortion ·
                  software metrics are typically positively skewed
                </p>
              </div>
              <select
                value={activeHistRelease}
                onChange={(e) => setHistRelease(e.target.value)}
                className="bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-xs focus:outline-none"
              >
                {releases.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            {histLoading ? (
              <div className="h-48 flex items-center justify-center text-gray-600">Loading…</div>
            ) : histData.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-gray-600">No data.</div>
            ) : (
              <div style={{ height: 260 }}>
                <ResponsiveBar
                  data={histData}
                  keys={["count"]}
                  indexBy="bin"
                  margin={{ top: 10, right: 20, bottom: 64, left: 52 }}
                  padding={0.08}
                  colors={["#6366f1"]}
                  theme={nivoTheme}
                  axisBottom={{
                    tickSize: 3,
                    tickPadding: 5,
                    tickRotation: -38,
                  }}
                  axisLeft={{
                    tickSize: 3,
                    tickPadding: 5,
                    legend: "Classes",
                    legendPosition: "middle",
                    legendOffset: -40,
                  }}
                  tooltip={({ indexValue, value }) => (
                    <div className="bg-gray-800 text-xs px-2 py-1 rounded">
                      <strong>{indexValue}</strong>: {value} classes
                    </div>
                  )}
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const nivoTheme = {
  background: "transparent",
  text: { fill: "#9ca3af", fontSize: 11 },
  axis: { ticks: { text: { fill: "#6b7280" } }, legend: { text: { fill: "#9ca3af" } } },
  grid: { line: { stroke: "#1f2937" } },
  tooltip: { container: { background: "#111827", color: "#f9fafb" } },
};
