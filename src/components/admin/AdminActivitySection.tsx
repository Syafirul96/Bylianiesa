"use client";

import { useEffect, useMemo, useState } from "react";
import type { AdminActivityLogRecord } from "@/lib/orderStorage";
import { SectionCard } from "./AdminFieldPrimitives";

export function AdminActivitySection() {
  const [logs, setLogs] = useState<AdminActivityLogRecord[]>([]);
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/activity", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        logs?: AdminActivityLogRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to load activity logs.");
        return;
      }
      setLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch {
      setError("Network error while loading activity logs.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (log) =>
        log.actor.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.targetType.toLowerCase().includes(q) ||
        (log.targetId || "").toLowerCase().includes(q) ||
        JSON.stringify(log.details).toLowerCase().includes(q)
    );
  }, [logs, query]);

  return (
    <SectionCard
      title="Admin Activity Logs"
      description="Audit trail of administrative actions recorded in Neon PostgreSQL (order updates, stock changes, reconciliations, and configuration changes)."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            aria-label="Filter activity logs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter actor, action, target..."
            className="search-input-clean min-h-[44px] w-56 rounded-full border border-steel bg-gallery-white px-4 text-[13px] text-ink placeholder:text-slate"
          />
          <button
            type="button"
            onClick={() => void loadLogs()}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
          >
            Refresh
          </button>
        </div>
      }
    >
      {error && (
        <p role="alert" className="text-[13px] font-medium text-launch-orange">
          {error}
        </p>
      )}

      {loading ? (
        <div role="status" aria-busy="true" className="space-y-2">
          <span className="sr-only">Loading activity logs...</span>
          <div className="h-10 rounded-[10px] bg-studio-mist animate-pulse" />
          <div className="h-10 rounded-[10px] bg-studio-mist animate-pulse" />
          <div className="h-10 rounded-[10px] bg-studio-mist animate-pulse" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-6 text-center text-[13px] text-slate">
          No matching administrative actions found.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
          <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Target</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline-silver bg-gallery-white">
              {filtered.map((log) => {
                const hasDetails = Object.keys(log.details).length > 0;
                const isExpanded = expandedId === log.id;
                const detailStr = hasDetails ? JSON.stringify(log.details) : "-";
                return (
                  <tr key={log.id} className="align-top hover:bg-paper-frost">
                    <td className="whitespace-nowrap px-4 py-3 text-[12px] tabular-nums text-slate">
                      {new Date(log.createdAt).toLocaleString("en-MY")}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                      {log.actor}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[12px] text-ink">
                      {log.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate">
                      {`${log.targetType}${log.targetId ? `: ${log.targetId}` : ""}`}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-slate">
                      {hasDetails ? (
                        <div>
                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedId((prev) => (prev === log.id ? null : log.id))
                            }
                            className="inline-flex min-h-[36px] items-center text-left text-apple-blue hover:underline"
                          >
                            {isExpanded ? "Hide JSON" : `${detailStr.slice(0, 64)}${detailStr.length > 64 ? "..." : ""}`}
                          </button>
                          {isExpanded && (
                            <pre className="mt-1.5 max-w-[380px] overflow-x-auto whitespace-pre-wrap rounded-[10px] border border-hairline-silver bg-studio-mist p-2.5 text-[11px] text-ink">
                              {JSON.stringify(log.details, null, 2)}
                            </pre>
                          )}
                        </div>
                      ) : (
                        "-"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}
