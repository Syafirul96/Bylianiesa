"use client";

import { useEffect, useState } from "react";
import type { AdminActivityLogRecord } from "@/lib/orderStorage";
import { SectionCard } from "./AdminFieldPrimitives";

export function AdminActivitySection() {
  const [logs, setLogs] = useState<AdminActivityLogRecord[]>([]);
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

  return (
    <SectionCard
      title="Admin Activity Logs"
      description="Audit trail of administrative actions recorded in Neon PostgreSQL (order updates, Bayarcash reconciliations, and configuration changes)."
      actions={
        <button
          type="button"
          onClick={() => void loadLogs()}
          className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
        >
          Refresh
        </button>
      }
    >
      {error && (
        <p role="alert" className="text-[13px] font-medium text-launch-orange">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-[13px] text-slate">Loading activity logs...</p>
      ) : logs.length === 0 ? (
        <div className="rounded-[18px] border border-hairline-silver bg-studio-mist p-6 text-center text-[13px] text-slate">
          No administrative actions logged yet.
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
              {logs.map((log) => {
                const detailStr =
                  Object.keys(log.details).length > 0
                    ? JSON.stringify(log.details)
                    : "-";
                return (
                  <tr key={log.id} className="hover:bg-paper-frost">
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
                    <td
                      title={detailStr}
                      className="max-w-[320px] truncate px-4 py-3 font-mono text-[11px] text-slate"
                    >
                      {detailStr}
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
