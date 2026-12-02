"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  EasyParcelConnectionState,
  EasyParcelCourierRate,
  EasyParcelDropoffPoint,
  EasyParcelFulfilmentMode,
  EasyParcelSenderSettings,
  PreferredDropoffSelection,
} from "@/lib/easyparcel";
import type { EasyParcelShipmentRecord } from "@/lib/easyparcelBookingCore";
import type {
  AdminEasyParcelShipmentListItem,
  EasyParcelDiagnosticsSnapshot,
  ProductParcelSpecWarning,
} from "@/lib/easyparcelStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { MALAYSIA_STATES, type MalaysiaStateCode } from "@/lib/shippingEngine";
import { ConfirmDialog, SectionCard } from "./AdminFieldPrimitives";

interface EasyParcelOAuthUiSummary {
  configured: boolean;
  connected: boolean;
  environment: "sandbox" | "live";
  apiVersion: string;
  redirectUri: string;
  accountName: string;
  accountType: string;
  connectedBy: string;
  connectedAt: string | null;
  accessTokenExpiresAt: string | null;
  refreshTokenExpiresAt: string | null;
  lastRefreshedAt: string | null;
  lastError: string;
}

interface EasyParcelStatusSummary {
  authMode?: "oauth" | "oauth_disconnected" | "legacy_api_key" | "unconfigured";
  configured: boolean;
  env: "demo" | "live";
  apiHost: string;
  connected: boolean;
  connectionState: EasyParcelConnectionState;
  creditBalanceMyr: string | null;
  creditBalanceSen: number | null;
  freeCreditMyr?: string | null;
  freeCreditSen?: number | null;
  currency: string;
  connectionError: string | null;
  fulfilmentMode: EasyParcelFulfilmentMode;
  effectiveOriginPostcode: string;
  effectiveOriginCity: string;
  effectiveOriginState: string;
  senderReadyForQuoting: boolean;
  senderReadyForBooking: boolean;
  remoteCancelSupported: boolean;
  oauth?: EasyParcelOAuthUiSummary | null;
  diagnostics?: EasyParcelDiagnosticsSnapshot | null;
}

const CONNECTION_STATE_META: Record<
  EasyParcelConnectionState,
  { label: string; style: string }
> = {
  connected: {
    label: "Connected",
    style: "border-ink bg-paper-frost text-ink",
  },
  not_configured: {
    label: "Not configured",
    style: "border-hairline-silver bg-studio-mist text-slate",
  },
  auth_failed: {
    label: "Authentication failed",
    style: "border-launch-orange bg-gallery-white text-launch-orange",
  },
  api_unavailable: {
    label: "API unavailable",
    style: "border-launch-orange bg-gallery-white text-launch-orange",
  },
};

interface ShipmentCounts {
  total: number;
  pending: number;
  booked: number;
  inTransit: number;
  delivered: number;
  failed: number;
  cancelled: number;
}

const STATUS_BADGE_LABELS: Record<string, string> = {
  pending: "Pending Booking",
  booking_in_progress: "Booking...",
  submitted: "Submitted (Unpaid)",
  booked: "Booked & Paid",
  collected: "Collected",
  in_transit: "In Transit",
  delivered: "Delivered",
  returned: "Returned",
  cancelled: "Cancelled",
  failed: "Booking Failed",
};

function statusBadgeStyle(status: string): string {
  if (status === "delivered" || status === "booked" || status === "collected" || status === "in_transit") {
    return "border-ink bg-ink text-gallery-white";
  }
  if (status === "failed" || status === "cancelled" || status === "returned") {
    return "border-launch-orange bg-gallery-white text-launch-orange";
  }
  return "border-hairline-silver bg-studio-mist text-ink";
}

function defaultCollectDateInput(): string {
  const myt = new Date(Date.now() + 8 * 60 * 60 * 1000);
  if (myt.getUTCHours() >= 15) myt.setUTCDate(myt.getUTCDate() + 1);
  if (myt.getUTCDay() === 0) myt.setUTCDate(myt.getUTCDate() + 1);
  return myt.toISOString().slice(0, 10);
}

export function AdminEasyParcelSection() {
  const [subTab, setSubTab] = useState<"shipments" | "settings">("shipments");

  const [statusLoading, setStatusLoading] = useState(true);
  const [epStatus, setEpStatus] = useState<EasyParcelStatusSummary | null>(null);
  const [settings, setSettings] = useState<EasyParcelSenderSettings | null>(null);
  const [settingsDraft, setSettingsDraft] = useState<EasyParcelSenderSettings | null>(null);
  const [missingParcelSpecs, setMissingParcelSpecs] = useState<ProductParcelSpecWarning[]>([]);
  const [showMissingSpecs, setShowMissingSpecs] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const [dropoffProbePostcode, setDropoffProbePostcode] = useState("50000");
  const [dropoffProbeLoading, setDropoffProbeLoading] = useState(false);
  const [dropoffProbeRates, setDropoffProbeRates] = useState<EasyParcelCourierRate[] | null>(null);
  const [dropoffProbeError, setDropoffProbeError] = useState<string | null>(null);
  const [courierDropoffPointsMap, setCourierDropoffPointsMap] = useState<
    Record<string, EasyParcelDropoffPoint[]>
  >({});
  const [loadingDropoffCourierId, setLoadingDropoffCourierId] = useState<string | null>(null);

  const [oauthConnectEnv, setOauthConnectEnv] = useState<"sandbox" | "live">("sandbox");
  const [disconnectingOAuth, setDisconnectingOAuth] = useState(false);
  const [confirmDisconnectOpen, setConfirmDisconnectOpen] = useState(false);
  const [copiedRedirectUri, setCopiedRedirectUri] = useState(false);

  const [shipmentsLoading, setShipmentsLoading] = useState(true);
  const [items, setItems] = useState<AdminEasyParcelShipmentListItem[]>([]);
  const [counts, setCounts] = useState<ShipmentCounts>({
    total: 0,
    pending: 0,
    booked: 0,
    inTransit: 0,
    delivered: 0,
    failed: 0,
    cancelled: 0,
  });
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedOrderNumber, setSelectedOrderNumber] = useState<string | null>(null);

  const [ratesLoading, setRatesLoading] = useState(false);
  const [availableRates, setAvailableRates] = useState<EasyParcelCourierRate[]>([]);
  const [selectedRateId, setSelectedRateId] = useState<string>("");
  const [selectedDropoffPointId, setSelectedDropoffPointId] = useState<string>("");
  const [collectDate, setCollectDate] = useState<string>(() => defaultCollectDateInput());

  const [actionBusy, setActionBusy] = useState(false);
  const [confirmBookOpen, setConfirmBookOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [notice, setNotice] = useState<{ type: "ok" | "error"; message: string } | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 220);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthResult = params.get("oauth");
    if (!oauthResult) return;
    const reason = params.get("reason");
    if (oauthResult === "connected") {
      setNotice({
        type: "ok",
        message:
          "EasyParcel OAuth 2.0 account connected and encrypted tokens stored securely on the server.",
      });
    } else if (oauthResult === "error") {
      setNotice({
        type: "error",
        message: reason || "EasyParcel OAuth 2.0 authorization did not complete.",
      });
    }
    params.delete("oauth");
    params.delete("reason");
    const nextSearch = params.toString();
    const nextUrl = `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}`;
    window.history.replaceState({}, "", nextUrl);
  }, []);

  const loadStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const res = await fetch("/api/admin/easyparcel/status", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        status?: EasyParcelStatusSummary;
        settings?: EasyParcelSenderSettings;
        productsMissingParcelSpecs?: ProductParcelSpecWarning[];
        error?: string;
      };
      if (!res.ok || !data.ok || !data.status) {
        setNotice({
          type: "error",
          message: data.error || "Unable to load EasyParcel connection status.",
        });
        return;
      }
      setEpStatus(data.status);
      if (data.settings) {
        setSettings(data.settings);
        setSettingsDraft(data.settings);
      }
      if (Array.isArray(data.productsMissingParcelSpecs)) {
        setMissingParcelSpecs(data.productsMissingParcelSpecs);
      }
    } catch {
      setNotice({
        type: "error",
        message: "Network error while checking EasyParcel connection status.",
      });
    } finally {
      setStatusLoading(false);
    }
  }, []);

  const loadShipments = useCallback(
    async (signal?: AbortSignal) => {
      setShipmentsLoading(true);
      try {
        const qs = new URLSearchParams();
        if (statusFilter && statusFilter !== "all") qs.set("status", statusFilter);
        if (debouncedQuery) qs.set("q", debouncedQuery);
        const res = await fetch(`/api/admin/easyparcel/shipments?${qs.toString()}`, {
          cache: "no-store",
          signal,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          counts?: ShipmentCounts;
          items?: AdminEasyParcelShipmentListItem[];
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setNotice({
            type: "error",
            message: data.error || "Unable to load EasyParcel shipments.",
          });
          return;
        }
        const nextItems = Array.isArray(data.items) ? data.items : [];
        setItems(nextItems);
        if (data.counts) setCounts(data.counts);
        setSelectedOrderNumber((prev) => {
          if (prev && nextItems.some((item) => item.orderNumber === prev)) {
            return prev;
          }
          return nextItems[0]?.orderNumber ?? null;
        });
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        setNotice({
          type: "error",
          message: "Network error while loading shipments.",
        });
      } finally {
        setShipmentsLoading(false);
      }
    },
    [statusFilter, debouncedQuery]
  );

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    const controller = new AbortController();
    void loadShipments(controller.signal);
    return () => controller.abort();
  }, [loadShipments]);

  const selectedItem = useMemo(
    () => items.find((item) => item.orderNumber === selectedOrderNumber) ?? null,
    [items, selectedOrderNumber]
  );

  useEffect(() => {
    setAvailableRates([]);
    setSelectedRateId(
      selectedItem?.shipment?.serviceId || selectedItem?.selectedServiceId || ""
    );
    setSelectedDropoffPointId(selectedItem?.shipment?.dropoffPointId || "");
    setCollectDate(
      selectedItem?.shipment?.pickupDate || defaultCollectDateInput()
    );
  }, [
    selectedOrderNumber,
    selectedItem?.shipment?.serviceId,
    selectedItem?.shipment?.dropoffPointId,
    selectedItem?.selectedServiceId,
    selectedItem?.shipment?.pickupDate,
  ]);

  const selectedRateObj = useMemo(
    () => availableRates.find((r) => r.serviceId === selectedRateId) ?? null,
    [availableRates, selectedRateId]
  );

  useEffect(() => {
    if (!selectedRateObj || selectedRateObj.dropoffPoints.length === 0) {
      setSelectedDropoffPointId("");
      return;
    }
    const savedPref = settings?.preferredDropoffPoints?.[selectedRateObj.serviceId];
    if (
      savedPref &&
      selectedRateObj.dropoffPoints.some((pt) => pt.pointId === savedPref.pointId)
    ) {
      setSelectedDropoffPointId(savedPref.pointId);
    } else if (
      !selectedRateObj.dropoffPoints.some((pt) => pt.pointId === selectedDropoffPointId)
    ) {
      setSelectedDropoffPointId(selectedRateObj.dropoffPoints[0]?.pointId ?? "");
    }
  }, [selectedRateObj, settings?.preferredDropoffPoints, selectedDropoffPointId]);

  const selectedDropoffPointObj = useMemo(
    () =>
      selectedRateObj?.dropoffPoints.find(
        (pt) => pt.pointId === selectedDropoffPointId
      ) ?? null,
    [selectedRateObj, selectedDropoffPointId]
  );

  const handleFetchRates = async (orderNumber: string) => {
    setRatesLoading(true);
    setNotice(null);
    setAvailableRates([]);
    try {
      const res = await fetch("/api/admin/easyparcel/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber, collectDate }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        rates?: EasyParcelCourierRate[];
        error?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.rates)) {
        setNotice({
          type: "error",
          message: data.error || "Unable to fetch EasyParcel courier rates.",
        });
        return;
      }
      setAvailableRates(data.rates);
      const preferred =
        data.rates.find((r) => r.serviceId === selectedRateId)?.serviceId ??
        data.rates[0]?.serviceId ??
        "";
      setSelectedRateId(preferred);
    } catch {
      setNotice({
        type: "error",
        message: "Network error while querying EasyParcel rates.",
      });
    } finally {
      setRatesLoading(false);
    }
  };

  const handleProbeDropoffServices = async () => {
    const cleaned = dropoffProbePostcode.replace(/[^0-9]/g, "").slice(0, 5);
    if (!/^\d{5}$/.test(cleaned)) {
      setDropoffProbeError("Enter a valid 5-digit Malaysian destination postcode.");
      return;
    }
    setDropoffProbeLoading(true);
    setDropoffProbeError(null);
    setDropoffProbeRates(null);
    try {
      const res = await fetch("/api/admin/easyparcel/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ probePostcode: cleaned }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        rates?: EasyParcelCourierRate[];
        error?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.rates)) {
        setDropoffProbeError(
          data.error || "Unable to retrieve official EasyParcel drop-off services."
        );
        return;
      }
      setDropoffProbeRates(data.rates);
    } catch {
      setDropoffProbeError("Network error while checking EasyParcel drop-off services.");
    } finally {
      setDropoffProbeLoading(false);
    }
  };

  const handleSetPreferredDropoff = (
    serviceId: string,
    point: EasyParcelDropoffPoint | null
  ) => {
    if (!settingsDraft) return;
    const nextMap: Record<string, PreferredDropoffSelection> = {
      ...settingsDraft.preferredDropoffPoints,
    };
    if (!point) {
      delete nextMap[serviceId];
    } else {
      nextMap[serviceId] = {
        pointId: point.pointId,
        pointName: point.pointName,
        pointAddress: [point.pointAddr1, point.pointAddr2].filter(Boolean).join(", "),
        pointPostcode: point.pointPostcode,
        pointCity: point.pointCity,
        pointState: point.pointState,
      };
    }
    setSettingsDraft({
      ...settingsDraft,
      preferredDropoffPoints: nextMap,
    });
  };

  const handleBookOrRetry = async () => {
    if (!selectedItem) return;
    setConfirmBookOpen(false);
    setActionBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/easyparcel/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: selectedItem.orderNumber,
          collectDate,
          ...(selectedRateObj
            ? {
                serviceId: selectedRateObj.serviceId,
                courierId: selectedRateObj.courierId,
                courierName: selectedRateObj.courierName,
                serviceName: selectedRateObj.serviceName,
                serviceDetail: selectedRateObj.serviceDetail,
                deliveryEta: selectedRateObj.deliveryEta,
                priceSen: selectedRateObj.priceSen,
                ...(selectedDropoffPointObj
                  ? {
                      dropoffPointId: selectedDropoffPointObj.pointId,
                      dropoffPointName: selectedDropoffPointObj.pointName,
                    }
                  : {}),
              }
            : selectedRateId
              ? { serviceId: selectedRateId }
              : {}),
        }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        reused?: boolean;
        shipment?: EasyParcelShipmentRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.shipment) {
        setNotice({
          type: "error",
          message: data.error || "EasyParcel shipment booking failed.",
        });
        await loadShipments();
        return;
      }
      setNotice({
        type: "ok",
        message: data.reused
          ? `Shipment already booked (AWB: ${data.shipment.awbNumber || data.shipment.easyparcelOrderNo}). No duplicate booking created.`
          : `Shipment booked and paid with EasyParcel credit. AWB: ${data.shipment.awbNumber || "Pending AWB generation"}.`,
      });
      await Promise.all([loadShipments(), loadStatus()]);
    } catch {
      setNotice({
        type: "error",
        message: "Network error while booking EasyParcel shipment.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSyncStatus = async (orderNumber: string) => {
    setActionBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/easyparcel/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        shipment?: EasyParcelShipmentRecord;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.shipment) {
        setNotice({
          type: "error",
          message: data.error || "Unable to sync EasyParcel status.",
        });
        return;
      }
      setNotice({
        type: "ok",
        message: `Synced ${orderNumber}: status is now "${STATUS_BADGE_LABELS[data.shipment.shipmentStatus] || data.shipment.shipmentStatus}".`,
      });
      await loadShipments();
    } catch {
      setNotice({
        type: "error",
        message: "Network error while syncing EasyParcel status.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelShipment = async () => {
    if (!selectedItem) return;
    setConfirmCancelOpen(false);
    setActionBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/easyparcel/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderNumber: selectedItem.orderNumber }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice({
          type: "error",
          message: data.error || "Unable to cancel shipment.",
        });
        await loadShipments();
        return;
      }
      setNotice({
        type: "ok",
        message: data.message || "Shipment cancellation updated.",
      });
      await loadShipments();
    } catch {
      setNotice({
        type: "error",
        message: "Network error while processing cancellation.",
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!settingsDraft) return;
    setSavingSettings(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/easyparcel/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settingsDraft),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        settings?: EasyParcelSenderSettings;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.settings) {
        setNotice({
          type: "error",
          message: data.error || "Failed to save EasyParcel sender settings.",
        });
        return;
      }
      setSettings(data.settings);
      setSettingsDraft(data.settings);
      setNotice({
        type: "ok",
        message: "EasyParcel fulfilment, origin, pickup, and parcel settings saved to Neon PostgreSQL.",
      });
      await loadStatus();
    } catch {
      setNotice({
        type: "error",
        message: "Network error while saving EasyParcel settings.",
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const settingsDirty = useMemo(
    () => JSON.stringify(settingsDraft) !== JSON.stringify(settings),
    [settingsDraft, settings]
  );

  const selectedShipment = selectedItem?.shipment ?? null;
  const selectedStatus = selectedShipment?.shipmentStatus ?? "pending";
  const canBookOrRetry =
    selectedItem !== null &&
    selectedItem.paymentStatus === "paid" &&
    selectedStatus !== "booked" &&
    selectedStatus !== "collected" &&
    selectedStatus !== "in_transit" &&
    selectedStatus !== "delivered";

  const handleDisconnectOAuth = async () => {
    setConfirmDisconnectOpen(false);
    setDisconnectingOAuth(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/easyparcel/oauth/disconnect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setNotice({
          type: "error",
          message: data.error || "Unable to disconnect EasyParcel OAuth account.",
        });
        return;
      }
      setNotice({
        type: "ok",
        message:
          data.message ||
          "EasyParcel OAuth account disconnected. Reconnect anytime with Sandbox or Live.",
      });
      await loadStatus();
    } catch {
      setNotice({
        type: "error",
        message: "Network error while disconnecting EasyParcel OAuth account.",
      });
    } finally {
      setDisconnectingOAuth(false);
    }
  };

  const handleLoadCourierDropoffPoints = async (courierId: string) => {
    if (!courierId) return;
    setLoadingDropoffCourierId(courierId);
    setDropoffProbeError(null);
    try {
      const res = await fetch("/api/admin/easyparcel/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dropoffCourierId: courierId }),
        cache: "no-store",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        points?: EasyParcelDropoffPoint[];
        error?: string;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.points)) {
        setDropoffProbeError(
          data.error || "Unable to fetch official drop-off points for this courier."
        );
        return;
      }
      setCourierDropoffPointsMap((prev) => ({
        ...prev,
        [courierId]: data.points!,
      }));
    } catch {
      setDropoffProbeError("Network error while fetching EasyParcel drop-off points.");
    } finally {
      setLoadingDropoffCourierId(null);
    }
  };

  const handleCopyRedirectUri = async (uri: string) => {
    try {
      await navigator.clipboard.writeText(uri);
      setCopiedRedirectUri(true);
      window.setTimeout(() => setCopiedRedirectUri(false), 2000);
    } catch {
      // Clipboard API unavailable in non-secure context
    }
  };

  const connectionMeta = epStatus
    ? epStatus.authMode === "oauth_disconnected"
      ? {
          label: "Not connected",
          style: "border-launch-orange bg-gallery-white text-launch-orange",
        }
      : CONNECTION_STATE_META[epStatus.connectionState] ??
        CONNECTION_STATE_META.api_unavailable
    : null;

  const isOAuthMode =
    epStatus?.authMode === "oauth" || epStatus?.authMode === "oauth_disconnected";

  return (
    <div className="space-y-6">
      {/* Top API Connection, OAuth 2.0 & Credit Balance Panel */}
      <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-5 sm:p-6 space-y-4">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[12px] font-semibold text-launch-orange">
                {isOAuthMode
                  ? `EasyParcel Open API ${epStatus?.oauth?.apiVersion || "2026-09"} (OAuth 2.0)`
                  : "EasyParcel Malaysia Individual API v1.4.0.0"}
              </p>
              {epStatus && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase ${
                    epStatus.env === "live"
                      ? "border-ink bg-ink text-gallery-white"
                      : "border-launch-orange bg-gallery-white text-launch-orange"
                  }`}
                >
                  {isOAuthMode
                    ? epStatus.oauth?.connected
                      ? epStatus.oauth.environment === "live"
                        ? "Live"
                        : "Sandbox"
                      : "Awaiting OAuth"
                    : epStatus.env === "live"
                      ? "Live"
                      : "Demo"}
                </span>
              )}
              {connectionMeta && (
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${connectionMeta.style}`}
                >
                  {connectionMeta.label}
                </span>
              )}
              {epStatus && (
                <span className="rounded-full border border-hairline-silver bg-studio-mist px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                  {`Mode: ${epStatus.fulfilmentMode === "pickup" ? "Pickup" : "Drop-off"}`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
              <p className="text-[20px] font-semibold text-ink tabular-nums">
                {statusLoading && !epStatus
                  ? "Checking EasyParcel connection..."
                  : epStatus?.connected && epStatus.creditBalanceSen !== null
                    ? `Wallet Balance: ${formatSenToMyr(epStatus.creditBalanceSen)}`
                    : "Wallet Balance: Unavailable"}
              </p>
              {epStatus?.connected &&
                typeof epStatus.freeCreditSen === "number" &&
                epStatus.freeCreditSen > 0 && (
                  <p className="text-[13px] font-medium text-slate tabular-nums">
                    {`Free Credit: ${formatSenToMyr(epStatus.freeCreditSen)}`}
                  </p>
                )}
              {epStatus && (
                <p className="font-mono text-[12px] text-slate">
                  {`Host: ${epStatus.apiHost} · Origin: ${epStatus.effectiveOriginPostcode || "Unset"} ${epStatus.effectiveOriginCity || ""} (${epStatus.effectiveOriginState || "-"}) · Currency: ${epStatus.currency}`}
                </p>
              )}
            </div>

            <p className="text-[13px] text-slate">
              {epStatus?.connected
                ? epStatus.senderReadyForBooking
                  ? `API connected in ${epStatus.fulfilmentMode === "pickup" ? "Pickup" : "Drop-off"} mode. Live checkout quoting, post-payment shipment booking, and tracking are ready.`
                  : "API connected. Complete sender contact and address in Fulfilment & Parcel Settings before booking shipments."
                : epStatus?.connectionError ||
                  "Configure EASYPARCEL_CLIENT_ID and EASYPARCEL_CLIENT_SECRET in server environment variables, then click Connect EasyParcel below."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={statusLoading}
              onClick={() => {
                void loadStatus();
                void loadShipments();
              }}
              className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist disabled:opacity-50"
            >
              {statusLoading ? "Refreshing..." : "Refresh Balance & Queue"}
            </button>
          </div>
        </div>

        {/* OAuth 2.0 Authorization Controls (Admin-only, secrets stay strictly server-side) */}
        {epStatus?.oauth?.configured && (
          <div className="rounded-[20px] border border-hairline-silver bg-paper-frost p-4">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-1 text-[12px]">
                <p className="text-[13px] font-semibold text-ink">
                  EasyParcel OAuth 2.0 Account Authorization
                </p>
                {epStatus.oauth.connected ? (
                  <p className="text-slate">
                    {`Connected as ${epStatus.oauth.accountName || "EasyParcel Merchant"}${epStatus.oauth.accountType ? ` (${epStatus.oauth.accountType})` : ""} · Environment: ${epStatus.oauth.environment === "live" ? "Live" : "Sandbox"}`}
                    {epStatus.oauth.accessTokenExpiresAt
                      ? ` · Access token auto-refreshes before ${new Date(epStatus.oauth.accessTokenExpiresAt).toLocaleString("en-MY")}`
                      : ""}
                  </p>
                ) : (
                  <p className="text-slate">
                    Select Sandbox or Live below, then click Connect EasyParcel. EasyParcel determines the environment from the account you sign into during OAuth approval. Tokens are AES-256-GCM encrypted in Neon and never sent to the browser.
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="font-mono text-[11px] text-slate">
                    {`Registered Redirect URI: ${epStatus.oauth.redirectUri}`}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyRedirectUri(epStatus.oauth!.redirectUri)
                    }
                    className="rounded-full border border-steel bg-gallery-white px-2.5 py-0.5 text-[11px] font-medium text-ink hover:bg-studio-mist"
                  >
                    {copiedRedirectUri ? "Copied" : "Copy URI"}
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!epStatus.oauth.connected ? (
                  <>
                    <label htmlFor="ep-oauth-env" className="sr-only">
                      Target EasyParcel Account Environment
                    </label>
                    <select
                      id="ep-oauth-env"
                      value={oauthConnectEnv}
                      onChange={(e) =>
                        setOauthConnectEnv(
                          e.target.value === "live" ? "live" : "sandbox"
                        )
                      }
                      className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-3.5 text-[13px] font-medium text-ink"
                    >
                      <option value="sandbox">Sandbox Account</option>
                      <option value="live">Live Account</option>
                    </select>
                    <a
                      href={`/api/admin/easyparcel/oauth/start?env=${oauthConnectEnv}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue"
                    >
                      Connect EasyParcel
                    </a>
                  </>
                ) : (
                  <>
                    <a
                      href={`/api/admin/easyparcel/oauth/start?env=${epStatus.oauth.environment}`}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-ink bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                    >
                      Reconnect / Switch Account
                    </a>
                    <button
                      type="button"
                      disabled={disconnectingOAuth}
                      onClick={() => setConfirmDisconnectOpen(true)}
                      className="min-h-[44px] rounded-full border border-launch-orange bg-gallery-white px-4 text-[13px] font-medium text-launch-orange hover:bg-studio-mist disabled:opacity-50"
                    >
                      {disconnectingOAuth ? "Disconnecting..." : "Disconnect"}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Safe Non-Secret Live Quotation Diagnostics */}
        {epStatus && (
          <div className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[13px] font-semibold text-ink">
                Live Quotation Diagnostics
              </p>
              <p className="text-[11px] tabular-nums text-slate">
                {epStatus.diagnostics?.lastResponseAt
                  ? `Last API response: ${new Date(epStatus.diagnostics.lastResponseAt).toLocaleString("en-MY")}`
                  : "No live checkout quotation recorded yet"}
              </p>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-3 text-[12px] sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[14px] border border-hairline-silver bg-gallery-white p-3">
                <p className="text-[11px] font-medium text-slate">API Environment & Status</p>
                <p className="mt-1 font-semibold text-ink">
                  {`${
                    isOAuthMode
                      ? epStatus.oauth?.connected
                        ? epStatus.oauth.environment === "live"
                          ? "Live"
                          : "Sandbox"
                        : "Unconnected"
                      : epStatus.env === "live"
                        ? "Live"
                        : "Demo"
                  } · ${connectionMeta?.label || epStatus.connectionState}`}
                </p>
              </div>
              <div className="rounded-[14px] border border-hairline-silver bg-gallery-white p-3">
                <p className="text-[11px] font-medium text-slate">Last Route & Couriers</p>
                <p className="mt-1 font-semibold tabular-nums text-ink">
                  {epStatus.diagnostics?.lastOriginPostcode &&
                  epStatus.diagnostics?.lastDestinationPostcode
                    ? `${epStatus.diagnostics.lastOriginPostcode} -> ${epStatus.diagnostics.lastDestinationPostcode} (${epStatus.diagnostics.availableCourierCount ?? 0} couriers)`
                    : `${epStatus.effectiveOriginPostcode || "40200"} -> Awaiting quote`}
                </p>
              </div>
              <div className="rounded-[14px] border border-hairline-silver bg-gallery-white p-3">
                <p className="text-[11px] font-medium text-slate">Last Successful Quotation</p>
                <p className="mt-1 font-semibold tabular-nums text-ink">
                  {epStatus.diagnostics?.lastSuccess
                    ? `${epStatus.diagnostics.lastSuccess.availableCourierCount} couriers${
                        epStatus.diagnostics.lastSuccess.lowestPriceSen !== null
                          ? ` from ${formatSenToMyr(epStatus.diagnostics.lastSuccess.lowestPriceSen)}`
                          : ""
                      }`
                    : "None recorded yet"}
                </p>
                {epStatus.diagnostics?.lastSuccess && (
                  <p className="mt-0.5 text-[11px] tabular-nums text-slate">
                    {`${epStatus.diagnostics.lastSuccess.originPostcode} -> ${epStatus.diagnostics.lastSuccess.destinationPostcode} · ${new Date(epStatus.diagnostics.lastSuccess.at).toLocaleString("en-MY")}`}
                  </p>
                )}
              </div>
              <div className="rounded-[14px] border border-hairline-silver bg-gallery-white p-3">
                <p className="text-[11px] font-medium text-slate">Last API Error</p>
                {epStatus.diagnostics?.lastError ? (
                  <>
                    <p className="mt-1 font-semibold text-launch-orange">
                      {`${epStatus.diagnostics.lastError.code} (HTTP ${epStatus.diagnostics.lastError.httpStatus})`}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate">
                      {epStatus.diagnostics.lastError.message}
                    </p>
                  </>
                ) : (
                  <p className="mt-1 font-semibold text-ink">None</p>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Warning banner for active products missing weight or dimensions */}
      {missingParcelSpecs.length > 0 && (
        <div
          role="status"
          className="rounded-[20px] border border-launch-orange bg-gallery-white p-4 sm:p-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[13px] font-semibold text-launch-orange">
                {`${missingParcelSpecs.length} active product${missingParcelSpecs.length === 1 ? "" : "s"} missing parcel weight or dimensions`}
              </p>
              <p className="mt-0.5 text-[12px] text-slate">
                Live checkout quotations will use your Admin fallback weight and box dimensions for these items until actual values are entered in the Products tab.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowMissingSpecs((prev) => !prev)}
              className="min-h-[44px] shrink-0 rounded-full border border-steel bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-studio-mist"
            >
              {showMissingSpecs ? "Hide Product List" : "View Missing Products"}
            </button>
          </div>

          {showMissingSpecs && (
            <ul className="mt-3 grid grid-cols-1 gap-2 border-t border-hairline-silver pt-3 text-[12px] sm:grid-cols-2">
              {missingParcelSpecs.map((item) => (
                <li
                  key={item.productId}
                  className="flex items-center justify-between gap-2 rounded-[10px] border border-hairline-silver bg-studio-mist px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{item.nameEn}</p>
                    <p className="font-mono text-[11px] text-slate">{item.sku}</p>
                  </div>
                  <span className="shrink-0 text-[11px] font-medium text-launch-orange">
                    {[
                      item.missingWeight ? "No weight" : null,
                      item.missingDimensions ? "No L/W/H" : null,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Sub-navigation tabs */}
      <div
        role="tablist"
        aria-label="EasyParcel shipping workspace tabs"
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "shipments"}
          onClick={() => setSubTab("shipments")}
          className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium ${
            subTab === "shipments"
              ? "bg-ink text-gallery-white"
              : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
          }`}
        >
          {`Shipments & Queue (${counts.total})`}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === "settings"}
          onClick={() => setSubTab("settings")}
          className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium ${
            subTab === "settings"
              ? "bg-ink text-gallery-white"
              : "border border-steel bg-gallery-white text-ink hover:bg-studio-mist"
          }`}
        >
          Fulfilment &amp; Parcel Settings
        </button>
      </div>

      {notice && (
        <div
          role={notice.type === "error" ? "alert" : "status"}
          className={`rounded-[18px] border px-4 py-3 text-[13px] font-medium ${
            notice.type === "error"
              ? "border-launch-orange bg-gallery-white text-launch-orange"
              : "border-hairline-silver bg-gallery-white text-ink"
          }`}
        >
          {notice.message}
        </div>
      )}

      {subTab === "shipments" ? (
        <div className="space-y-6">
          {/* Status Queue Filter Pills */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: `All (${counts.total})` },
                { id: "pending", label: `Pending (${counts.pending + counts.failed})` },
                { id: "booked", label: `Booked (${counts.booked})` },
                { id: "in_transit", label: `In Transit (${counts.inTransit})` },
                { id: "delivered", label: `Delivered (${counts.delivered})` },
                { id: "failed", label: `Failed (${counts.failed})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setStatusFilter(pill.id)}
                  className={`min-h-[44px] rounded-full px-3.5 text-[12px] font-medium transition-colors ${
                    statusFilter === pill.id
                      ? "bg-ink text-gallery-white"
                      : "border border-hairline-silver bg-gallery-white text-ink hover:border-steel"
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="w-full sm:w-64">
              <label htmlFor="ep-search" className="sr-only">
                Search shipments by order number, AWB, courier, or customer
              </label>
              <input
                id="ep-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search order, AWB, courier..."
                className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink placeholder:text-slate"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
            {/* Shipment List Table */}
            <div className="xl:col-span-7">
              <SectionCard
                title="Verified Paid Orders & Shipments"
                description="Only orders verified as PAID via Bayarcash appear in the EasyParcel fulfillment queue."
              >
                {shipmentsLoading && items.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-slate">
                    Loading EasyParcel shipment queue...
                  </p>
                ) : items.length === 0 ? (
                  <div className="rounded-[16px] border border-dashed border-steel bg-studio-mist px-4 py-8 text-center text-[13px] text-slate">
                    <p className="font-semibold text-ink">No shipments match this filter.</p>
                    <p className="mt-1">
                      Verified Bayarcash paid orders will appear here automatically for EasyParcel booking and tracking.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-[16px] border border-hairline-silver">
                    <table className="w-full min-w-[640px] border-collapse text-left text-[13px]">
                      <thead className="bg-studio-mist text-[12px] text-slate">
                        <tr>
                          <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">
                            Order
                          </th>
                          <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">
                            Destination
                          </th>
                          <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">
                            Courier &amp; AWB
                          </th>
                          <th className="border-b border-hairline-silver px-3.5 py-2.5 font-medium">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => {
                          const st = item.shipment?.shipmentStatus ?? "pending";
                          const isSelected = selectedOrderNumber === item.orderNumber;
                          return (
                            <tr
                              key={item.orderNumber}
                              className={`border-b border-hairline-silver last:border-b-0 ${
                                isSelected ? "bg-paper-frost" : "bg-gallery-white"
                              }`}
                            >
                              <td className="px-3.5 py-3 align-top">
                                <button
                                  type="button"
                                  onClick={() => setSelectedOrderNumber(item.orderNumber)}
                                  className="min-h-[44px] text-left font-mono text-[13px] font-semibold text-apple-blue underline-offset-4 hover:underline"
                                >
                                  {item.orderNumber}
                                </button>
                                <p className="text-[12px] text-slate">{item.customerName}</p>
                              </td>
                              <td className="px-3.5 py-3 align-top text-[12px] text-ink">
                                <p>{`${item.shippingCity}, ${item.shippingState}`}</p>
                                <p className="font-mono text-slate">{item.shippingPostcode}</p>
                              </td>
                              <td className="px-3.5 py-3 align-top text-[12px]">
                                <p className="font-medium text-ink">
                                  {item.shipment?.courierName ||
                                    item.orderCourierName ||
                                    "Unassigned"}
                                </p>
                                <p className="font-mono text-slate">
                                  {item.shipment?.awbNumber ||
                                    item.shipment?.easyparcelOrderNo ||
                                    "Pending booking"}
                                </p>
                              </td>
                              <td className="px-3.5 py-3 align-top">
                                <span
                                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadgeStyle(st)}`}
                                >
                                  {STATUS_BADGE_LABELS[st] || st}
                                </span>
                                {item.shipment && item.shipment.retryCount > 0 && st === "failed" && (
                                  <p className="mt-1 text-[11px] text-launch-orange">
                                    {`Retries: ${item.shipment.retryCount}`}
                                  </p>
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
            </div>

            {/* Selected Shipment Operations Panel */}
            <div className="xl:col-span-5">
              {selectedItem ? (
                <SectionCard
                  title={selectedItem.orderNumber}
                  description={`${selectedItem.customerName} · ${selectedItem.shippingPostcode} ${selectedItem.shippingCity}, ${selectedItem.shippingState}`}
                >
                  {/* Shipment Summary Facts */}
                  <dl className="grid grid-cols-2 gap-3 rounded-[16px] border border-hairline-silver bg-studio-mist p-4 text-[12px]">
                    <div>
                      <dt className="text-slate">Shipment Status</dt>
                      <dd className="mt-0.5 font-semibold text-ink">
                        {STATUS_BADGE_LABELS[selectedStatus] || selectedStatus}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">Fulfilment Mode</dt>
                      <dd className="mt-0.5 font-semibold text-ink">
                        {(selectedShipment?.fulfilmentMode ||
                          epStatus?.fulfilmentMode ||
                          "dropoff") === "pickup"
                          ? "Pickup"
                          : "Drop-off"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">EasyParcel Order No</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-ink">
                        {selectedShipment?.easyparcelOrderNo || "Not submitted"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">AWB Number</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-ink">
                        {selectedShipment?.awbNumber || "Pending payment"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">Shipment Price</dt>
                      <dd className="mt-0.5 font-semibold tabular-nums text-ink">
                        {formatSenToMyr(
                          selectedShipment?.shipmentPriceSen || selectedItem.shippingSen
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">Quotation Ref</dt>
                      <dd className="mt-0.5 truncate font-mono text-[11px] font-medium text-ink">
                        {selectedShipment?.quotationRef || "Direct booking"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">
                        {(selectedShipment?.fulfilmentMode || epStatus?.fulfilmentMode) ===
                        "pickup"
                          ? "Pickup Date"
                          : "Drop-off / Collect Date"}
                      </dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {selectedShipment?.pickupDate || collectDate}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate">Last Synced</dt>
                      <dd className="mt-0.5 font-medium text-ink">
                        {selectedShipment?.lastSyncedAt
                          ? new Date(selectedShipment.lastSyncedAt).toLocaleString("en-MY")
                          : "Never"}
                      </dd>
                    </div>
                  </dl>

                  {/* Fulfilment Origin & Parcel Info */}
                  {selectedShipment?.pickupInfo?.senderPostcode && (
                    <div className="rounded-[14px] border border-hairline-silver bg-gallery-white p-3.5 text-[12px]">
                      <p className="font-semibold text-ink">
                        {selectedShipment.fulfilmentMode === "pickup"
                          ? "Pickup Origin & Parcel"
                          : "Drop-off Origin & Parcel"}
                      </p>
                      <p className="mt-1 text-slate">
                        {`${selectedShipment.pickupInfo.senderCity}, ${selectedShipment.pickupInfo.senderState} ${selectedShipment.pickupInfo.senderPostcode} · Service: ${selectedShipment.pickupInfo.serviceDetail || selectedShipment.fulfilmentMode} · Chargeable: ${(selectedShipment.chargeableWeightKg ?? selectedShipment.weightKg).toFixed(2)} kg`}
                        {selectedShipment.volumetricWeightKg &&
                        selectedShipment.volumetricWeightKg > selectedShipment.weightKg
                          ? ` (Volumetric ${selectedShipment.volumetricWeightKg.toFixed(2)} kg vs Actual ${selectedShipment.weightKg.toFixed(2)} kg)`
                          : ""}
                      </p>
                      {selectedShipment.dropoffPointName && (
                        <p className="mt-1 font-medium text-ink">
                          {`Drop-off Point: ${selectedShipment.dropoffPointName}${selectedShipment.dropoffPointId ? ` (${selectedShipment.dropoffPointId})` : ""}`}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Error & Retry Diagnostics */}
                  {selectedShipment?.lastErrorMessage && (
                    <div
                      role="alert"
                      className="rounded-[14px] border border-launch-orange bg-gallery-white p-3.5 text-[12px] text-launch-orange"
                    >
                      <p className="font-semibold">
                        {`Last Error (${selectedShipment.lastErrorCode || "API_ERROR"} · Attempts: ${selectedShipment.retryCount})`}
                      </p>
                      <p className="mt-1">{selectedShipment.lastErrorMessage}</p>
                      {selectedShipment.easyparcelOrderNo && (
                        <p className="mt-1.5 text-ink">
                          {`Order ${selectedShipment.easyparcelOrderNo} is already submitted. Manual retry will pay this existing order without creating a duplicate.`}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Print Label & Sync Actions for Booked Shipments */}
                  <div className="flex flex-wrap gap-2">
                    {selectedShipment?.awbLabelUrl && (
                      <a
                        href={selectedShipment.awbLabelUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-4 text-[13px] font-medium text-gallery-white hover:bg-apple-blue"
                      >
                        Print Shipping Label (PDF)
                      </a>
                    )}
                    {selectedShipment?.trackingUrl && (
                      <a
                        href={selectedShipment.trackingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                      >
                        Open EasyTrack
                      </a>
                    )}
                    {selectedShipment && (
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => void handleSyncStatus(selectedItem.orderNumber)}
                        className="min-h-[44px] rounded-full border border-ink bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist disabled:opacity-50"
                      >
                        {actionBusy ? "Syncing..." : "Sync Status & Tracking"}
                      </button>
                    )}
                    {selectedShipment &&
                      selectedStatus !== "cancelled" &&
                      selectedStatus !== "delivered" && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmCancelOpen(true)}
                          className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-4 text-[13px] font-medium text-launch-orange hover:bg-studio-mist disabled:opacity-50"
                        >
                          Cancel Shipment
                        </button>
                      )}
                  </div>

                  {/* Book / Courier Selection / Manual Retry Controls */}
                  {canBookOrRetry && (
                    <div className="space-y-3 rounded-[18px] border border-hairline-silver bg-paper-frost p-4">
                      <p className="text-[13px] font-semibold text-ink">
                        {selectedShipment?.easyparcelOrderNo
                          ? "Manual Retry Credit Payment"
                          : "Select Courier & Book Shipment"}
                      </p>

                      {!selectedShipment?.easyparcelOrderNo && (
                        <>
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="ep-collect-date"
                                className="mb-1 block text-[12px] font-medium text-ink"
                              >
                                Pickup Date
                              </label>
                              <input
                                id="ep-collect-date"
                                type="date"
                                value={collectDate}
                                onChange={(e) => setCollectDate(e.target.value)}
                                className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                              />
                            </div>
                            <div className="flex items-end">
                              <button
                                type="button"
                                disabled={ratesLoading || !epStatus?.configured}
                                onClick={() =>
                                  void handleFetchRates(selectedItem.orderNumber)
                                }
                                className="min-h-[44px] w-full rounded-full border border-ink bg-gallery-white px-4 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:opacity-50"
                              >
                                {ratesLoading
                                  ? "Checking Rates..."
                                  : "Fetch Live Courier Rates"}
                              </button>
                            </div>
                          </div>

                          {availableRates.length > 0 && (
                            <div className="space-y-3">
                              <div>
                                <label
                                  htmlFor="ep-courier-select"
                                  className="mb-1 block text-[12px] font-medium text-ink"
                                >
                                  Courier Service
                                </label>
                                <select
                                  id="ep-courier-select"
                                  value={selectedRateId}
                                  onChange={(e) => setSelectedRateId(e.target.value)}
                                  className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                                >
                                  {availableRates.map((rate) => (
                                    <option key={rate.serviceId} value={rate.serviceId}>
                                      {`${rate.courierName} · ${rate.serviceName} (${formatSenToMyr(rate.priceSen)} · ${rate.deliveryEta})`}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {selectedRateObj &&
                                selectedRateObj.dropoffPoints.length > 0 && (
                                  <div>
                                    <label
                                      htmlFor="ep-dropoff-point-select"
                                      className="mb-1 block text-[12px] font-medium text-ink"
                                    >
                                      Official EasyParcel Drop-off Point
                                    </label>
                                    <select
                                      id="ep-dropoff-point-select"
                                      value={selectedDropoffPointId}
                                      onChange={(e) =>
                                        setSelectedDropoffPointId(e.target.value)
                                      }
                                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] text-ink"
                                    >
                                      {selectedRateObj.dropoffPoints.map((pt) => (
                                        <option key={pt.pointId} value={pt.pointId}>
                                          {`${pt.pointName} (${pt.pointPostcode} ${pt.pointCity})`}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                            </div>
                          )}
                        </>
                      )}

                      <button
                        type="button"
                        disabled={
                          actionBusy ||
                          !epStatus?.configured ||
                          (!selectedShipment?.easyparcelOrderNo && !selectedRateId)
                        }
                        onClick={() => setConfirmBookOpen(true)}
                        className="min-h-[44px] w-full rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink"
                      >
                        {actionBusy
                          ? "Processing..."
                          : selectedShipment?.easyparcelOrderNo
                            ? `Retry EasyParcel Payment (${selectedShipment.easyparcelOrderNo})`
                            : "Book & Pay with EasyParcel Credit"}
                      </button>
                    </div>
                  )}

                  {/* Tracking Events */}
                  {selectedShipment && (
                    <div className="space-y-2 border-t border-hairline-silver pt-4">
                      <p className="text-[13px] font-semibold text-ink">
                        {`Tracking Events (${selectedShipment.trackingEvents.length})`}
                      </p>
                      {selectedShipment.trackingEvents.length === 0 ? (
                        <p className="text-[12px] text-slate">
                          No courier scan events recorded yet. Click Sync Status &amp; Tracking after parcel drop-off or pickup.
                        </p>
                      ) : (
                        <ol className="space-y-2 text-[12px]">
                          {selectedShipment.trackingEvents.map((ev, idx) => (
                            <li
                              key={`${ev.eventDate}-${ev.eventTime}-${idx}`}
                              className="rounded-[12px] border border-hairline-silver bg-studio-mist p-3"
                            >
                              <p className="font-medium text-ink">{ev.status}</p>
                              <p className="mt-0.5 text-slate">
                                {[ev.eventDate, ev.eventTime, ev.location]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            </li>
                          ))}
                        </ol>
                      )}
                    </div>
                  )}

                  {/* Shipment Audit History */}
                  {selectedShipment && selectedShipment.history.length > 0 && (
                    <div className="space-y-2 border-t border-hairline-silver pt-4">
                      <p className="text-[13px] font-semibold text-ink">
                        Shipment History
                      </p>
                      <ul className="space-y-1.5 text-[12px]">
                        {[...selectedShipment.history].reverse().map((h, idx) => (
                          <li
                            key={`${h.at}-${idx}`}
                            className="rounded-[10px] border border-hairline-silver bg-gallery-white px-3 py-2"
                          >
                            <div className="flex flex-wrap justify-between gap-1 text-[11px] text-slate">
                              <span className="font-mono">{h.event}</span>
                              <span>{`${h.actor} · ${new Date(h.at).toLocaleString("en-MY")}`}</span>
                            </div>
                            <p className="mt-0.5 text-ink">{h.detail}</p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </SectionCard>
              ) : (
                <SectionCard
                  title="Shipment Inspector"
                  description="Select a verified paid order from the list to inspect pickup info, select a courier, print AWB labels, or retry booking."
                >
                  <p className="text-[13px] text-slate">No order selected.</p>
                </SectionCard>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Fulfilment & Parcel Settings Tab */
        <SectionCard
          title="EasyParcel Fulfilment & Parcel Settings"
          description="Control Drop-off vs Pickup mode, Bylianiesa operational origin (default 40200 Shah Alam, Selangor), editable pickup address, and fallback parcel dimensions. Customers never see Drop-off or Pickup controls at checkout."
          actions={
            <button
              type="button"
              disabled={savingSettings || !settingsDirty || !settingsDraft}
              onClick={() => void handleSaveSettings()}
              className="min-h-[44px] rounded-full bg-pricing-blue px-5 text-[13px] font-medium text-gallery-white hover:bg-apple-blue disabled:bg-control-gray disabled:text-disabled-ink"
            >
              {savingSettings ? "Saving..." : "Save EasyParcel Settings"}
            </button>
          }
        >
          {!settingsDraft ? (
            <p className="text-[13px] text-slate">Loading EasyParcel settings...</p>
          ) : (
            <div className="space-y-6">
              {/* A. General Settings */}
              <div className="space-y-4 rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5">
                <div>
                  <p className="text-[13px] font-semibold text-ink">
                    A. General Shipping Settings
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate">
                    40200 Shah Alam, Selangor is Bylianiesa&apos;s default operational origin for Drop-off quotations, not necessarily every drop-off counter postcode. Currency is fixed to MYR.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={settingsDraft.enabled}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, enabled: e.target.checked })
                      }
                      className="h-4 w-4 accent-ink"
                    />
                    Enable EasyParcel Live Quoting at Checkout
                  </label>

                  <label className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={settingsDraft.autoBookOnPaid}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          autoBookOnPaid: e.target.checked,
                        })
                      }
                      className="h-4 w-4 accent-ink"
                    />
                    Auto-book &amp; Pay Shipment After Verified Bayarcash Payment
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="ep-origin-postcode"
                      className="mb-1.5 block text-[12px] font-medium text-ink"
                    >
                      Default Origin Postcode *
                    </label>
                    <input
                      id="ep-origin-postcode"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={settingsDraft.originPostcode}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          originPostcode: e.target.value.replace(/[^0-9]/g, ""),
                        })
                      }
                      placeholder="40200"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-origin-city"
                      className="mb-1.5 block text-[12px] font-medium text-ink"
                    >
                      Origin City *
                    </label>
                    <input
                      id="ep-origin-city"
                      type="text"
                      value={settingsDraft.originCity}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          originCity: e.target.value,
                        })
                      }
                      placeholder="Shah Alam"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-origin-state"
                      className="mb-1.5 block text-[12px] font-medium text-ink"
                    >
                      Origin State *
                    </label>
                    <select
                      id="ep-origin-state"
                      value={settingsDraft.originState}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          originState: e.target.value as MalaysiaStateCode,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    >
                      {MALAYSIA_STATES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="ep-currency"
                      className="mb-1.5 block text-[12px] font-medium text-ink"
                    >
                      Shipping Currency
                    </label>
                    <input
                      id="ep-currency"
                      type="text"
                      value="MYR (Malaysia)"
                      readOnly
                      className="min-h-[44px] w-full rounded-[10px] border border-hairline-silver bg-studio-mist px-3.5 text-[14px] text-slate"
                    />
                  </div>
                </div>
              </div>

              {/* B. Fulfilment Mode */}
              <div className="space-y-3 rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5">
                <div>
                  <p className="text-[13px] font-semibold text-ink">
                    B. Fulfilment Mode (Admin Only)
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate">
                    Choose how Bylianiesa hands parcels to couriers. Checkout automatically filters EasyParcel services to match this mode without exposing the choice to customers.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    aria-pressed={settingsDraft.fulfilmentMode === "dropoff"}
                    onClick={() =>
                      setSettingsDraft({
                        ...settingsDraft,
                        fulfilmentMode: "dropoff",
                      })
                    }
                    className={`min-h-[44px] rounded-[16px] border p-4 text-left transition-colors ${
                      settingsDraft.fulfilmentMode === "dropoff"
                        ? "border-ink bg-gallery-white text-ink"
                        : "border-hairline-silver bg-studio-mist text-slate hover:border-steel"
                    }`}
                  >
                    <p className="text-[13px] font-semibold text-ink">
                      Drop-off (Default)
                    </p>
                    <p className="mt-1 text-[12px] text-slate">
                      Admin sends packed parcels to a courier drop-off counter. Quotations use your operational origin postcode above and filter to drop-off-supported services.
                    </p>
                  </button>

                  <button
                    type="button"
                    aria-pressed={settingsDraft.fulfilmentMode === "pickup"}
                    onClick={() =>
                      setSettingsDraft({
                        ...settingsDraft,
                        fulfilmentMode: "pickup",
                      })
                    }
                    className={`min-h-[44px] rounded-[16px] border p-4 text-left transition-colors ${
                      settingsDraft.fulfilmentMode === "pickup"
                        ? "border-ink bg-gallery-white text-ink"
                        : "border-hairline-silver bg-studio-mist text-slate hover:border-steel"
                    }`}
                  >
                    <p className="text-[13px] font-semibold text-ink">Pickup</p>
                    <p className="mt-1 text-[12px] text-slate">
                      Courier collects parcels from your configured Pickup Address below. Quotations and bookings use the pickup postcode, even if different from 40200.
                    </p>
                  </button>
                </div>
              </div>

              {/* C. Pickup & Sender Contact Settings */}
              <div className="space-y-4 rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5">
                <div>
                  <p className="text-[13px] font-semibold text-ink">
                    C. Pickup Address &amp; Sender Contact
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate">
                    {settingsDraft.fulfilmentMode === "pickup"
                      ? "Active for Pickup mode: EasyParcel quotes and schedules courier collection from this exact pickup address and postcode."
                      : "Required on airway bills even in Drop-off mode. You can update this pickup address anytime before switching to Pickup mode."}
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="ep-sender-name"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Contact Person *
                    </label>
                    <input
                      id="ep-sender-name"
                      type="text"
                      value={settingsDraft.senderName}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, senderName: e.target.value })
                      }
                      placeholder="Bylianiesa Studio Fulfillment"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-sender-company"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Company / Studio Name
                    </label>
                    <input
                      id="ep-sender-company"
                      type="text"
                      value={settingsDraft.senderCompany}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          senderCompany: e.target.value,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-sender-phone"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Contact Number *
                    </label>
                    <input
                      id="ep-sender-phone"
                      type="tel"
                      value={settingsDraft.senderPhone}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          senderPhone: e.target.value,
                          senderMobile: e.target.value,
                        })
                      }
                      placeholder="0123456789"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-sender-postcode"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Pickup Postcode (5 Digits) *
                    </label>
                    <input
                      id="ep-sender-postcode"
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      value={settingsDraft.senderPostcode}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          senderPostcode: e.target.value.replace(/[^0-9]/g, ""),
                        })
                      }
                      placeholder="40200"
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] tabular-nums text-ink"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="ep-sender-addr1"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Pickup Address Line 1 *
                    </label>
                    <input
                      id="ep-sender-addr1"
                      type="text"
                      value={settingsDraft.senderAddressLine1}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          senderAddressLine1: e.target.value,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="ep-sender-addr2"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Pickup Address Line 2 (Optional)
                    </label>
                    <input
                      id="ep-sender-addr2"
                      type="text"
                      value={settingsDraft.senderAddressLine2}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          senderAddressLine2: e.target.value,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-sender-city"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Pickup City *
                    </label>
                    <input
                      id="ep-sender-city"
                      type="text"
                      value={settingsDraft.senderCity}
                      onChange={(e) =>
                        setSettingsDraft({ ...settingsDraft, senderCity: e.target.value })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="ep-sender-state"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      Pickup State *
                    </label>
                    <select
                      id="ep-sender-state"
                      value={settingsDraft.senderState}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          senderState: e.target.value as MalaysiaStateCode,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[14px] text-ink"
                    >
                      {MALAYSIA_STATES.map((st) => (
                        <option key={st.code} value={st.code}>
                          {st.nameEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* D. Drop-off Settings (shown when Drop-off mode is active) */}
              {settingsDraft.fulfilmentMode === "dropoff" && (
                <div className="space-y-4 rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5">
                  <div>
                    <p className="text-[13px] font-semibold text-ink">
                      D. Drop-off Services &amp; Official EasyParcel Points
                    </p>
                    <p className="mt-0.5 text-[12px] text-slate">
                      Query official EasyParcel drop-off services from your saved operational origin without creating a shipment. Drop-off points are loaded strictly from EasyParcel API responses when a service provides them.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                    <div className="w-full sm:w-56">
                      <label
                        htmlFor="ep-dropoff-probe-postcode"
                        className="mb-1 block text-[12px] font-medium text-ink"
                      >
                        Test Destination Postcode
                      </label>
                      <input
                        id="ep-dropoff-probe-postcode"
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        value={dropoffProbePostcode}
                        onChange={(e) =>
                          setDropoffProbePostcode(e.target.value.replace(/[^0-9]/g, ""))
                        }
                        placeholder="50000"
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={dropoffProbeLoading || !epStatus?.configured}
                      onClick={() => void handleProbeDropoffServices()}
                      className="min-h-[44px] rounded-full border border-ink bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist disabled:opacity-50"
                    >
                      {dropoffProbeLoading
                        ? "Checking EasyParcel..."
                        : "Check Official Drop-off Services"}
                    </button>
                  </div>

                  {dropoffProbeError && (
                    <p
                      role="alert"
                      className="rounded-[12px] border border-launch-orange bg-gallery-white px-3.5 py-2.5 text-[12px] font-medium text-launch-orange"
                    >
                      {dropoffProbeError}
                    </p>
                  )}

                  {Object.keys(settingsDraft.preferredDropoffPoints).length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[12px] font-semibold text-ink">
                        Saved Preferred Drop-off Points
                      </p>
                      <ul className="space-y-2">
                        {Object.entries(settingsDraft.preferredDropoffPoints).map(
                          ([serviceId, pt]) => (
                            <li
                              key={serviceId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-hairline-silver bg-gallery-white px-3.5 py-2.5 text-[12px]"
                            >
                              <div>
                                <p className="font-semibold text-ink">
                                  {`${pt.pointName} (${pt.pointId})`}
                                </p>
                                <p className="text-slate">
                                  {`Service: ${serviceId} · ${[pt.pointAddress, pt.pointPostcode, pt.pointCity].filter(Boolean).join(", ")}`}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleSetPreferredDropoff(serviceId, null)}
                                className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-3 text-[12px] font-medium text-launch-orange hover:bg-studio-mist"
                              >
                                Remove
                              </button>
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  )}

                  {dropoffProbeRates && (
                    <div className="space-y-2 border-t border-hairline-silver pt-3">
                      <p className="text-[12px] font-semibold text-ink">
                        {`Official Drop-off Services Returned (${dropoffProbeRates.length})`}
                      </p>
                      {dropoffProbeRates.length === 0 ? (
                        <p className="text-[12px] text-slate">
                          EasyParcel returned no drop-off-supported couriers for this route.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {dropoffProbeRates.map((rate) => {
                            const saved =
                              settingsDraft.preferredDropoffPoints[rate.serviceId];
                            const resolvedPoints =
                              rate.dropoffPoints.length > 0
                                ? rate.dropoffPoints
                                : (courierDropoffPointsMap[rate.courierId] ?? []);
                            return (
                              <li
                                key={rate.serviceId}
                                className="rounded-[12px] border border-hairline-silver bg-gallery-white p-3 text-[12px]"
                              >
                                <div className="flex flex-wrap items-baseline justify-between gap-2">
                                  <p className="font-semibold text-ink">
                                    {`${rate.courierName} · ${rate.serviceName}`}
                                  </p>
                                  <p className="font-mono text-[11px] text-slate">
                                    {`${rate.serviceId} · ${formatSenToMyr(rate.priceSen)} · ${rate.serviceDetail || "dropoff"}`}
                                  </p>
                                </div>

                                {resolvedPoints.length === 0 ? (
                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-slate">
                                      {epStatus?.authMode === "oauth" && rate.courierId
                                        ? "Load official EasyParcel drop-off locations near your operational origin for this courier."
                                        : "No specific drop-off point parameter returned by EasyParcel for this service."}
                                    </p>
                                    {epStatus?.authMode === "oauth" && rate.courierId && (
                                      <button
                                        type="button"
                                        disabled={loadingDropoffCourierId === rate.courierId}
                                        onClick={() =>
                                          void handleLoadCourierDropoffPoints(rate.courierId)
                                        }
                                        className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-3.5 text-[12px] font-medium text-ink hover:bg-studio-mist disabled:opacity-50"
                                      >
                                        {loadingDropoffCourierId === rate.courierId
                                          ? "Loading Points..."
                                          : "Load Official Drop-off Points"}
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <div className="mt-2">
                                    <label
                                      htmlFor={`ep-pref-point-${rate.serviceId}`}
                                      className="mb-1 block text-[11px] font-medium text-slate"
                                    >
                                      {`Select Preferred Drop-off Point (${resolvedPoints.length} official locations)`}
                                    </label>
                                    <select
                                      id={`ep-pref-point-${rate.serviceId}`}
                                      value={saved?.pointId || ""}
                                      onChange={(e) => {
                                        const chosen =
                                          resolvedPoints.find(
                                            (pt) => pt.pointId === e.target.value
                                          ) ?? null;
                                        handleSetPreferredDropoff(rate.serviceId, chosen);
                                      }}
                                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[12px] text-ink"
                                    >
                                      <option value="">
                                        No preferred point selected (optional)
                                      </option>
                                      {resolvedPoints.map((pt) => (
                                        <option key={pt.pointId} value={pt.pointId}>
                                          {`${pt.pointName} · ${pt.pointPostcode} ${pt.pointCity}`}
                                        </option>
                                      ))}
                                    </select>
                                  </div>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* E. Fallback Parcel Weight, Dimensions & Volumetric Weight */}
              <div className="space-y-4 rounded-[20px] border border-hairline-silver bg-paper-frost p-4 sm:p-5">
                <div>
                  <p className="text-[13px] font-semibold text-ink">
                    E. Fallback Parcel Weight, Dimensions &amp; Volumetric Divisor
                  </p>
                  <p className="mt-0.5 text-[12px] text-slate">
                    Applied only when a cart product does not have its own weight or box dimensions saved. Chargeable weight uses the greater of actual weight and volumetric weight (L x W x H / divisor).
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                  <div>
                    <label
                      htmlFor="ep-unit-wt"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      Fallback Unit (kg)
                    </label>
                    <input
                      id="ep-unit-wt"
                      type="number"
                      step="0.05"
                      min="0.05"
                      max="20"
                      value={settingsDraft.defaultUnitWeightKg}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          defaultUnitWeightKg: Number(e.target.value) || 0.25,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ep-min-wt"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      Min Parcel (kg)
                    </label>
                    <input
                      id="ep-min-wt"
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="20"
                      value={settingsDraft.minParcelWeightKg}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          minParcelWeightKg: Number(e.target.value) || 0.5,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ep-len"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      Length (cm)
                    </label>
                    <input
                      id="ep-len"
                      type="number"
                      step="1"
                      min="5"
                      max="100"
                      value={settingsDraft.defaultLengthCm}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          defaultLengthCm: Number(e.target.value) || 20,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ep-wid"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      Width (cm)
                    </label>
                    <input
                      id="ep-wid"
                      type="number"
                      step="1"
                      min="5"
                      max="100"
                      value={settingsDraft.defaultWidthCm}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          defaultWidthCm: Number(e.target.value) || 15,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ep-ht"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      Height (cm)
                    </label>
                    <input
                      id="ep-ht"
                      type="number"
                      step="1"
                      min="2"
                      max="100"
                      value={settingsDraft.defaultHeightCm}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          defaultHeightCm: Number(e.target.value) || 5,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ep-vol-divisor"
                      className="mb-1 block text-[12px] font-medium text-ink"
                    >
                      Volumetric Divisor
                    </label>
                    <input
                      id="ep-vol-divisor"
                      type="number"
                      step="100"
                      min="1000"
                      max="10000"
                      value={settingsDraft.volumetricDivisor}
                      onChange={(e) =>
                        setSettingsDraft({
                          ...settingsDraft,
                          volumetricDivisor: Number(e.target.value) || 5000,
                        })
                      }
                      className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[13px] tabular-nums text-ink"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="ep-content-desc"
                    className="mb-1 block text-[12px] font-medium text-ink"
                  >
                    Default Parcel Content Description
                  </label>
                  <input
                    id="ep-content-desc"
                    type="text"
                    maxLength={100}
                    value={settingsDraft.defaultContentDescription}
                    onChange={(e) =>
                      setSettingsDraft({
                        ...settingsDraft,
                        defaultContentDescription: e.target.value,
                      })
                    }
                    className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3.5 text-[13px] text-ink"
                  />
                </div>
              </div>
            </div>
          )}
        </SectionCard>
      )}

      <ConfirmDialog
        open={confirmBookOpen}
        title="Confirm EasyParcel Shipment Booking?"
        description={
          selectedItem
            ? selectedShipment?.easyparcelOrderNo
              ? `Retry credit payment for existing EasyParcel order ${selectedShipment.easyparcelOrderNo} (${selectedItem.orderNumber}). No duplicate order will be created.`
              : `Submit and pay shipment for verified paid order ${selectedItem.orderNumber} using your EasyParcel account credit balance.`
            : ""
        }
        confirmLabel="Confirm Booking"
        cancelLabel="Cancel"
        onConfirm={() => void handleBookOrRetry()}
        onCancel={() => setConfirmBookOpen(false)}
      />

      <ConfirmDialog
        open={confirmCancelOpen}
        title="Cancel Shipment?"
        description={
          selectedShipment?.parcelNumber && epStatus?.remoteCancelSupported
            ? `Cancel shipment ${selectedShipment.parcelNumber} via EasyParcel Open API? If not yet collected by the courier, EasyParcel refunds your credit wallet immediately.`
            : selectedShipment?.easyparcelOrderNo
              ? `Order ${selectedShipment.easyparcelOrderNo} was already submitted to EasyParcel. This will sync EasyParcel to check if it was cancelled in your EasyParcel Dashboard.`
              : "This will mark the unsubmitted local shipment draft as cancelled."
        }
        confirmLabel="Confirm Cancel"
        cancelLabel="Keep Shipment"
        onConfirm={() => void handleCancelShipment()}
        onCancel={() => setConfirmCancelOpen(false)}
      />

      <ConfirmDialog
        open={confirmDisconnectOpen}
        title="Disconnect EasyParcel OAuth Account?"
        description="This removes stored encrypted OAuth tokens from Neon PostgreSQL. Live checkout EasyParcel quoting and automatic shipment booking will pause until you reconnect a Sandbox or Live EasyParcel account."
        confirmLabel="Disconnect Account"
        cancelLabel="Keep Connected"
        onConfirm={() => void handleDisconnectOAuth()}
        onCancel={() => setConfirmDisconnectOpen(false)}
      />
    </div>
  );
}
