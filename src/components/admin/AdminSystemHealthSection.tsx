"use client";

import { useCallback, useEffect, useState } from "react";
import type {
  InfrastructureCheckResult,
  InfrastructureStatus,
} from "@/lib/infrastructureHealth";
import { SectionCard } from "./AdminFieldPrimitives";

interface EmailDeliveryDiag {
  id: number;
  eventType: string;
  recipientRole: "customer" | "admin";
  recipientMasked: string;
  referenceId: string | null;
  status: "pending" | "sent" | "skipped_unconfigured" | "failed";
  attempts: number;
  errorSummary: string;
  createdAt: string;
}

interface HealthPayload {
  ok?: boolean;
  overallStatus?: InfrastructureStatus;
  checkedAt?: string;
  infrastructures?: InfrastructureCheckResult[];
  services?: {
    customerAuth: { configured: boolean };
    adminAuth?: {
      configured: boolean;
      passwordHashConfigured: boolean;
      plaintextFallbackActive: boolean;
      sessionSecretStrong: boolean;
    };
    transactionalEmail?: {
      configured: boolean;
      customerDeliveryReady?: boolean;
      sandboxMode?: boolean;
      fromConfigured?: boolean;
      customDomainConfigured?: boolean;
      fromSender?: string;
      adminNotificationConfigured?: boolean;
      adminRecipientCount?: number;
      stats?: { sent: number; failed: number; skipped: number };
      recentDeliveries?: EmailDeliveryDiag[];
    };
    siteUrl: { configured: boolean; value: string | null };
    maintenanceMode: boolean;
    maintenanceSource?: string;
  };
  tableCounts?: Record<string, number>;
  error?: string;
}

const STATUS_META: Record<
  InfrastructureStatus,
  { label: string; badgeClass: string }
> = {
  operational: {
    label: "HEALTHY",
    badgeClass: "bg-ink text-gallery-white",
  },
  degraded: {
    label: "DEGRADED",
    badgeClass: "border border-launch-orange bg-paper-frost text-launch-orange",
  },
  configuration_required: {
    label: "CONFIGURATION REQUIRED",
    badgeClass: "border border-launch-orange bg-gallery-white text-launch-orange",
  },
  unavailable: {
    label: "UNAVAILABLE",
    badgeClass: "bg-launch-orange text-gallery-white",
  },
  not_configured: {
    label: "NOT CONFIGURED",
    badgeClass: "border border-steel bg-gallery-white text-slate",
  },
};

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
        setError(json.error || "Unable to fetch infrastructure health.");
        return;
      }
      setData(json);
    } catch {
      setError("Network error while checking infrastructure health.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealth();
  }, [loadHealth]);

  const infrastructures = data?.infrastructures ?? [];
  const overallStatus = data?.overallStatus ?? "degraded";
  const overallMeta = STATUS_META[overallStatus];
  const services = data?.services;

  return (
    <div className="space-y-6">
      <SectionCard
        title="Autonomous Infrastructure Health Center"
        description="Independent, read-only, zero-transaction probes for Vercel, Neon PostgreSQL, Upstash Redis, Bayarcash, EasyParcel, Resend, Customer Auth, and Admin Auth. No secrets or live transactions are executed."
        actions={
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadHealth()}
            className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist disabled:bg-control-gray disabled:text-disabled-ink"
          >
            {loading ? "Probing..." : "Re-check All Services"}
          </button>
        }
      >
        {error && (
          <p role="alert" className="text-[13px] font-medium text-launch-orange">
            {error}
          </p>
        )}

        {data?.overallStatus && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-hairline-silver bg-studio-mist px-5 py-4">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.04em] text-slate">
                Overall Platform Status
              </p>
              <p className="mt-0.5 text-[15px] font-semibold text-ink">
                {overallStatus === "operational"
                  ? "All monitored critical and configured infrastructures are operational."
                  : overallStatus === "unavailable"
                    ? "A critical dependency is currently unavailable. Review recovery guidance below."
                    : "One or more infrastructures are degraded or awaiting configuration."}
              </p>
            </div>
            <div className="flex items-center gap-3">
              {data.checkedAt && (
                <span className="text-[12px] tabular-nums text-slate">
                  {`Checked ${new Date(data.checkedAt).toLocaleTimeString("en-MY")}`}
                </span>
              )}
              <span
                className={`rounded-full px-3.5 py-1 text-[12px] font-semibold ${overallMeta.badgeClass}`}
              >
                {overallMeta.label}
              </span>
            </div>
          </div>
        )}

        {loading && infrastructures.length === 0 ? (
          <div
            role="status"
            aria-busy="true"
            className="grid grid-cols-1 gap-4 lg:grid-cols-2"
          >
            <span className="sr-only">Checking all 8 services...</span>
            {[0, 1, 2, 3, 4, 5, 6, 7].map((idx) => (
              <div
                key={idx}
                className="h-36 rounded-[20px] border border-hairline-silver bg-studio-mist p-5 animate-pulse"
              />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {infrastructures.map((item) => {
              const meta = STATUS_META[item.status] ?? STATUS_META.not_configured;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-[20px] border border-hairline-silver bg-studio-mist p-5 text-[13px]"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-[15px] font-semibold text-ink">
                          {item.name}
                        </h3>
                        <p className="mt-0.5 text-[12px] text-slate">{item.role}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-3 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
                      >
                        {item.healthLabel || meta.label}
                      </span>
                    </div>

                    <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 border-t border-hairline-silver pt-3 text-[12px]">
                      <div>
                        <dt className="text-slate">Last Checked</dt>
                        <dd className="font-mono text-ink">
                          {new Date(item.checkedAt).toLocaleTimeString("en-MY")}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-slate">Latency</dt>
                        <dd className="font-mono tabular-nums text-ink">
                          {item.latencyMs !== null ? `${item.latencyMs} ms` : "-"}
                        </dd>
                      </div>
                      {Object.entries(item.diagnostics)
                        .filter(([, v]) => v !== null && v !== "")
                        .slice(0, 4)
                        .map(([k, v]) => (
                          <div key={k} className="min-w-0">
                            <dt className="truncate text-slate">{k}</dt>
                            <dd className="truncate font-mono text-ink">
                              {String(v)}
                            </dd>
                          </div>
                        ))}
                    </dl>

                    {item.error && (
                      <p
                        role="alert"
                        className="mt-3 rounded-[12px] border border-launch-orange/50 bg-gallery-white px-3 py-2 text-[12px] font-medium text-launch-orange"
                      >
                        {item.error}
                      </p>
                    )}

                    {item.recoveryGuidance && (
                      <p className="mt-2 text-[12px] leading-relaxed text-slate">
                        <strong className="font-semibold text-ink">Recovery: </strong>
                        {item.recoveryGuidance}
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {services && (
        <SectionCard
          title="Security & Application Posture"
          description="Authentication hardening, customer account sessions, canonical URL, and maintenance status."
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 text-[13px]">
            {[
              {
                name: "Admin Auth & RBAC",
                ok: Boolean(
                  services.adminAuth?.configured &&
                    services.adminAuth?.sessionSecretStrong &&
                    services.adminAuth?.passwordHashConfigured
                ),
                detail: services.adminAuth?.passwordHashConfigured
                  ? "Hardened (scrypt hash + >= 32-char secret)"
                  : services.adminAuth?.plaintextFallbackActive
                    ? "Active (switch ADMIN_PASSWORD to ADMIN_PASSWORD_HASH)"
                    : "Verify ADMIN_PASSWORD_HASH & ADMIN_SESSION_SECRET",
              },
              {
                name: "Customer Accounts",
                ok: services.customerAuth.configured,
                detail: services.customerAuth.configured
                  ? "Neon + scrypt + HttpOnly sessions"
                  : "Requires DATABASE_URL & session secret",
              },
              {
                name: "Canonical Site URL",
                ok: services.siteUrl.configured,
                detail: services.siteUrl.value || "Set NEXT_PUBLIC_SITE_URL",
              },
              {
                name: "Storefront Traffic",
                ok: !services.maintenanceMode,
                detail: services.maintenanceMode
                  ? `Maintenance active (${services.maintenanceSource || "enabled"})`
                  : "Live storefront accepting traffic",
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
                    {item.ok ? "OK" : "Attention"}
                  </span>
                </div>
                <p className="mt-2 break-words text-[12px] text-slate">{item.detail}</p>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {services?.transactionalEmail && (
        <SectionCard
          title="Transactional Email Diagnostics (Resend)"
          description="Safe 30-day delivery summary and recent masked dispatch logs. API keys and raw customer addresses are never shown."
        >
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-[13px]">
            <div className="rounded-[16px] border border-hairline-silver bg-studio-mist p-3.5">
              <p className="text-[11px] font-medium text-slate">Sent (30d)</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums text-ink">
                {services.transactionalEmail.stats?.sent ?? 0}
              </p>
            </div>
            <div className="rounded-[16px] border border-hairline-silver bg-studio-mist p-3.5">
              <p className="text-[11px] font-medium text-slate">Failed (30d)</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums text-launch-orange">
                {services.transactionalEmail.stats?.failed ?? 0}
              </p>
            </div>
            <div className="rounded-[16px] border border-hairline-silver bg-studio-mist p-3.5">
              <p className="text-[11px] font-medium text-slate">Skipped (Unconfigured)</p>
              <p className="mt-1 text-[20px] font-semibold tabular-nums text-slate">
                {services.transactionalEmail.stats?.skipped ?? 0}
              </p>
            </div>
          </div>

          {services.transactionalEmail.recentDeliveries &&
          services.transactionalEmail.recentDeliveries.length > 0 ? (
            <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
              <table className="w-full min-w-[600px] border-collapse text-left text-[12px]">
                <thead className="bg-studio-mist text-slate">
                  <tr>
                    <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">Event</th>
                    <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">Recipient</th>
                    <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">Reference</th>
                    <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">Status</th>
                    <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">Tries</th>
                  </tr>
                </thead>
                <tbody>
                  {services.transactionalEmail.recentDeliveries.map((row) => (
                    <tr key={row.id} className="border-b border-hairline-silver last:border-b-0">
                      <td className="px-3.5 py-2.5 font-mono text-ink">{row.eventType}</td>
                      <td className="px-3.5 py-2.5 text-slate">{row.recipientMasked}</td>
                      <td className="px-3.5 py-2.5 font-mono text-slate">{row.referenceId || "-"}</td>
                      <td className="px-3.5 py-2.5 font-medium text-ink">
                        {row.status}
                        {row.errorSummary ? ` (${row.errorSummary})` : ""}
                      </td>
                      <td className="px-3.5 py-2.5 tabular-nums text-slate">{row.attempts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-[13px] text-slate">
              No email dispatch records yet. Configure RESEND_API_KEY, RESEND_FROM_EMAIL, and ADMIN_NOTIFICATION_EMAIL in Vercel Project Settings when ready.
            </p>
          )}
        </SectionCard>
      )}

      {data?.tableCounts && Object.keys(data.tableCounts).length > 0 && (
        <SectionCard
          title="Neon PostgreSQL Table Counts"
          description={`Checked at ${data.checkedAt ? new Date(data.checkedAt).toLocaleString("en-MY") : ""}`}
        >
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 text-[13px]">
            {Object.entries(data.tableCounts).map(([table, count]) => (
              <div
                key={table}
                className="rounded-[16px] border border-hairline-silver bg-studio-mist p-3.5"
              >
                <dt className="truncate font-mono text-[11px] text-slate">{table}</dt>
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
