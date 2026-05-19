import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Job } from "../types";

const DEFAULT_RELEASES = "release-0.13.0, release-0.14.0";

export default function Home() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");
  const [releasesInput, setReleasesInput] = useState(DEFAULT_RELEASES);
  const [tools, setTools] = useState<Record<string, boolean>>({ ck: true, ckjm: false });
  const [jobId, setJobId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: projects } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const { data: job } = useQuery<Job>({
    queryKey: ["job", jobId],
    queryFn: () => api.getJob(jobId!),
    enabled: !!jobId,
    refetchInterval: (q) => {
      const status = q.state.data?.status;
      return status === "completed" || status === "failed" ? false : 2000;
    },
  });

  useEffect(() => {
    if (job?.status === "completed" && job.project_id) {
      navigate(`/project/${job.project_id}`);
    }
  }, [job, navigate]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const releases = releasesInput
        .split(",")
        .map((r) => r.trim())
        .filter(Boolean);
      if (!releases.length) throw new Error("Enter at least one release tag.");
      const selectedTools = Object.entries(tools).filter(([, v]) => v).map(([k]) => k);
      if (!selectedTools.length) throw new Error("Select at least one tool.");
      const res = await api.analyse({ github_url: url.trim(), releases, tools: selectedTools });
      setJobId(res.job_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const isRunning = job && job.status !== "completed" && job.status !== "failed";

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-10 text-center">
        <h1 className="text-4xl font-bold mb-2">torko</h1>
        <p className="text-gray-400">
          Turn any Java GitHub repository into rich interactive code quality insights.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm text-gray-400 mb-1">GitHub Repository URL</label>
          <input
            type="url"
            required
            placeholder="https://github.com/apache/hudi"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 text-sm focus:outline-none focus:border-torko-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-1">
            Release tags <span className="text-gray-600">(comma-separated)</span>
          </label>
          <input
            type="text"
            required
            placeholder="release-0.13.0, release-0.14.0"
            value={releasesInput}
            onChange={(e) => setReleasesInput(e.target.value)}
            className="w-full bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 text-sm font-mono focus:outline-none focus:border-torko-500"
          />
        </div>

        <div>
          <label className="block text-sm text-gray-400 mb-2">Metrics tools</label>
          <div className="flex gap-4">
            {[
              { key: "ck", label: "CK", desc: "Source-level OO metrics (CBO, WMC, LCOM*, …)" },
              { key: "ckjm", label: "CKJM", desc: "Bytecode-level metrics (Ca, NPM) via Maven Central" },
            ].map(({ key, label, desc }) => (
              <label
                key={key}
                className={`flex items-start gap-3 flex-1 cursor-pointer border rounded-lg px-4 py-3 transition-colors ${
                  tools[key]
                    ? "border-torko-600 bg-torko-950/30"
                    : "border-gray-700 bg-gray-900 hover:border-gray-600"
                }`}
              >
                <input
                  type="checkbox"
                  checked={!!tools[key]}
                  onChange={(e) => setTools((prev) => ({ ...prev, [key]: e.target.checked }))}
                  className="mt-0.5 accent-torko-500"
                />
                <div>
                  <div className="text-sm font-semibold">{label}</div>
                  <div className="text-xs text-gray-500 mt-0.5">{desc}</div>
                </div>
              </label>
            ))}
          </div>
        </div>

        {error && (
          <p className="text-red-400 text-sm bg-red-950/40 border border-red-900 rounded-lg px-4 py-2">
            {error}
          </p>
        )}

        {isRunning && (
          <div className="bg-gray-900 border border-gray-700 rounded-lg px-4 py-3 text-sm">
            <div className="flex items-center gap-2 mb-1">
              <span className="w-2 h-2 rounded-full bg-torko-500 animate-pulse" />
              <span className="font-medium">{job.status}</span>
            </div>
            <p className="text-gray-400">{job.progress}</p>
          </div>
        )}

        {job?.status === "failed" && (
          <p className="text-red-400 text-sm bg-red-950/40 border border-red-900 rounded-lg px-4 py-2">
            Analysis failed: {job.error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || !!isRunning}
          className="w-full bg-torko-600 hover:bg-torko-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold py-3 rounded-lg transition-colors"
        >
          {submitting ? "Submitting…" : isRunning ? "Analysing…" : "Analyse"}
        </button>
      </form>

      {projects && projects.length > 0 && (
        <div className="mt-12">
          <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
            Recent Analyses
          </h2>
          <div className="space-y-2">
            {projects.map((p) => (
              <button
                key={p.id}
                onClick={() => navigate(`/project/${p.id}`)}
                className="w-full text-left bg-gray-900 hover:bg-gray-800 border border-gray-800 rounded-lg px-4 py-3 transition-colors"
              >
                <div className="font-medium text-sm">{p.name}</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {p.github_url} · {p.releases?.split(",").length ?? 0} release(s)
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
