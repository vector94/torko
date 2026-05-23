import { useState } from "react";
import { useParams, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveBar } from "@nivo/bar";
import { api } from "../api/client";
import type { PackageRow } from "../types";

const NAV = (projectId: string) => [
  { label: "Overview",    to: `/project/${projectId}` },
  { label: "Structure",   to: `/project/${projectId}/structure` },
  { label: "Heatmap",     to: `/project/${projectId}/heatmap` },
  { label: "Trends",      to: `/project/${projectId}/trends` },
  { label: "Module Stats", to: `/project/${projectId}/module-stats` },
  { label: "Correlation",  to: `/project/${projectId}/correlation` },
  { label: "Packages",     to: `/project/${projectId}/packages` },
          { label: "Risk Score",   to: `/project/${projectId}/risk` },
          { label: "Stats",        to: `/project/${projectId}/stats` },
];

const CHART_METRIC_OPTIONS = [
  { key: "cbo",       label: "CBO" },
  { key: "wmc",       label: "WMC" },
  { key: "lcom_star", label: "LCOM*" },
  { key: "loc",       label: "LOC" },
  { key: "rfc",       label: "RFC" },
  { key: "dit",       label: "DIT" },
  { key: "fanin",     label: "FanIn" },
  { key: "fanout",    label: "FanOut" },
  { key: "nom",       label: "NOM" },
  { key: "nof",       label: "NOF" },
];

const METRIC_STATS: Record<string, { key: string; label: string }[]> = {
  cbo:       [{ key: "mean", label: "Mean" }, { key: "median", label: "Median" }, { key: "max", label: "Max" }],
  wmc:       [{ key: "mean", label: "Mean" }, { key: "median", label: "Median" }, { key: "max", label: "Max" }, { key: "total", label: "Total" }],
  lcom_star: [{ key: "mean", label: "Mean" }, { key: "median", label: "Median" }],
  loc:       [{ key: "mean", label: "Mean" }, { key: "total", label: "Total" }],
  rfc:       [{ key: "mean", label: "Mean" }, { key: "max", label: "Max" }],
  dit:       [{ key: "mean", label: "Mean" }, { key: "max", label: "Max" }],
  fanin:     [{ key: "mean", label: "Mean" }, { key: "total", label: "Total" }],
  fanout:    [{ key: "mean", label: "Mean" }, { key: "total", label: "Total" }],
  nom:       [{ key: "mean", label: "Mean" }, { key: "total", label: "Total" }],
  nof:       [{ key: "mean", label: "Mean" }, { key: "total", label: "Total" }],
};

const TABLE_COLS: { key: keyof PackageRow; label: string; fmt?: (v: number) => string }[] = [
  { key: "package",          label: "Package" },
  { key: "num_classes",      label: "Classes" },
  { key: "mean_cbo",         label: "Mean CBO",    fmt: (v) => v.toFixed(2) },
  { key: "median_lcom_star", label: "Med LCOM*",   fmt: (v) => v.toFixed(3) },
  { key: "total_wmc",        label: "Total WMC",   fmt: (v) => v.toLocaleString() },
  { key: "mean_loc",         label: "Mean LOC",    fmt: (v) => v.toFixed(0) },
  { key: "mean_rfc",         label: "Mean RFC",    fmt: (v) => v.toFixed(1) },
  { key: "max_dit",          label: "Max DIT",     fmt: (v) => v.toFixed(0) },
];

type SortKey = keyof PackageRow;

export default function Packages() {
  const { projectId } = useParams<{ projectId: string }>();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const [depth, setDepth] = useState(4);
  const [chartMetric, setChartMetric] = useState("cbo");
  const [chartStat, setChartStat] = useState("mean");
  const [sortKey, setSortKey] = useState<SortKey>("num_classes");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: packages = [], isLoading } = useQuery({
    queryKey: ["packages", projectId, activeRelease, depth],
    queryFn: () => api.getPackages(projectId!, activeRelease, depth),
    enabled: !!projectId && !!activeRelease,
  });

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    else { setSortKey(key); setSortDir("desc"); }
  }

  const sorted = [...packages].sort((a, b) => {
    const av = a[sortKey];
    const bv = b[sortKey];
    if (typeof av === "string" || typeof bv === "string") {
      const as_ = String(av ?? "");
      const bs_ = String(bv ?? "");
      return sortDir === "asc" ? as_.localeCompare(bs_) : bs_.localeCompare(as_);
    }
    const an = (av as number) ?? 0;
    const bn = (bv as number) ?? 0;
    return sortDir === "asc" ? an - bn : bn - an;
  });

  const chartKey = `${chartStat}_${chartMetric}` as keyof PackageRow;
  const availableStats = METRIC_STATS[chartMetric] ?? [];
  const chartLabel = `${availableStats.find(s => s.key === chartStat)?.label ?? chartStat} ${CHART_METRIC_OPTIONS.find(m => m.key === chartMetric)?.label ?? chartMetric}`;

  const chartData = [...packages]
    .filter((p) => p[chartKey] != null)
    .sort((a, b) => (b[chartKey] as number) - (a[chartKey] as number))
    .slice(0, 15)
    .map((p) => ({ package: p.package, value: p[chartKey] as number }))
    .reverse();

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
          <label className="text-xs text-gray-500">Depth</label>
          <select
            value={depth}
            onChange={(e) => setDepth(Number(e.target.value))}
            className="bg-gray-900 border border-gray-700 rounded-md px-2 py-1.5 text-sm focus:outline-none"
          >
            {[3, 4, 5, 6].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <select
            value={activeRelease}
            onChange={(e) => setRelease(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {releases.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
      ) : packages.length === 0 ? (
        <div className="h-64 flex items-center justify-center text-gray-600">No data for this release.</div>
      ) : (
        <>
          {/* Bar chart */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-6">
            <div className="flex items-center justify-between mb-1">
              <div>
                <h2 className="text-sm font-semibold text-gray-400">
                  Top packages by {chartLabel}
                </h2>
                <p className="text-xs text-gray-600 mb-3">
                  Java package depth {depth} · test classes excluded · {packages.length} packages total
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={chartStat}
                  onChange={(e) => setChartStat(e.target.value)}
                  className="bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-xs focus:outline-none"
                >
                  {availableStats.map((s) => (
                    <option key={s.key} value={s.key}>{s.label}</option>
                  ))}
                </select>
                <select
                  value={chartMetric}
                  onChange={(e) => {
                    const newMetric = e.target.value;
                    setChartMetric(newMetric);
                    const stats = METRIC_STATS[newMetric] ?? [];
                    if (!stats.find(s => s.key === chartStat)) setChartStat(stats[0]?.key ?? "mean");
                  }}
                  className="bg-gray-800 border border-gray-700 rounded-md px-3 py-1.5 text-xs focus:outline-none"
                >
                  {CHART_METRIC_OPTIONS.map((m) => (
                    <option key={m.key} value={m.key}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ height: Math.max(320, chartData.length * 30 + 50) }}>
              <ResponsiveBar
                data={chartData}
                keys={["value"]}
                indexBy="package"
                layout="horizontal"
                margin={{ top: 10, right: 70, bottom: 36, left: 210 }}
                padding={0.28}
                theme={nivoTheme}
                colors={["#6366f1"]}
                valueFormat=".2f"
                axisLeft={{ tickSize: 0, tickPadding: 8 }}
                axisBottom={{ tickSize: 3, tickPadding: 5 }}
                enableGridX
                enableGridY={false}
                tooltip={({ indexValue, value }) => (
                  <div className="bg-gray-800 text-xs px-2 py-1 rounded shadow-lg">
                    <strong>{indexValue}</strong>: {(value as number).toFixed(4)}
                  </div>
                )}
              />
            </div>
          </div>

          {/* Sortable table */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-800">
              <h2 className="text-sm font-semibold text-gray-400">
                All {packages.length} packages — depth {depth} · click column header to sort
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 text-gray-500 text-xs uppercase tracking-wide">
                    {TABLE_COLS.map((col) => (
                      <th
                        key={String(col.key)}
                        onClick={() => toggleSort(col.key)}
                        className={`px-4 py-3 cursor-pointer hover:text-gray-300 select-none ${
                          col.key === "package" ? "text-left" : "text-right"
                        }`}
                      >
                        {col.label}
                        {sortKey === col.key && (
                          <span className="ml-1 text-torko-400">
                            {sortDir === "desc" ? "↓" : "↑"}
                          </span>
                        )}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sorted.map((p) => (
                    <tr
                      key={p.package}
                      className="border-b border-gray-800/50 hover:bg-gray-800/30"
                    >
                      <td className="px-4 py-2.5 font-mono text-xs text-gray-200">{p.package}</td>
                      <td className="px-4 py-2.5 text-right text-gray-400">{p.num_classes}</td>
                      <td className="px-4 py-2.5 text-right">{p.mean_cbo?.toFixed(2) ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right">{p.median_lcom_star?.toFixed(3) ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right">{p.total_wmc?.toLocaleString() ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right">{p.mean_loc?.toFixed(0) ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right">{p.mean_rfc?.toFixed(1) ?? "—"}</td>
                      <td className="px-4 py-2.5 text-right">{p.max_dit?.toFixed(0) ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const nivoTheme = {
  background: "transparent",
  text: { fill: "#9ca3af", fontSize: 11 },
  axis: { ticks: { text: { fill: "#6b7280" } } },
  grid: { line: { stroke: "#1f2937" } },
  tooltip: { container: { background: "#111827", color: "#f9fafb" } },
};
