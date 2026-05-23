import { useState } from "react";
import { useParams, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveLine } from "@nivo/line";
import { api } from "../api/client";
import { METRICS } from "../types";

const TREND_METRICS = ["cbo", "cbo_modified", "wmc", "rfc", "lcom_star", "loc", "nom", "nof", "dit", "noc", "fanin", "fanout"];

const STAT_OPTIONS = [
  { key: "mean",   label: "Mean",   desc: "Arithmetic average across all classes — sensitive to outliers" },
  { key: "median", label: "Median", desc: "Middle value — robust to outlier classes, preferred for skewed OO metrics" },
  { key: "sd",     label: "SD",     desc: "Standard Deviation — how spread out class values are within the module" },
  { key: "iqr",    label: "IQR",    desc: "Interquartile Range (Q3 − Q1) — spread of the middle 50% of classes, unaffected by extremes" },
  { key: "cv",     label: "CV",     desc: "Coefficient of Variation (SD ÷ Mean) — relative spread, comparable across modules of different sizes" },
  { key: "p90",    label: "P90",    desc: "90th percentile — 90% of classes are at or below this value, highlights the upper tail" },
  { key: "max",    label: "Max",    desc: "Highest single class value — worst-case class in the module" },
  { key: "sum",    label: "Sum",    desc: "Total across all classes — appropriate for additive size metrics (LOC, NOM, NOF)" },
] as const;

type StatKey = "mean" | "median" | "sd" | "iqr" | "cv" | "p90" | "max" | "sum";

export default function Trends() {
  const { projectId } = useParams<{ projectId: string }>();
  const [metric, setMetric] = useState("cbo");
  const [stat, setStat]     = useState<StatKey>("median");

  const { data: rawSeries = [], isLoading } = useQuery({
    queryKey: ["trends", projectId, metric],
    queryFn: () => api.getTrends(projectId!, metric),
    enabled: !!projectId,
  });

  // Map selected stat to y for the line chart
  const series = rawSeries.map((s) => ({
    id: s.id,
    data: s.data.map((pt) => ({
      x: (pt as Record<string, unknown>).x as string,
      y: ((pt as Record<string, unknown>)[stat] ?? 0) as number,
    })),
  }));

  // Top 10 modules by last-release value of selected stat
  const top = [...series]
    .sort((a, b) => {
      const av = (a.data[a.data.length - 1]?.y ?? 0) as number;
      const bv = (b.data[b.data.length - 1]?.y ?? 0) as number;
      return bv - av;
    })
    .slice(0, 10);

  const activeStat = STAT_OPTIONS.find((s) => s.key === stat)!;
  const metricLabel = METRICS[metric] ?? metric;

  return (
    <div>
      <div className="flex items-center gap-1 mb-6 text-sm flex-wrap">
        {[
          { label: "Overview",     to: `/project/${projectId}` },
          { label: "Structure",    to: `/project/${projectId}/structure` },
          { label: "Heatmap",      to: `/project/${projectId}/heatmap` },
          { label: "Trends",       to: `/project/${projectId}/trends` },
          { label: "Module Stats", to: `/project/${projectId}/module-stats` },
          { label: "Correlation",  to: `/project/${projectId}/correlation` },
          { label: "Packages",     to: `/project/${projectId}/packages` },
          { label: "Risk Score",   to: `/project/${projectId}/risk` },
          { label: "Stats",        to: `/project/${projectId}/stats` },
        ].map(({ label, to }) => (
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
            <label className="text-xs text-gray-500">Metric</label>
            <select
              value={metric}
              onChange={(e) => setMetric(e.target.value)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {TREND_METRICS.map((m) => (
                <option key={m} value={m}>{METRICS[m] ?? m}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500">Stat</label>
            <select
              value={stat}
              onChange={(e) => setStat(e.target.value as StatKey)}
              className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
            >
              {STAT_OPTIONS.map((s) => (
                <option key={s.key} value={s.key}>{s.label}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-1">
          {metricLabel} — {activeStat.label} per module across releases · top 10
        </h2>
        <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 mb-4 max-w-2xl">
          <p className="text-xs text-gray-300 leading-relaxed">{activeStat.desc}</p>
          <p className="text-xs text-gray-600 mt-1">Rising lines indicate worsening values. Modules ranked by their latest release value.</p>
        </div>

        {isLoading ? (
          <div className="h-96 flex items-center justify-center text-gray-600">Loading…</div>
        ) : top.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-gray-600">No trend data yet.</div>
        ) : (
          <div style={{ height: 420 }}>
            <ResponsiveLine
              data={top}
              margin={{ top: 20, right: 160, bottom: 60, left: 60 }}
              xScale={{ type: "point" }}
              yScale={{ type: "linear", min: "auto", max: "auto" }}
              theme={nivoTheme}
              colors={{ scheme: "tableau10" }}
              lineWidth={2}
              pointSize={6}
              pointColor={{ theme: "background" }}
              pointBorderWidth={2}
              pointBorderColor={{ from: "serieColor" }}
              axisBottom={{ tickRotation: -30 }}
              axisLeft={{
                legend: `${metricLabel} (${activeStat.label})`,
                legendPosition: "middle",
                legendOffset: -50,
              }}
              legends={[
                {
                  anchor: "bottom-right",
                  direction: "column",
                  justify: false,
                  translateX: 160,
                  translateY: 0,
                  itemWidth: 150,
                  itemHeight: 16,
                  itemsSpacing: 2,
                  symbolSize: 10,
                  symbolShape: "circle",
                  itemTextColor: "#9ca3af",
                },
              ]}
              tooltip={({ point }) => (
                <div className="bg-gray-800 text-xs px-2 py-1 rounded">
                  <strong>{point.serieId}</strong> · {point.data.xFormatted}
                  <br />
                  <span className="text-gray-400">{activeStat.label}:</span>{" "}
                  <strong>{(point.data.y as number).toFixed(2)}</strong>
                </div>
              )}
            />
          </div>
        )}
      </div>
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
