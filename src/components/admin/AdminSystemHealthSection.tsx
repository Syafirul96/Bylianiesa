"use client";

import { useCallback, useEffect, useState } from "react";
import { SectionCard } from "./AdminFieldPrimitives";

interface HealthPayload {
  ok?: boolean;
  checkedAt?: string;
  services?: {
    neon: { configured: boolean; connected: boolean; host?: string; error?: string };
    upstash: { configured: boolean; connected: boolean; host?: string; error?: string };
    bayarcash: {
      configured: boolean;
      sandbox: boolean;
      enabledChannelsEnvSet: boolean;
    };
    customerAuth: { configured: boolean };
    transactionalEmail: { configured: boolean };
    siteUrl: { configured: boolean; value: string | null };
    maintenanceMode: boolean;
  };
  tableCounts?: Record<string, number>;
  error?: string;
}

export function AdminSystemHealthSection() {
  const [data, setData] = useState<HealthPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/health", { cache: "no-store" });
      const json = (await res.json()) as HealthPayload;
      if (!res.ok || !json.ok) {
        setError(json.error || "Unable to fetch system health.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while checking system health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const services = data?.services;

  return (
    <div className="space-y-6">
      <SectionCard
        title="Infrastructure & API Health"
        description="Real-time status of Neon PostgreSQL, Upstash Redis, Bayarcash gateway, customer sessions, and storefront configuration."
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadHealth()}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
          >
            {loading ? "Checking..." : "Re-check Health"}
          </button>
        }
      >
        {error && (
          <p role="alert" className="text-[13px] font-medium text-launch-orange">
            {error}
          </p>
        )}

        {services && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 text-[13px]">
            {[
              {
                name: "Neon PostgreSQL",
                ok: services.neon.connected,
                detail: services.neon.connected
                  ? `Connected (${services.neon.host || "neon"})`
                  : services.neon.error || "Not connected",
              },
              {
                name: "Upstash Redis",
                ok: services.upstash.connected,
                detail: services.upstash.connected
                  ? `Connected (${services.upstash.host || "upstash"})`
                  : services.upstash.error || "Fallback mode",
              },
              {
                name: "Bayarcash v3 Gateway",
                ok: services.bayarcash.configured,
                detail: services.bayarcash.configured
                  ? services.bayarcash.sandbox
                    ? "Configured (Sandbox)"
                    : "Configured (Production)"
                  : "Awaiting merchant env credentials",
              },
              {
                name: "Customer Accounts",
                ok: services.customerAuth.configured,
                detail: services.customerAuth.configured
                  ? "Enabled (Neon + scrypt + HttpOnly sessions)"
                  : "Requires DATABASE_URL & session secret",
              },
              {
                name: "Transactional Email (Resend)",
                ok: services.transactionalEmail.configured,
                detail: services.transactionalEmail.configured
                  ? "Configured"
                  : "Optional add-on not configured",
              },
              {
                name: "Canonical Site URL",
                ok: services.siteUrl.configured,
                detail: services.siteUrl.value || "Set NEXT_PUBLIC_SITE_URL",
              },
            ].map((item) => (
              <div
                key={item.name}
                className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-ink">{item.name}</p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.ok
                        ? "bg-ink text-gallery-white"
                        : "border border-launch-orange bg-gallery-white text-launch-orange"
                    }`}
                  >
                    {item.ok ? "Healthy" : "Pending"}
                  </span>
                </div>
                <p className="mt-2 break-words text-[12px] text-slate">{item.detail}</p>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {data?.tableCounts && Object.keys(data.tableCounts).length > 0 && (
        <SectionCard
          title="Neon PostgreSQL Table Counts"
          description={`Checked at ${data.checkedAt ? new Date(data.checkedAt).toLocaleString("en-MY") : ""}`}
        >
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 text-[13px]">
            {Object.entries(data.tableCounts).map(([table, count]) => (
              <div
                key={table}
                className="rounded-[16px] border border-hairline-silver bg-studio-mist p-3.5"
              >
                <dt className="font-mono text-[11px] text-slate">{table}</dt>
                <dd className="mt-1 text-[20px] font-semibold tabular-nums text-ink">
                  {count}
                </dd>
              </div>
            ))}
          </dl>
        </SectionCard>
      )}
    </div>
  );
}
