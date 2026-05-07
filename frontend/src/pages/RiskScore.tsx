import { useState } from "react";
import { useParams, NavLink } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { METRICS } from "../types";

const WEIGHT_KEYS = ["cbo", "wmc", "lcom_star", "loc", "dit", "noc"] as const;
type WeightKey = typeof WEIGHT_KEYS[number];

const DEFAULT_WEIGHTS: Record<WeightKey, number> = {
  cbo: 0.25, wmc: 0.25, lcom_star: 0.20, loc: 0.15, dit: 0.10, noc: 0.05,
};

export default function RiskScore() {
  const { projectId } = useParams<{ projectId: string }>();
  const [weights, setWeights] = useState<Record<WeightKey, number>>(DEFAULT_WEIGHTS);

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const activeRelease = release || releases[releases.length - 1] || "";

  const totalWeight = WEIGHT_KEYS.reduce((s, k) => s + weights[k], 0);

  const { data: risk = [], isLoading } = useQuery({
    queryKey: ["risk", projectId, activeRelease, weights],
    queryFn: () => api.getRisk(projectId!, activeRelease, weights),
    enabled: !!projectId && !!activeRelease,
  });

  function exportCsv() {
    if (!risk.length) return;
    const cols = ["module", "risk_score", ...WEIGHT_KEYS];
    const header = cols.join(",");
    const rows = risk.map((r) => cols.map((c) => r[c] ?? "").join(","));
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `torko-risk-${projectId}-${activeRelease}.csv`;
    a.click();
  }

  const maxScore = risk[0]?.risk_score ?? 1;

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
          <select
            value={activeRelease}
            onChange={(e) => setRelease(e.target.value)}
            className="bg-gray-900 border border-gray-700 rounded-md px-3 py-1.5 text-sm focus:outline-none"
          >
            {releases.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Weight sliders */}
        <div className="col-span-1 bg-gray-900 border border-gray-800 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-gray-400 mb-4">Risk Weights</h2>
          <div className="space-y-4">
            {WEIGHT_KEYS.map((k) => (
              <div key={k}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-gray-300">{METRICS[k] ?? k}</span>
                  <span className="text-gray-500">{((weights[k] / totalWeight) * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={weights[k]}
                  onChange={(e) =>
                    setWeights((w) => ({ ...w, [k]: parseFloat(e.target.value) }))
                  }
                  className="w-full accent-torko-500"
                />
              </div>
            ))}
          </div>
          <div className="mt-4 text-xs text-gray-600">
            Weights are normalised — ratios matter, not absolute values.
          </div>
        </div>

        {/* Risk table */}
        <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
            <h2 className="text-sm font-semibold text-gray-400">
              Module Maintainability Risk Ranking
            </h2>
            <button
              onClick={exportCsv}
              className="text-xs text-torko-400 hover:text-torko-300"
            >
              Export CSV
            </button>
          </div>

          {isLoading ? (
            <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-500 text-xs uppercase tracking-wide">
                  <th className="text-left px-4 py-2">#</th>
                  <th className="text-left px-4 py-2">Module</th>
                  <th className="text-right px-4 py-2">Risk</th>
                  <th className="text-right px-4 py-2">CBO</th>
                  <th className="text-right px-4 py-2">WMC</th>
                  <th className="text-right px-4 py-2">LCOM*</th>
                  <th className="text-right px-4 py-2">LOC</th>
                </tr>
              </thead>
              <tbody>
                {risk.map((r, i) => {
                  const pct = ((r.risk_score / maxScore) * 100).toFixed(0);
                  const colour =
                    r.risk_score > 0.7 * maxScore
                      ? "bg-red-500"
                      : r.risk_score > 0.4 * maxScore
                      ? "bg-yellow-500"
                      : "bg-green-500";
                  return (
                    <tr key={r.module} className="border-t border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-4 py-2 text-gray-600 text-xs">{i + 1}</td>
                      <td className="px-4 py-2 font-mono text-xs">{r.module}</td>
                      <td className="px-4 py-2 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="w-16 h-1.5 bg-gray-800 rounded-full overflow-hidden">
                            <div className={`h-full ${colour} rounded-full`} style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs tabular-nums">{r.risk_score.toFixed(3)}</span>
                        </div>
                      </td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.cbo != null ? (r.cbo as number).toFixed(1) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.wmc != null ? (r.wmc as number).toFixed(1) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.lcom_star != null ? (r.lcom_star as number).toFixed(3) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.loc != null ? (r.loc as number).toLocaleString() : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
