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

const STAT_OPTIONS = [
  { key: "mean",   label: "Mean",   desc: "Arithmetic average across all classes in the module. Sensitive to outlier classes — one very high-CBO class can inflate the module's mean significantly." },
  { key: "median", label: "Median", desc: "Middle value when all class values are sorted. 50% of classes fall below, 50% above. Preferred for skewed OO metrics — a few extreme classes do not distort it." },
  { key: "p90",    label: "P90",    desc: "90th percentile — 90% of classes are at or below this value. Risk score based on P90 highlights modules where even the better classes are still problematic." },
  { key: "max",    label: "Max",    desc: "Highest single class value in the module. Risk score based on Max flags modules with at least one extreme outlier class, regardless of how typical classes look." },
  { key: "sd",     label: "SD",     desc: "Standard Deviation — spread of class values around the mean. A high SD-based risk flags modules that are internally inconsistent rather than uniformly bad." },
  { key: "iqr",    label: "IQR",    desc: "Interquartile Range (Q3 − Q1) — spread of the middle 50% of class values. Robust to extremes. High IQR-based risk means wide variation even among typical classes." },
  { key: "cv",     label: "CV",     desc: "Coefficient of Variation (SD ÷ Mean) — relative spread normalised by the mean. Comparable across modules of different sizes. High CV means high variability relative to the module's average." },
  { key: "sum",    label: "Sum",    desc: "Total across all classes. Appropriate for size metrics (LOC, NOM). Using Sum for quality metrics like CBO makes larger modules appear riskier simply because they have more classes." },
] as const;

type StatKey = "mean" | "median" | "p90" | "max" | "sd" | "iqr" | "cv" | "sum";

export default function RiskScore() {
  const { projectId } = useParams<{ projectId: string }>();
  const [weights, setWeights] = useState<Record<WeightKey, number>>(DEFAULT_WEIGHTS);
  const [stat, setStat] = useState<StatKey>("median");

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const activeRelease = release || releases[releases.length - 1] || "";

  const totalWeight = WEIGHT_KEYS.reduce((s, k) => s + weights[k], 0);

  const { data: risk = [], isLoading } = useQuery({
    queryKey: ["risk", projectId, activeRelease, weights, stat],
    queryFn: () => api.getRisk(projectId!, activeRelease, weights, stat),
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
          { label: "Stats",        to: `/project/${projectId}/stats` },
          { label: "Module Stats", to: `/project/${projectId}/module-stats` },
          { label: "Correlation",  to: `/project/${projectId}/correlation` },
          { label: "Risk Score",   to: `/project/${projectId}/risk` },
          { label: "Packages",     to: `/project/${projectId}/packages` },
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

      {/* Description box */}
      <div className="bg-gray-800/50 border border-gray-700 rounded-lg px-4 py-3 mb-4 max-w-3xl space-y-3">
        <div>
          <p className="text-xs text-gray-400 font-semibold uppercase tracking-wide mb-1">Formula</p>
          <div className="font-mono text-xs text-gray-200 bg-gray-900 rounded px-3 py-2 inline-block">
            Risk(m) = &Sigma;<sub>i</sub> ( w<sub>i</sub> / &Sigma;<sub>j</sub>w<sub>j</sub> ) &times; rank<sub>i</sub>(m)
          </div>
        </div>
        <div className="text-xs text-gray-400 leading-relaxed space-y-1">
          <p>
            <span className="text-gray-200">rank<sub>i</sub>(m)</span> = percentile rank of module <span className="text-gray-200">m</span> on metric <span className="text-gray-200">i</span> =
            {" "}number of modules scoring lower than <span className="text-gray-200">m</span> on metric <span className="text-gray-200">i</span>, divided by total number of modules.
            Range: 0 (lowest) → 1 (highest).
          </p>
          <p>
            <span className="text-gray-200">w<sub>i</sub></span> = weight assigned to metric <span className="text-gray-200">i</span> via the sliders.
            Weights are normalised by their sum before use, so only the ratios between weights matter.
          </p>
          <p>
            The final score is always in [0, 1]. A score of 1 means the module ranks highest on every weighted metric simultaneously.
          </p>
        </div>
        <div className="border-t border-gray-700 pt-2">
          <p className="text-xs text-gray-500 leading-relaxed">
            <span className="text-gray-300">Stat used for ranking ({STAT_OPTIONS.find(s => s.key === stat)?.label}):</span>{" "}
            {STAT_OPTIONS.find(s => s.key === stat)?.desc}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* Weight sliders */}
        <div className="col-span-1 bg-gray-900 border border-gray-800 rounded-xl p-4">
          <h2 className="text-sm font-semibold text-gray-400 mb-1">Risk Weights</h2>
          <p className="text-xs text-gray-600 mb-4">Ratios matter, not absolute values — weights are normalised to sum to 1 before scoring.</p>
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
        </div>

        {/* Risk table */}
        <div className="col-span-2 bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-gray-800">
            <div>
              <h2 className="text-sm font-semibold text-gray-400">Module Maintainability Risk Ranking</h2>
              <p className="text-xs text-gray-600">Metric values shown are the {STAT_OPTIONS.find(s => s.key === stat)?.label} per module · same values used for scoring</p>
            </div>
            <button onClick={exportCsv} className="text-xs text-torko-400 hover:text-torko-300">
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
                  <th className="text-right px-4 py-2" title="Coupling Between Objects">CBO</th>
                  <th className="text-right px-4 py-2" title="Weighted Methods per Class">WMC</th>
                  <th className="text-right px-4 py-2" title="Lack of Cohesion of Methods (normalised 0–1)">LCOM*</th>
                  <th className="text-right px-4 py-2" title="Lines of Code">LOC</th>
                  <th className="text-right px-4 py-2" title="Depth of Inheritance Tree">DIT</th>
                  <th className="text-right px-4 py-2" title="Number of Children">NOC</th>
                </tr>
              </thead>
              <tbody>
                {risk.map((r, i) => {
                  const pct = ((r.risk_score / maxScore) * 100).toFixed(0);
                  const colour =
                    r.risk_score > 0.7 * maxScore ? "bg-red-500"
                    : r.risk_score > 0.4 * maxScore ? "bg-yellow-500"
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
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.cbo != null ? (r.cbo as number).toFixed(2) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.wmc != null ? (r.wmc as number).toFixed(2) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.lcom_star != null ? (r.lcom_star as number).toFixed(3) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.loc != null ? (r.loc as number).toFixed(2) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.dit != null ? (r.dit as number).toFixed(2) : "—"}</td>
                      <td className="px-4 py-2 text-right text-gray-400 text-xs">{r.noc != null ? (r.noc as number).toFixed(2) : "—"}</td>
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
