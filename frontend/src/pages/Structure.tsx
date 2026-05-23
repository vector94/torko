import { useEffect, useState } from "react";
import { useParams, NavLink, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";

const NAV = (projectId: string) => [
  { label: "Overview", to: `/project/${projectId}` },
  { label: "Structure", to: `/project/${projectId}/structure` },
  { label: "Heatmap", to: `/project/${projectId}/heatmap` },
  { label: "Trends", to: `/project/${projectId}/trends` },
  { label: "Module Stats", to: `/project/${projectId}/module-stats` },
  { label: "Correlation",  to: `/project/${projectId}/correlation` },
  { label: "Packages",     to: `/project/${projectId}/packages` },
          { label: "Risk Score",   to: `/project/${projectId}/risk` },
          { label: "Stats",        to: `/project/${projectId}/stats` },
];

export default function Structure() {
  const { projectId } = useParams<{ projectId: string }>();
  const navigate = useNavigate();

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const activeRelease = release || releases[releases.length - 1] || "";

  const { data: groups = [], isLoading } = useQuery({
    queryKey: ["structure", projectId, activeRelease],
    queryFn: () => api.getStructure(projectId!, activeRelease),
    enabled: !!projectId && !!activeRelease,
  });

  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (groups.length > 0) {
      setExpanded(new Set(groups.map((g) => g.group)));
    }
  }, [groups]);

  const toggle = (group: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(group)) next.delete(group);
      else next.add(group);
      return next;
    });
  };

  const totalModules = groups.reduce((s, g) => s + g.modules.length, 0);
  const totalClasses = groups.reduce(
    (s, g) => s + g.modules.reduce((ms, m) => ms + m.class_count, 0),
    0
  );
  const groupCount = groups.filter((g) => g.group !== "root").length;

  return (
    <div>
      {/* Nav */}
      <div className="flex items-center gap-1 mb-6 text-sm">
        {NAV(projectId!).map(({ label, to }) => (
          <NavLink
            key={to}
            to={to}
            end={label === "Overview"}
            className={({ isActive }) =>
              `px-3 py-1.5 rounded-md transition-colors ${
                isActive
                  ? "bg-torko-700 text-white"
                  : "text-gray-400 hover:text-white hover:bg-gray-800"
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
      <div className="grid grid-cols-3 gap-4 mb-6">
        {[
          { label: "Parent groups", value: groupCount },
          { label: "Modules", value: totalModules },
          { label: "Classes", value: totalClasses.toLocaleString() },
        ].map(({ label, value }) => (
          <div key={label} className="bg-gray-900 border border-gray-800 rounded-xl p-4">
            <div className="text-2xl font-bold">{value}</div>
            <div className="text-xs text-gray-500 mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* Tree */}
      {isLoading ? (
        <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
      ) : (
        <div className="space-y-2">
          {groups.map((g) => {
            const isExpanded = expanded.has(g.group);
            const label = g.group === "root" ? "Standalone modules" : g.group;
            const totalLoc = g.modules.reduce((s, m) => s + (m.loc ?? 0), 0);

            return (
              <div
                key={g.group}
                className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden"
              >
                <button
                  onClick={() => toggle(g.group)}
                  className="w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-800/50 transition-colors text-left"
                >
                  <span
                    className="text-gray-500 text-xs transition-transform duration-150"
                    style={{ display: "inline-block", transform: isExpanded ? "rotate(90deg)" : "rotate(0deg)" }}
                  >
                    ▶
                  </span>
                  <span className="font-mono text-sm font-semibold flex-1 truncate">{label}</span>
                  <span className="text-xs text-gray-500 shrink-0">
                    {g.modules.length} module{g.modules.length !== 1 ? "s" : ""}
                  </span>
                  <span className="text-xs text-gray-600 shrink-0 ml-3">
                    {totalLoc.toLocaleString()} LOC
                  </span>
                </button>

                {isExpanded && (
                  <div className="border-t border-gray-800">
                    <table className="w-full text-sm">
                      <tbody>
                        {g.modules.map((m, i) => (
                          <tr
                            key={m.module}
                            className={`hover:bg-gray-800/40 cursor-pointer ${
                              i > 0 ? "border-t border-gray-800/50" : ""
                            }`}
                            onClick={() =>
                              navigate(
                                `/project/${projectId}/heatmap/${encodeURIComponent(m.module)}`
                              )
                            }
                          >
                            <td className="pl-10 pr-4 py-2.5 font-mono text-xs text-gray-300">
                              {m.module}
                            </td>
                            <td className="px-4 py-2.5 text-right text-xs text-gray-500">
                              {m.class_count} classes
                            </td>
                            <td className="px-4 py-2.5 text-right text-xs text-gray-500">
                              {(m.loc ?? 0).toLocaleString()} LOC
                            </td>
                            <td className="px-4 py-2.5 text-right text-xs text-torko-400">
                              drill →
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
