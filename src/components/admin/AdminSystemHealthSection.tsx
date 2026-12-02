"use client";

import { useCallback, useEffect, useState } from "react";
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
  checkedAt?: string;
  services?: {
    neon: { configured: boolean; connected: boolean; host?: string; error?: string };
    upstash: { configured: boolean; connected: boolean; host?: string; error?: string };
    bayarcash: {
      configured: boolean;
      sandbox: boolean;
      enabledChannelsEnvSet: boolean;
    };
    easyparcel?: {
      authMode?: "oauth" | "oauth_disconnected" | "legacy_api_key" | "unconfigured";
      configured: boolean;
      connected?: boolean;
      env: "demo" | "live";
      senderReadyForBooking: boolean;
    };
    customerAuth: { configured: boolean };
    adminAuth?: {
      configured: boolean;
      passwordHashConfigured: boolean;
      plaintextFallbackActive: boolean;
      sessionSecretStrong: boolean;
    };
    transactionalEmail: {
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

        {loading && !services && (
          <div aria-busy="true" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="rounded-[18px] border border-hairline-silver bg-studio-mist p-4"
              >
                <div className="h-4 w-1/2 rounded bg-control-gray" />
                <div className="mt-2 h-3 w-3/4 rounded bg-control-gray" />
              </div>
            ))}
          </div>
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
                name: "EasyParcel Malaysia API",
                ok: Boolean(
                  (services.easyparcel?.connected ?? services.easyparcel?.configured) &&
                    services.easyparcel?.senderReadyForBooking
                ),
                detail: (() => {
                  const ep = services.easyparcel;
                  if (!ep) return "Awaiting EASYPARCEL_CLIENT_ID & EASYPARCEL_CLIENT_SECRET in server env";
                  if (ep.authMode === "oauth") {
                    const envLabel = ep.env === "live" ? "Live" : "Sandbox";
                    return ep.senderReadyForBooking
                      ? `OAuth 2.0 connected (${envLabel} · Sender ready)`
                      : `OAuth 2.0 connected (${envLabel} · Complete sender pickup address)`;
                  }
                  if (ep.authMode === "oauth_disconnected") {
                    return "OAuth 2.0 configured · Connect EasyParcel account in EasyParcel tab";
                  }
                  if (ep.authMode === "legacy_api_key" || ep.configured) {
                    const envLabel = ep.env === "live" ? "Live" : "Demo";
                    return ep.senderReadyForBooking
                      ? `Legacy API key (${envLabel} · Sender ready)`
                      : `Legacy API key (${envLabel} · Complete sender pickup address)`;
                  }
                  return "Awaiting EASYPARCEL_CLIENT_ID & EASYPARCEL_CLIENT_SECRET in server env";
                })(),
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
                ok: Boolean(services.transactionalEmail.customerDeliveryReady),
                detail: services.transactionalEmail.customerDeliveryReady
                  ? `Live (${services.transactionalEmail.fromSender || "verified domain"} · ${services.transactionalEmail.adminRecipientCount ?? 0} admin alert recipient)`
                  : services.transactionalEmail.sandboxMode
                    ? `Sandbox (owner alerts only; verify custom domain for customers · ${services.transactionalEmail.adminRecipientCount ?? 0} admin alert recipient)`
                    : "Awaiting RESEND_API_KEY in server env",
              },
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
                    ? "Active (using plaintext ADMIN_PASSWORD; switch to ADMIN_PASSWORD_HASH)"
                    : "Verify ADMIN_PASSWORD_HASH & ADMIN_SESSION_SECRET",
              },
              {
                name: "Canonical Site URL",
                ok: services.siteUrl.configured,
                detail: services.siteUrl.value || "Set NEXT_PUBLIC_SITE_URL",
              },
              {
                name: "Storefront Status",
                ok: !services.maintenanceMode,
                detail: services.maintenanceMode
                  ? "Maintenance mode active (MAINTENANCE_MODE=true)"
                  : "Live storefront accepting customer traffic",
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
