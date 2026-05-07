import { useState } from "react";
import { useParams, useNavigate, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveHeatMap } from "@nivo/heatmap";
import { api } from "../api/client";
import { METRICS } from "../types";

const SHOW_METRICS = ["cbo", "wmc", "rfc", "lcom_star", "dit", "noc", "loc", "nom", "fanin", "fanout"];

export default function Heatmap() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: raw = [], isLoading } = useQuery({
    queryKey: ["heatmap", projectId, activeRelease],
    queryFn: () => api.getHeatmap(projectId!, activeRelease),
    enabled: !!projectId && !!activeRelease,
  });

  // Filter to desired metrics and normalise per-column (0–1)
  const heatData = raw.map((row) => ({
    id: row.id,
    data: SHOW_METRICS.map((m) => ({
      x: METRICS[m] ?? m,
      y: row.data.find((d) => d.x === m)?.y ?? 0,
    })),
  }));

  // Per-metric max for normalisation tooltip display
  const metricMax: Record<string, number> = {};
  raw.forEach((row) =>
    row.data.forEach((d) => {
      if (!metricMax[d.x] || d.y > metricMax[d.x]) metricMax[d.x] = d.y;
    })
  );

  return (
    <div>
      {/* Nav */}
      <div className="flex items-center gap-1 mb-6 text-sm">
        {[
          { label: "Overview", to: `/project/${projectId}` },
          { label: "Structure", to: `/project/${projectId}/structure` },
          { label: "Heatmap", to: `/project/${projectId}/heatmap` },
          { label: "Trends", to: `/project/${projectId}/trends` },
          { label: "Risk Score", to: `/project/${projectId}/risk` },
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
        <div className="ml-auto">
          <select
            value={activeRelease}
            onChange={(e) => setRelease(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {releases.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-1">Module × Metric Heatmap</h2>
        <p className="text-xs text-gray-600 mb-4">Click any cell to drill down into that module's classes.</p>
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
              axisTop={{
                tickSize: 5,
                tickPadding: 5,
                tickRotation: -30,
                legend: "",
              }}
              axisLeft={{ tickSize: 5, tickPadding: 5 }}
              onClick={(cell) => {
                const moduleId = cell.serieId as string;
                navigate(`/project/${projectId}/heatmap/${encodeURIComponent(moduleId)}`);
              }}
              tooltip={({ cell }) => (
                <div className="bg-gray-800 text-xs px-2 py-1 rounded">
                  <strong>{cell.serieId}</strong> · {cell.data.x}:{" "}
                  <strong>{(cell.data.y as number).toFixed(2)}</strong>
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
