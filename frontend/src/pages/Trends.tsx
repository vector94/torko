import { useState } from "react";
import { useParams, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveLine } from "@nivo/line";
import { api } from "../api/client";
import { METRICS } from "../types";

const TREND_METRICS = ["cbo", "wmc", "rfc", "lcom_star", "loc", "nom", "dit"];

export default function Trends() {
  const { projectId } = useParams<{ projectId: string }>();
  const [metric, setMetric] = useState("cbo");

  const { data: series = [], isLoading } = useQuery({
    queryKey: ["trends", projectId, metric],
    queryFn: () => api.getTrends(projectId!, metric),
    enabled: !!projectId,
  });

  // Show only top 10 modules by last-release value to keep chart readable
  const top = [...series]
    .sort((a, b) => {
      const av = a.data[a.data.length - 1]?.y ?? 0;
      const bv = b.data[b.data.length - 1]?.y ?? 0;
      return bv - av;
    })
    .slice(0, 10);

  return (
    <div>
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

        <div className="ml-auto flex items-center gap-2">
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
      </div>

      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4">
        <h2 className="text-sm font-semibold text-gray-400 mb-1">
          {METRICS[metric] ?? metric} across releases — top 10 modules
        </h2>
        <p className="text-xs text-gray-600 mb-4">
          Rising lines indicate worsening maintainability. Ranked by latest release value.
        </p>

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
              axisLeft={{ legend: METRICS[metric] ?? metric, legendPosition: "middle", legendOffset: -50 }}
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
                  <strong>{point.serieId}</strong> · {point.data.xFormatted}:{" "}
                  <strong>{point.data.yFormatted}</strong>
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
