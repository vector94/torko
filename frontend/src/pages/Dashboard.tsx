import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../api/client";

export default function Dashboard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const { data: projects = [], isLoading } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteProject,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["projects"] });
      setConfirmDelete(null);
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64 text-gray-600">
        Loading repositories…
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="max-w-xl mx-auto text-center mt-24">
        <p className="text-gray-500 text-lg mb-4">No repositories analysed yet.</p>
        <button
          onClick={() => navigate("/")}
          className="bg-torko-600 hover:bg-torko-500 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors"
        >
          Analyse your first repo
        </button>
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-xl font-bold">Repositories</h1>
        <button
          onClick={() => navigate("/")}
          className="bg-torko-600 hover:bg-torko-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors"
        >
          + Analyse new repo
        </button>
      </div>

      <div className="space-y-3">
        {projects.map((p) => {
          const releaseList = p.releases ? p.releases.split(",") : [];
          const isDeleting = deleteMutation.isPending && confirmDelete === p.id;

          return (
            <div
              key={p.id}
              className="bg-gray-900 border border-gray-800 rounded-xl p-5 flex items-center gap-4"
            >
              {/* Repo icon */}
              <div className="shrink-0 w-10 h-10 rounded-lg bg-torko-900/60 border border-torko-800 flex items-center justify-center text-torko-400">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22" />
                </svg>
              </div>

              {/* Info */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-semibold text-sm truncate">{p.name}</span>
                  <a
                    href={p.github_url}
                    target="_blank"
                    rel="noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="text-gray-600 hover:text-gray-400 shrink-0"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                  </a>
                </div>
                <p className="text-xs text-gray-500 truncate">{p.github_url}</p>

                <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                  <span>{releaseList.length} release{releaseList.length !== 1 ? "s" : ""}</span>
                  <span>{p.total_modules ?? 0} modules</span>
                  <span>{(p.total_classes ?? 0).toLocaleString()} classes</span>
                  <span className="text-gray-700">
                    {new Date(p.created_at).toLocaleDateString()}
                  </span>
                </div>

                {/* Release tags */}
                {releaseList.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-2">
                    {releaseList.slice(0, 6).map((r) => (
                      <span key={r} className="bg-gray-800 text-gray-400 text-xs px-2 py-0.5 rounded-full font-mono">
                        {r}
                      </span>
                    ))}
                    {releaseList.length > 6 && (
                      <span className="text-gray-600 text-xs px-1 py-0.5">
                        +{releaseList.length - 6} more
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => navigate(`/project/${p.id}`)}
                  className="bg-gray-800 hover:bg-gray-700 text-sm px-3 py-1.5 rounded-lg transition-colors"
                >
                  Open
                </button>

                {confirmDelete === p.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => deleteMutation.mutate(p.id)}
                      disabled={isDeleting}
                      className="bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white text-xs px-3 py-1.5 rounded-lg transition-colors"
                    >
                      {isDeleting ? "Deleting…" : "Confirm"}
                    </button>
                    <button
                      onClick={() => setConfirmDelete(null)}
                      className="text-gray-500 hover:text-gray-300 text-xs px-2 py-1.5"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setConfirmDelete(p.id)}
                    className="text-gray-600 hover:text-red-400 p-1.5 rounded-lg transition-colors"
                    title="Delete repository"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                    </svg>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {deleteMutation.isError && (
        <p className="text-red-400 text-sm mt-3">
          Delete failed: {(deleteMutation.error as Error).message}
        </p>
      )}
    </div>
  );
}
