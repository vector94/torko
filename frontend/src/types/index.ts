export interface Project {
  id: string;
  name: string;
  github_url: string;
  created_at: string;
  releases: string | null;
  total_classes: number;
  total_modules: number;
}

export interface Job {
  id: string;
  project_id: string;
  status: "queued" | "running" | "completed" | "failed";
  progress: string | null;
  releases: string | null;
  tools: string | null;
  error: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface ModuleRow {
  module: string;
  class_count: number;
  loc?: number;
  nom?: number;
  nof?: number;
  cbo?: number;
  wmc?: number;
  rfc?: number;
  dit?: number;
  noc?: number;
  lcom?: number;
  lcom_star?: number;
  fanin?: number;
  fanout?: number;
  [key: string]: number | string | undefined;
}

export interface HeatmapCell {
  x: string;
  mean: number;
  median: number;
  p90: number;
  max: number;
  sum: number;
  sd: number;
  iqr: number;
  cv: number | null;
}

export interface HeatmapRow {
  id: string;
  data: HeatmapCell[];
}

export interface TrendPoint {
  x: string;
  mean: number;
  median: number;
  p90: number;
  max: number;
  sum: number;
  sd: number;
  iqr: number;
  cv: number;
}

export interface TrendSeries {
  id: string;
  data: TrendPoint[];
}

export interface RiskRow {
  module: string;
  risk_score: number;
  [key: string]: number | string;
}

export interface DrilldownClass {
  class: string;
  package: string;
  [key: string]: number | string;
}

export interface StructureModule {
  module: string;
  class_count: number;
  loc: number;
}

export interface StructureGroup {
  group: string;
  modules: StructureModule[];
}

export interface CorrelationPoint {
  module: string;
  x: number;
  y: number;
}

export interface MetricStats {
  n: number;
  min: number;
  q1: number;
  median: number;
  mean: number;
  q3: number;
  p90: number;
  max: number;
  std: number;
  iqr: number;
  cv: number | null;
  whisker_low: number;
  whisker_high: number;
  outlier_count: number;
  zero_count: number;
  zero_pct: number;
}

export interface ModuleStatsData {
  [module: string]: {
    [metric: string]: MetricStats;
  };
}

export interface HistogramBin {
  bin: string;
  count: number;
  [key: string]: string | number;
}

export interface PackageRow {
  package: string;
  num_classes: number;
  mean_cbo?: number;
  median_cbo?: number;
  max_cbo?: number;
  mean_wmc?: number;
  median_wmc?: number;
  max_wmc?: number;
  total_wmc?: number;
  mean_lcom_star?: number;
  median_lcom_star?: number;
  mean_loc?: number;
  total_loc?: number;
  mean_rfc?: number;
  max_rfc?: number;
  mean_dit?: number;
  max_dit?: number;
  [key: string]: number | string | undefined;
}

export const METRICS: Record<string, string> = {
  cbo: "CBO",
  cbo_modified: "CBO Modified",
  wmc: "WMC",
  rfc: "RFC",
  lcom: "LCOM",
  lcom_star: "LCOM*",
  dit: "DIT",
  noc: "NOC",
  loc: "LOC",
  nom: "NOM",
  nof: "NOF",
  fanin: "FanIn",
  fanout: "FanOut",
  ca: "Ca (Afferent)",
  npm: "NPM",
};
