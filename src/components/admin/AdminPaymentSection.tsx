"use client";

import type { BayarcashChannelsDiscoveryResult } from "@/lib/bayarcashChannelsServer";
import { SectionCard } from "./AdminFieldPrimitives";

export function AdminPaymentSection({
  bayarcashStatus,
}: {
  bayarcashStatus?: BayarcashChannelsDiscoveryResult;
}) {
  const configured = Boolean(bayarcashStatus?.configured);
  const sandbox = Boolean(bayarcashStatus?.sandbox);
  const channels = bayarcashStatus?.channels ?? [];

  return (
    <div className="space-y-6">
      <SectionCard
        title="Bayarcash Payment Gateway"
        description="Bayarcash API v3 is the sole online payment gateway for Bylianiesa. Manual bank transfers and legacy QR checkout options have been retired from new customer orders."
      >
        <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-5 space-y-4 text-[14px]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[12px] font-medium text-slate">Gateway Status</p>
              <p className="mt-0.5 text-[16px] font-semibold text-ink">
                {configured
                  ? sandbox
                    ? "Connected (Bayarcash Sandbox)"
                    : "Connected (Bayarcash Live Production)"
                  : "Awaiting Server Credentials"}
              </p>
            </div>
            <span
              className={`rounded-full border px-3 py-1 text-[12px] font-semibold ${
                configured
                  ? "border-ink bg-ink text-gallery-white"
                  : "border-launch-orange bg-gallery-white text-launch-orange"
              }`}
            >
              {configured ? (sandbox ? "Sandbox" : "Live") : "Unconfigured"}
            </span>
          </div>

          <div className="border-t border-hairline-silver pt-4">
            <p className="text-[13px] font-semibold text-ink">
              Merchant-Approved Channels
            </p>
            {configured && channels.length > 0 ? (
              <ul className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-3">
                {channels.map((ch) => (
                  <li
                    key={ch.id}
                    className="rounded-[16px] border border-hairline-silver bg-gallery-white p-4"
                  >
                    <p className="text-[14px] font-semibold text-ink">
                      {ch.nameEn}
                    </p>
                    <p className="mt-1 text-[12px] text-slate">
                      {`Channel ID ${ch.id} · ${ch.code}`}
                    </p>
                    <p className="mt-2 text-[12px] leading-relaxed text-slate">
                      {ch.descriptionEn}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-[13px] leading-relaxed text-slate">
                No payment channels are displayed to customers until server-side Bayarcash credentials are configured. Only merchant-enabled channels among FPX Personal Banking (1), DuitNow Online Banking / Wallets (5), and DuitNow QR (6) will appear at checkout.
              </p>
            )}
          </div>
        </div>
      </SectionCard>

      <SectionCard
        title="Server-Side Configuration & Webhook Security"
        description="API tokens and secret keys are strictly read from server environment variables and are never exposed to browsers."
      >
        <div className="space-y-4 text-[13px]">
          <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-hairline-silver bg-studio-mist text-[12px] font-semibold text-slate">
                  <th className="px-4 py-3">Environment Variable</th>
                  <th className="px-4 py-3">Requirement</th>
                  <th className="px-4 py-3">Purpose</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline-silver bg-gallery-white text-ink">
                <tr>
                  <td className="px-4 py-3 font-mono text-[12px]">BAYARCASH_API_TOKEN</td>
                  <td className="px-4 py-3 font-medium">Required</td>
                  <td className="px-4 py-3 text-slate">Bearer authentication for Bayarcash v3 payment intents, portals, and transaction lookups.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-[12px]">BAYARCASH_API_SECRET_KEY</td>
                  <td className="px-4 py-3 font-medium">Required</td>
                  <td className="px-4 py-3 text-slate">HMAC-SHA256 signing for outbound requests and cryptographic verification of inbound callbacks.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-[12px]">BAYARCASH_PORTAL_KEY</td>
                  <td className="px-4 py-3 font-medium">Required</td>
                  <td className="px-4 py-3 text-slate">Identifies the active Bylianiesa merchant portal in Bayarcash.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-[12px]">BAYARCASH_SANDBOX</td>
                  <td className="px-4 py-3 text-slate">Optional</td>
                  <td className="px-4 py-3 text-slate">Set to &quot;true&quot; for Bayarcash Sandbox testing, or &quot;false&quot; for live Production.</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 font-mono text-[12px]">BAYARCASH_ENABLED_CHANNELS</td>
                  <td className="px-4 py-3 text-slate">Optional</td>
                  <td className="px-4 py-3 text-slate">Optional comma-separated allowlist subset of approved channels (1, 5, 6).</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="rounded-[16px] border border-hairline-silver bg-studio-mist p-4 space-y-1.5">
            <p className="font-semibold text-ink">Registered Bayarcash Endpoints</p>
            <p className="text-slate">
              Server-to-server callback URL:{" "}
              <code className="font-mono text-ink">/api/payments/bayarcash/callback</code>
            </p>
            <p className="text-slate">
              Customer return URL:{" "}
              <code className="font-mono text-ink">/checkout/return</code> (never marks orders PAID without server-side verification)
            </p>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
