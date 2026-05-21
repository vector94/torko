import { useState, useMemo } from "react";
import { useParams, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveBar } from "@nivo/bar";
import { api } from "../api/client";
import { METRICS } from "../types";

const NAV = (id: string) => [
  { label: "Overview",      to: `/project/${id}` },
  { label: "Structure",     to: `/project/${id}/structure` },
  { label: "Heatmap",       to: `/project/${id}/heatmap` },
  { label: "Trends",        to: `/project/${id}/trends` },
  { label: "Module Stats",  to: `/project/${id}/module-stats` },
  { label: "Correlation",   to: `/project/${id}/correlation` },
  { label: "Packages",      to: `/project/${id}/packages` },
];

const STAT_METRICS = ["cbo", "wmc", "lcom_star", "loc", "rfc", "dit", "noc", "fanin", "fanout", "nom", "nof"];

const CHART_STATS = [
  { key: "median", label: "Median" },
  { key: "mean",   label: "Mean" },
  { key: "p90",    label: "P90" },
  { key: "max",    label: "Max" },
  { key: "cv",     label: "CV" },
];

const TABLE_COLS: { key: string; label: string; tip: string }[] = [
  { key: "n",             label: "N",       tip: "Number of classes" },
  { key: "min",           label: "Min",     tip: "Minimum value" },
  { key: "q1",            label: "Q1",      tip: "25th percentile" },
  { key: "median",        label: "Median",  tip: "50th percentile" },
  { key: "mean",          label: "Mean",    tip: "Arithmetic mean" },
  { key: "q3",            label: "Q3",      tip: "75th percentile" },
  { key: "p90",           label: "P90",     tip: "90th percentile" },
  { key: "max",           label: "Max",     tip: "Maximum value" },
  { key: "std",           label: "SD",      tip: "Standard deviation" },
  { key: "iqr",           label: "IQR",     tip: "Interquartile range (Q3 − Q1)" },
  { key: "cv",            label: "CV",      tip: "Coefficient of variation (SD / Mean)" },
  { key: "outlier_count", label: "Outliers",tip: "Classes beyond Tukey fences (Q3 + 1.5×IQR)" },
  { key: "zero_pct",      label: "Zero %",  tip: "Percentage of classes with value = 0" },
];

const nivoTheme = {
  background: "transparent",
  text: { fill: "#9ca3af", fontSize: 11 },
  axis: { ticks: { text: { fill: "#6b7280" } }, legend: { text: { fill: "#9ca3af" } } },
  grid: { line: { stroke: "#1f2937" } },
  tooltip: { container: { background: "#111827", color: "#f9fafb" } },
};

function fmt(key: string, v: number | null | undefined): string {
  if (v == null) return "—";
  if (key === "zero_pct") return `${v.toFixed(1)}%`;
  if (key === "cv") return v.toFixed(3);
  if (key === "n" || key === "outlier_count" || key === "zero_count") return v.toLocaleString();
  return v.toFixed(2);
}

export default function ModuleStats() {
  const { projectId } = useParams<{ projectId: string }>();

  const [release, setRelease]     = useState("");
  const [metric, setMetric]       = useState("cbo");
  const [chartStat, setChartStat] = useState("median");
  const [sortCol, setSortCol]     = useState("median");
  const [sortAsc, setSortAsc]     = useState(false);

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: moduleStats = {}, isLoading } = useQuery({
    queryKey: ["module-stats", projectId, activeRelease],
    queryFn: () => api.getModuleStats(projectId!, activeRelease),
    enabled: !!projectId && !!activeRelease,
  });

  const rows = useMemo(() => {
    return Object.entries(moduleStats)
      .map(([mod, metrics]) => ({ module: mod, ...(metrics[metric] ?? {}) }))
      .filter((r) => r.n != null)
      .sort((a, b) => {
        const av = (a as Record<string, number>)[sortCol] ?? 0;
        const bv = (b as Record<string, number>)[sortCol] ?? 0;
        return sortAsc ? av - bv : bv - av;
      });
  }, [moduleStats, metric, sortCol, sortAsc]);

  const chartData = useMemo(() => {
    return [...rows]
      .sort((a, b) => {
        const av = (a as Record<string, number>)[chartStat] ?? 0;
        const bv = (b as Record<string, number>)[chartStat] ?? 0;
        return bv - av;
      })
      .slice(0, 30)
      .map((r) => ({
        module: r.module.replace(/^hudi-/, ""),
        value: (r as Record<string, number>)[chartStat] ?? 0,
      }));
  }, [rows, chartStat]);

  const handleSort = (col: string) => {
    if (sortCol === col) setSortAsc((a) => !a);
    else { setSortCol(col); setSortAsc(false); }
  };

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

        {/* Controls */}
        <div className="ml-auto flex items-center gap-3">
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">Release</label>
            <select
              value={activeRelease}
              onChange={(e) => setRelease(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {releases.map((r) => <option key={r} value={r}>{r.replace(/^release-/, "")}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">Metric</label>
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {STAT_METRICS.map((m) => <option key={m} value={m}>{METRICS[m] ?? m}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">Chart stat</label>
            <select
              value={chartStat}
              onChange={(e) => setChartStat(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {CHART_STATS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Description box */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-4 py-3 mb-4 max-w-3xl space-y-2">
        <p className="text-xs text-gray-400 font-semibold uppercase tracking-wide">Scope & calculation</p>
        <div className="text-xs text-gray-400 leading-relaxed space-y-1">
          <p>
            Each row represents one Maven module. All Java classes within that module are pooled and the full distribution of class-level values is computed — giving N, Min, Q1, Median, Mean, Q3, P90, Max, SD, IQR, CV, Outliers, and Zero%.
          </p>
          <p>
            <span className="text-gray-200">CV (Coefficient of Variation)</span> = SD ÷ Mean. A CV &gt; 1.0 means the spread is larger than the average — the module is internally inconsistent. Rows with CV &gt; 1.0 are highlighted in amber.
          </p>
          <p>
            <span className="text-gray-200">Outliers</span> = classes beyond the Tukey upper fence: Q3 + 1.5 × IQR. These are statistically extreme classes that may warrant individual inspection via the Drilldown view.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
      ) : (
        <>
          {/* Bar chart */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-4">
            <h2 className="text-sm font-semibold text-gray-400 mb-0.5">
              {metricLabel} — {CHART_STATS.find(s => s.key === chartStat)?.label} per module
            </h2>
            <p className="text-xs text-gray-600 mb-3">
              Top 30 modules · sorted descending · click column headers in table below to re-sort
            </p>
            {chartData.length === 0 ? (
              <div className="h-48 flex items-center justify-center text-gray-600">No data.</div>
            ) : (
              <div style={{ height: 280 }}>
                <ResponsiveBar
                  data={chartData}
                  keys={["value"]}
                  indexBy="module"
                  margin={{ top: 8, right: 20, bottom: 80, left: 52 }}
                  padding={0.25}
                  colors={["#6366f1"]}
                  theme={nivoTheme}
                  axisBottom={{ tickSize: 3, tickPadding: 4, tickRotation: -45 }}
                  axisLeft={{
                    tickSize: 3, tickPadding: 5,
                    legend: `${metricLabel} (${chartStat})`,
                    legendPosition: "middle", legendOffset: -40,
                  }}
                  tooltip={({ indexValue, value }) => (
                    <div className="bg-gray-800 text-xs px-2 py-1 rounded">
                      <strong>{indexValue}</strong>: {typeof value === "number" ? value.toFixed(2) : value}
                    </div>
                  )}
                />
              </div>
            )}
          </div>

          {/* Stats table */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-800">
              <h2 className="text-sm font-semibold text-gray-400">
                {metricLabel} — full statistics per module
              </h2>
              <p className="text-xs text-gray-600">
                Click a column header to sort · CV = SD / Mean · Outliers use Tukey fence (Q3 + 1.5×IQR)
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-500 uppercase tracking-wide">
                    <th
                      className="text-left px-3 py-2 cursor-pointer hover:text-gray-300"
                      onClick={() => handleSort("module")}
                    >
                      Module {sortCol === "module" ? (sortAsc ? "↑" : "↓") : ""}
                    </th>
                    {TABLE_COLS.map(({ key, label, tip }) => (
                      <th
                        key={key}
                        title={tip}
                        onClick={() => handleSort(key)}
                        className={`text-right px-3 py-2 cursor-pointer hover:text-gray-300 ${
                          sortCol === key ? "text-indigo-400" : ""
                        }`}
                      >
                        {label} {sortCol === key ? (sortAsc ? "↑" : "↓") : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const cv = (r as Record<string, number | null | undefined>)["cv"];
                    const highCV = cv != null && cv > 1.0;
                    return (
                      <tr
                        key={r.module}
                        className={`border-b border-gray-800/50 ${highCV ? "bg-amber-950/20 hover:bg-amber-950/30" : "hover:bg-gray-800/20"}`}
                        title={highCV ? `CV = ${(cv as number).toFixed(3)} — high internal variability (CV > 1.0)` : undefined}
                      >
                        <td className="px-3 py-2 font-mono text-xs">
                          <span className={highCV ? "text-amber-300" : "text-gray-300"}>{r.module}</span>
                          {highCV && <span className="ml-1.5 text-amber-500 text-[10px]">⚠</span>}
                        </td>
                        {TABLE_COLS.map(({ key }) => {
                          const v = (r as Record<string, number | null | undefined>)[key];
                          const isHighlight = key === "median" || key === sortCol;
                          const isCvCol = key === "cv";
                          return (
                            <td
                              key={key}
                              className={`px-3 py-2 text-right tabular-nums ${
                                isCvCol && highCV ? "text-amber-400 font-semibold"
                                : isHighlight ? "text-gray-200 font-semibold"
                                : "text-gray-400"
                              }`}
                            >
                              {fmt(key, v as number | null)}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
