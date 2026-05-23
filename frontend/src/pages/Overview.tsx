import { useState } from "react";
import { useParams, useNavigate, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ResponsiveBar } from "@nivo/bar";
import { api } from "../api/client";


export default function Overview() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState<string>("");
  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: modules = [], isLoading } = useQuery({
    queryKey: ["modules", projectId, activeRelease],
    queryFn: () => api.getModules(projectId!, activeRelease),
    enabled: !!projectId && !!activeRelease,
  });

  const totalClasses = modules.reduce((s, m) => s + (m.class_count ?? 0), 0);
  const totalLOC = modules.reduce((s, m) => s + (m.loc ?? 0), 0);

  const barData = [...modules]
    .sort((a, b) => (b.loc ?? 0) - (a.loc ?? 0))
    .slice(0, 20)
    .map((m) => ({ module: m.module.replace(/^hudi-/, ""), loc: m.loc ?? 0, classes: m.class_count }));

  return (
    <div>
      {/* Nav */}
      <div className="flex items-center gap-1 mb-6 text-sm">
        {[
          { label: "Overview", to: `/project/${projectId}` },
          { label: "Structure", to: `/project/${projectId}/structure` },
          { label: "Heatmap", to: `/project/${projectId}/heatmap` },
          { label: "Trends", to: `/project/${projectId}/trends` },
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

        <div className="ml-auto">
          <select
            value={activeRelease}
            onChange={(e) => setRelease(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {releases.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-3 gap-4 mb-8">
        {[
          { label: "Modules",       value: modules.length,                note: "Maven modules in this release" },
          { label: "Classes",       value: totalClasses.toLocaleString(), note: "Total Java classes across all modules" },
          { label: "Lines of Code", value: totalLOC.toLocaleString(),     note: "Sum of LOC across all modules" },
        ].map(({ label, value, note }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <div className="text-2xl font-bold">{value}</div>
            <div className="text-xs text-gray-500 mt-1">{label}</div>
            <div className="text-xs text-gray-600 mt-0.5 italic">{note}</div>
          </div>
        ))}
      </div>

      {/* LOC bar chart */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl p-4 mb-8">
        <h2 className="text-sm font-semibold text-gray-400 mb-4">Lines of Code by Module (top 20)</h2>
        {isLoading ? (
          <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
        ) : (
          <div style={{ height: 320 }}>
            <ResponsiveBar
              data={barData}
              keys={["loc"]}
              indexBy="module"
              margin={{ top: 10, right: 20, bottom: 80, left: 60 }}
              padding={0.3}
              colors={["#4a5eff"]}
              theme={nivoTheme}
              axisBottom={{ tickRotation: -40 }}
              axisLeft={{ legend: "LOC", legendPosition: "middle", legendOffset: -50 }}
              tooltip={({ data }) => (
                <div className="bg-gray-800 text-xs px-2 py-1 rounded">
                  {data.module}: <strong>{data.loc.toLocaleString()}</strong> LOC · {data.classes} classes
                </div>
              )}
            />
          </div>
        )}
      </div>

      {/* Module table */}
      <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-800 text-gray-500 text-xs uppercase tracking-wide">
              <th className="text-left px-4 py-3">Module</th>
              <th className="text-right px-4 py-3">Classes</th>
              <th className="text-right px-4 py-3">LOC</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {modules.map((m) => (
              <tr
                key={m.module}
                className="border-b border-gray-800/50 hover:bg-gray-800/40 cursor-pointer"
                onClick={() => navigate(`/project/${projectId}/heatmap/${encodeURIComponent(m.module)}`)}
              >
                <td className="px-4 py-3 font-mono text-xs">{m.module}</td>
                <td className="px-4 py-3 text-right text-gray-400">{m.class_count}</td>
                <td className="px-4 py-3 text-right">{m.loc?.toLocaleString() ?? "—"}</td>
                <td className="px-4 py-3 text-right text-torko-400 text-xs">drill →</td>
              </tr>
            ))}
          </tbody>
        </table>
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
