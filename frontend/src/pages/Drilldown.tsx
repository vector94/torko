import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import { METRICS } from "../types";

const COLS = ["loc", "wmc", "cbo", "rfc", "lcom_star", "dit", "noc", "nom", "nof", "fanin", "fanout"];

export default function Drilldown() {
  const { projectId, module } = useParams<{ projectId: string; module: string }>();
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState("ck_loc");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const { data: releases = [] } = useQuery({
    queryKey: ["releases", projectId],
    queryFn: () => api.getReleases(projectId!),
    enabled: !!projectId,
  });

  const [release, setRelease] = useState("");
  const activeRelease = release || releases[releases.length - 1] || "";
  const decodedModule = decodeURIComponent(module ?? "");

  const { data: classes = [], isLoading } = useQuery({
    queryKey: ["drilldown", projectId, activeRelease, decodedModule],
    queryFn: () => api.getDrilldown(projectId!, activeRelease, decodedModule),
    enabled: !!projectId && !!activeRelease && !!decodedModule,
  });

  function toggleSort(key: string) {
    if (sortKey === key) setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    else { setSortKey(key); setSortDir("desc"); }
  }

  const sorted = [...classes].sort((a, b) => {
    const av = (a[sortKey] as number) ?? 0;
    const bv = (b[sortKey] as number) ?? 0;
    return sortDir === "desc" ? bv - av : av - bv;
  });

  // Top 10% threshold for highlighting
  const sortVals = sorted.map((c) => (c[sortKey] as number) ?? 0).sort((a, b) => b - a);
  const threshold = sortVals[Math.floor(sortVals.length * 0.1)] ?? Infinity;

  return (
    <div>
      <div className="flex items-center gap-3 mb-6">
        <button
          onClick={() => navigate(-1)}
          className="text-gray-500 hover:text-white text-sm"
        >
          ← back
        </button>
        <h1 className="font-mono text-lg font-semibold">{decodedModule}</h1>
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

      {isLoading ? (
        <div className="h-64 flex items-center justify-center text-gray-600">Loading…</div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-gray-800 text-gray-500 uppercase tracking-wide">
                <th className="text-left px-4 py-3 sticky left-0 bg-gray-900">Class</th>
                {COLS.map((col) => {
                  const key = `ck_${col}`;
                  return (
                    <th
                      key={col}
                      className="text-right px-3 py-3 cursor-pointer hover:text-white select-none whitespace-nowrap"
                      onClick={() => toggleSort(key)}
                    >
                      {METRICS[col] ?? col}
                      {sortKey === key ? (sortDir === "desc" ? " ▼" : " ▲") : ""}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {sorted.map((cls) => {
                const isHot = ((cls[sortKey] as number) ?? 0) >= threshold;
                return (
                  <tr
                    key={cls.class}
                    className={`border-b border-gray-800/40 ${isHot ? "bg-red-950/20" : "hover:bg-gray-800/30"}`}
                  >
                    <td className="px-4 py-2 font-mono sticky left-0 bg-gray-900 max-w-xs truncate">
                      {isHot && <span className="text-red-400 mr-1">●</span>}
                      {cls.class}
                    </td>
                    {COLS.map((col) => {
                      const val = cls[`ck_${col}`] as number | undefined;
                      return (
                        <td key={col} className="px-3 py-2 text-right text-gray-300">
                          {val != null ? val.toFixed(col === "loc" || col === "nom" || col === "nof" ? 0 : 2) : "—"}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
