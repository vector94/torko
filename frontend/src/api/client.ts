const BASE = import.meta.env.VITE_API_URL ?? "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, options);
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText);
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  analyse: (body: { github_url: string; releases: string[]; tools: string[] }) =>
    request<{ job_id: string; status: string; project_id: string }>("/analyse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),

  getJob: (jobId: string) =>
    request<import("../types").Job>(`/jobs/${jobId}`),

  listProjects: () =>
    request<import("../types").Project[]>("/projects"),

  getReleases: (projectId: string) =>
    request<string[]>(`/releases/${projectId}`),

  getModules: (projectId: string, release: string) =>
    request<import("../types").ModuleRow[]>(`/modules/${projectId}/${release}`),

  getHeatmap: (projectId: string, release: string) =>
    request<import("../types").HeatmapRow[]>(`/heatmap/${projectId}/${release}`),

  getDrilldown: (projectId: string, release: string, module: string) =>
    request<import("../types").DrilldownClass[]>(
      `/drilldown/${projectId}/${release}/${encodeURIComponent(module)}`
    ),

  getTrends: (projectId: string, metric: string) =>
    request<import("../types").TrendSeries[]>(`/trends/${projectId}?metric=${metric}`),

  getRisk: (projectId: string, release: string, weights: Record<string, number>, stat: string) => {
    const params = new URLSearchParams({
      w_cbo: String(weights.cbo ?? 0.25),
      w_wmc: String(weights.wmc ?? 0.25),
      w_lcom: String(weights.lcom_star ?? 0.20),
      w_loc: String(weights.loc ?? 0.15),
      w_dit: String(weights.dit ?? 0.10),
      w_noc: String(weights.noc ?? 0.05),
      stat,
    });
    return request<import("../types").RiskRow[]>(`/risk/${projectId}/${release}?${params}`);
  },

  getCorrelation: (projectId: string, release: string, x: string, y: string, stat: string) =>
    request<import("../types").CorrelationPoint[]>(
      `/correlation/${projectId}/${release}?x=${x}&y=${y}&stat=${stat}`
    ),

  getStructure: (projectId: string, release: string) =>
    request<import("../types").StructureGroup[]>(`/structure/${projectId}/${release}`),

  getStats: (projectId: string) =>
    request<Record<string, Record<string, import("../types").MetricStats>>>(`/stats/${projectId}`),

  getHistogram: (projectId: string, release: string, metric: string, bins?: number) =>
    request<import("../types").HistogramBin[]>(
      `/histogram/${projectId}/${release}/${metric}${bins ? `?bins=${bins}` : ""}`
    ),

  getPackages: (projectId: string, release: string, depth: number) =>
    request<import("../types").PackageRow[]>(
      `/packages/${projectId}/${release}?depth=${depth}`
    ),

  getModuleStats: (projectId: string, release: string) =>
    request<import("../types").ModuleStatsData>(`/module-stats/${projectId}/${release}`),

  deleteProject: (projectId: string) =>
    request<{ deleted: string }>(`/projects/${projectId}`, { method: "DELETE" }),
};
