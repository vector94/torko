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

export interface HeatmapRow {
  id: string;
  data: { x: string; y: number }[];
}

export interface TrendSeries {
  id: string;
  data: { x: string; y: number }[];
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

export const METRICS: Record<string, string> = {
  cbo: "CBO",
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
};
