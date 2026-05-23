import { useState } from "react";
import { useParams, useNavigate, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveHeatMap } from "@nivo/heatmap";
import { api } from "../api/client";
import { METRICS } from "../types";

const SHOW_METRICS = ["cbo", "cbo_modified", "wmc", "rfc", "lcom_star", "dit", "noc", "loc", "nom", "nof", "fanin", "fanout"];

const STAT_OPTIONS = [
  {
    key: "mean",
    label: "Mean",
    desc: "Central tendency — arithmetic average: sum of all class values divided by the number of classes. Sensitive to outlier classes — one unusually large class can raise the module average significantly.",
  },
  {
    key: "median",
    label: "Median",
    desc: "Central tendency — the middle value when all class values in the module are sorted. 50% of classes fall below this value and 50% above. Preferred over mean for skewed OO metrics because a few extreme classes do not pull it up.",
  },
  {
    key: "sd",
    label: "SD",
    desc: "Spread — Standard Deviation: the square root of the average squared deviation from the mean. A high SD means classes within the module are very inconsistent — some may be fine while others are extreme outliers.",
  },
  {
    key: "iqr",
    label: "IQR",
    desc: "Spread — Interquartile Range (Q3 − Q1): the range covered by the middle 50% of class values. Unlike SD, it is not affected by extreme outliers. A high IQR means wide variation even among typical classes, not just at the extremes.",
  },
  {
    key: "cv",
    label: "CV",
    desc: "Relative spread — Coefficient of Variation (SD ÷ Mean): expresses how large the standard deviation is relative to the mean. Makes spread comparable across modules of different sizes or metrics with different scales. A CV > 1 indicates high variability relative to the average.",
  },
  {
    key: "p90",
    label: "P90",
    desc: "Upper tail — 90th percentile: 90% of classes in the module are at or below this value. Useful for spotting modules where a minority of classes are problematic even if the typical class looks fine.",
  },
  {
    key: "max",
    label: "Max",
    desc: "Extreme — the single highest value observed across all classes in the module. Identifies the worst-case class. A high max with a low median signals one or two outlier classes driving the risk rather than a systemic problem.",
  },
  {
    key: "sum",
    label: "Sum",
    desc: "Total — sum of all class values in the module. Meaningful for additive size metrics (LOC, NOM, NOF, FanIn, FanOut) where the module-level total matters. Not appropriate for quality metrics like CBO or LCOM* where averaging is more suitable.",
  },
] as const;

type StatKey = "mean" | "median" | "sd" | "iqr" | "cv" | "p90" | "max" | "sum";

export default function Heatmap() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const [stat, setStat] = useState<StatKey>("median");
  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: raw = [], isLoading } = useQuery({
    queryKey: ["heatmap", projectId, activeRelease],
    queryFn: () => api.getHeatmap(projectId!, activeRelease),
    enabled: !!projectId && !!activeRelease,
  });

  const heatData = raw.map((row) => ({
    id: row.id,
    data: SHOW_METRICS.map((m) => {
      const cell = row.data.find((d) => d.x === m);
      return {
        x: METRICS[m] ?? m,
        y: (cell?.[stat] ?? 0) as number,
      };
    }),
  }));

  const activeStat = STAT_OPTIONS.find((s) => s.key === stat)!;

  return (
    <div>
      {/* Nav */}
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

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-1">
          Module × Metric Heatmap — {activeStat.label}
        </h2>
        <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-3 py-2 mb-4 max-w-2xl">
          <p className="text-xs text-gray-300 leading-relaxed">{activeStat.desc}</p>
          <p className="text-xs text-gray-600 mt-1">Click any cell to drill into that module's classes.</p>
        </div>
        {isLoading ? (
          <div className="h-96 flex items-center justify-center text-gray-600">Loading…</div>
        ) : heatData.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-gray-600">No data for this release.</div>
        ) : (
          <div style={{ height: Math.max(400, heatData.length * 28 + 80) }}>
            <ResponsiveHeatMap
              data={heatData}
              margin={{ top: 60, right: 20, bottom: 20, left: 180 }}
              valueFormat=".2f"
              theme={nivoTheme}
              colors={{ type: "sequential", scheme: "yellow_orange_red" }}
              axisTop={{ tickSize: 5, tickPadding: 5, tickRotation: -30 }}
              axisLeft={{ tickSize: 5, tickPadding: 5 }}
              onClick={(cell) => {
                navigate(`/project/${projectId}/heatmap/${encodeURIComponent(cell.serieId as string)}`);
              }}
              tooltip={({ cell }) => (
                <div className="bg-gray-800 text-xs px-2 py-1 rounded space-y-0.5">
                  <div><strong>{cell.serieId}</strong> · {cell.data.x}</div>
                  <div className="text-gray-400">{activeStat.label}: <strong className="text-white">{(cell.data.y as number).toFixed(2)}</strong></div>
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
  axis: { ticks: { text: { fill: "#6b7280" } } },
  tooltip: { container: { background: "#111827", color: "#f9fafb" } },
};
