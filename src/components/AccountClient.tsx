"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useStorefrontPrefs } from "@/context/StorefrontPrefsContext";
import type { CustomerAddressRecord, CustomerProfile } from "@/lib/customerAuth";
import type { OrderRecord } from "@/lib/orderStorage";
import { formatSenToMyr } from "@/lib/productEngine";
import { MALAYSIA_STATES } from "@/lib/shippingEngine";

type AuthMode = "login" | "register" | "forgot" | "reset";
type AccountTab = "orders" | "addresses" | "profile";
type SafeOrder = Omit<OrderRecord, "accessToken">;

export function AccountClient() {
  const { lang } = useLanguage();
  const { wishlistIds } = useStorefrontPrefs();

  const [loading, setLoading] = useState(true);
  const [customer, setCustomer] = useState<CustomerProfile | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddressRecord[]>([]);
  const [orders, setOrders] = useState<SafeOrder[]>([]);

  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [activeTab, setActiveTab] = useState<AccountTab>("orders");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Auth form fields
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");

  // Profile edit fields
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // New address form
  const [addrLabel, setAddrLabel] = useState("Home");
  const [addrRecipient, setAddrRecipient] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrLine1, setAddrLine1] = useState("");
  const [addrLine2, setAddrLine2] = useState("");
  const [addrCity, setAddrCity] = useState("");
  const [addrState, setAddrState] = useState("");
  const [addrPostcode, setAddrPostcode] = useState("");
  const [addrDefault, setAddrDefault] = useState(true);

  const loadAccount = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account/me", { cache: "no-store" });
      const data = (await res.json()) as {
        authenticated?: boolean;
        customer?: CustomerProfile | null;
        addresses?: CustomerAddressRecord[];
        orders?: SafeOrder[];
      };
      if (data.authenticated && data.customer) {
        setCustomer(data.customer);
        setEditName(data.customer.fullName);
        setEditPhone(data.customer.phone);
        setAddrRecipient((prev) => prev || data.customer!.fullName);
        setAddrPhone((prev) => prev || data.customer!.phone);
        setAddresses(Array.isArray(data.addresses) ? data.addresses : []);
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      } else {
        setCustomer(null);
        setAddresses([]);
        setOrders([]);
      }
    } catch {
      setCustomer(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tok = (params.get("resetToken") || "").trim();
      if (tok) {
        setResetToken(tok);
        setAuthMode("reset");
      }
    }
    void loadAccount();
  }, [loadAccount]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);

    try {
      if (authMode === "reset") {
        const res = await fetch("/api/account/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token: resetToken.trim(),
            newPassword: resetNewPassword,
          }),
        });
        const data = (await res.json()) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) {
          setError(
            data.error ||
              (lang === "ms"
                ? "Token tidak sah atau telah tamat tempoh."
                : "Reset token is invalid or expired.")
          );
          return;
        }
        setResetToken("");
        setResetNewPassword("");
        setAuthMode("login");
        setNotice(
          lang === "ms"
            ? "Kata laluan baharu telah disimpan. Sila log masuk."
            : "Your password has been updated. Please sign in."
        );
        return;
      }

      if (authMode === "forgot") {
        const res = await fetch("/api/account/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          messageMs?: string;
          messageEn?: string;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          setError(data.error || "Unable to submit reset request.");
          return;
        }
        setNotice(
          (lang === "ms" ? data.messageMs : data.messageEn) ||
            (lang === "ms" ? "Permintaan telah direkodkan." : "Request recorded.")
        );
        return;
      }

      const endpoint =
        authMode === "register" ? "/api/account/register" : "/api/account/login";
      const payload =
        authMode === "register"
          ? {
              email: email.trim(),
              password,
              fullName: fullName.trim(),
              phone: phone.trim(),
            }
          : { email: email.trim(), password };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      setPassword("");
      await loadAccount();
    } catch {
      setError(
        lang === "ms"
          ? "Ralat rangkaian. Sila cuba sebentar lagi."
          : "Network error. Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    setError(null);
    try {
      await fetch("/api/account/logout", { method: "POST" });
      setCustomer(null);
      setAddresses([]);
      setOrders([]);
    } catch {
      setError(
        lang === "ms"
          ? "Ralat rangkaian semasa log keluar."
          : "Network error while signing out."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/account/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: editName.trim(),
          phone: editPhone.trim(),
          ...(newPassword
            ? { currentPassword, newPassword }
            : {}),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        customer?: CustomerProfile;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.customer) {
        setError(data.error || "Unable to update profile.");
        return;
      }
      setCustomer(data.customer);
      setCurrentPassword("");
      setNewPassword("");
      setNotice(
        lang === "ms"
          ? "Maklumat akaun berjaya dikemas kini."
          : "Account profile updated."
      );
    } catch {
      setError(
        lang === "ms"
          ? "Ralat rangkaian semasa mengemas kini profil."
          : "Network error while updating profile."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAddAddress = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/account/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          label: addrLabel.trim() || "Home",
          recipientName: addrRecipient.trim(),
          phone: addrPhone.trim(),
          addressLine1: addrLine1.trim(),
          addressLine2: addrLine2.trim(),
          city: addrCity.trim(),
          state: addrState,
          postcode: addrPostcode.trim(),
          isDefault: addrDefault,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        addresses?: CustomerAddressRecord[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "Unable to save address.");
        return;
      }
      setAddresses(data.addresses ?? []);
      setAddrLine1("");
      setAddrLine2("");
      setAddrCity("");
      setAddrPostcode("");
      setNotice(lang === "ms" ? "Alamat disimpan." : "Address saved.");
    } catch {
      setError(
        lang === "ms"
          ? "Ralat rangkaian semasa menyimpan alamat."
          : "Network error while saving address."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAddress = async (id: string) => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/account/addresses?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        addresses?: CustomerAddressRecord[];
        error?: string;
      };
      if (!res.ok) {
        setError(
          data.error ||
            (lang === "ms" ? "Gagal memadam alamat." : "Unable to delete address.")
        );
        return;
      }
      if (Array.isArray(data.addresses)) {
        setAddresses(data.addresses);
      }
    } catch {
      setError(
        lang === "ms"
          ? "Ralat rangkaian semasa memadam alamat."
          : "Network error while deleting address."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1040px] px-4 pb-16 pt-10 sm:px-6 sm:pt-14 lg:px-8">
        {loading ? (
          <div aria-busy="true" className="rounded-[28px] border border-hairline-silver bg-studio-mist p-8">
            <p className="text-[14px] text-slate">
              {lang === "ms" ? "Memuatkan maklumat akaun..." : "Loading your account..."}
            </p>
          </div>
        ) : !customer ? (
          <div className="mx-auto max-w-[540px]">
            <p className="type-kicker text-ink">
              {lang === "ms" ? "Akaun Pelanggan" : "Customer Account"}
            </p>
            <h1 className="type-section-heading mt-2 text-ink">
              {authMode === "register"
                ? lang === "ms"
                  ? "Daftar Akaun Baharu"
                  : "Create Your Account"
                : authMode === "forgot" || authMode === "reset"
                  ? lang === "ms"
                    ? "Tetapkan Semula Kata Laluan"
                    : "Reset Password"
                  : lang === "ms"
                    ? "Log Masuk Bylianiesa"
                    : "Sign In to Bylianiesa"}
            </h1>
            <p className="type-body-small mt-2 text-slate">
              {lang === "ms"
                ? "Simpan alamat penghantaran Malaysia dan semak sejarah pesanan anda. Pembelian tetamu (guest checkout) tetap tersedia tanpa akaun."
                : "Save Malaysian delivery addresses and access your order history anytime. Guest checkout remains available without an account."}
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {(
                [
                  { id: "login", ms: "Log Masuk", en: "Sign In" },
                  { id: "register", ms: "Daftar", en: "Register" },
                  { id: "forgot", ms: "Lupa Kata Laluan", en: "Forgot Password" },
                ] as Array<{ id: AuthMode; ms: string; en: string }>
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={authMode === m.id}
                  onClick={() => {
                    setAuthMode(m.id);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium ${
                    authMode === m.id
                      ? "bg-ink text-gallery-white"
                      : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
                  }`}
                >
                  {lang === "ms" ? m.ms : m.en}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleAuthSubmit}
              className="mt-6 space-y-4 rounded-[28px] border border-hairline-silver bg-studio-mist p-6 sm:p-7"
            >
              {authMode === "register" && (
                <>
                  <div>
                    <label
                      htmlFor="acc-name"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Nama Penuh *" : "Full Name *"}
                    </label>
                    <input
                      id="acc-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="acc-phone"
                      className="mb-1.5 block text-[13px] font-medium text-ink"
                    >
                      {lang === "ms" ? "Nombor Telefon (Pilihan)" : "Phone Number (Optional)"}
                    </label>
                    <input
                      id="acc-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0123456789"
                      autoComplete="tel"
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                    />
                  </div>
                </>
              )}

              {authMode === "reset" ? (
                <div>
                  <label
                    htmlFor="acc-reset-password"
                    className="mb-1.5 block text-[13px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Kata Laluan Baharu *" : "New Password *"}
                  </label>
                  <input
                    id="acc-reset-password"
                    type="password"
                    required
                    minLength={8}
                    value={resetNewPassword}
                    onChange={(e) => setResetNewPassword(e.target.value)}
                    autoComplete="new-password"
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                  />
                  <p className="mt-1 text-[12px] text-slate">
                    {lang === "ms" ? "Minimum 8 aksara." : "Minimum 8 characters."}
                  </p>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="acc-email"
                    className="mb-1.5 block text-[13px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Alamat Emel *" : "Email Address *"}
                  </label>
                  <input
                    id="acc-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    autoComplete="email"
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                  />
                </div>
              )}

              {authMode !== "forgot" && authMode !== "reset" && (
                <div>
                  <label
                    htmlFor="acc-password"
                    className="mb-1.5 block text-[13px] font-medium text-ink"
                  >
                    {lang === "ms" ? "Kata Laluan *" : "Password *"}
                  </label>
                  <input
                    id="acc-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete={
                      authMode === "register" ? "new-password" : "current-password"
                    }
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                  />
                  {authMode === "register" && (
                    <p className="mt-1 text-[12px] text-slate">
                      {lang === "ms"
                        ? "Minimum 8 aksara."
                        : "Minimum 8 characters."}
                    </p>
                  )}
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="rounded-[12px] border border-launch-orange bg-gallery-white px-4 py-3 text-[13px] font-medium text-launch-orange"
                >
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="rounded-[12px] border border-hairline-silver bg-gallery-white px-4 py-3 text-[13px] text-ink"
                >
                  {notice}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[48px] w-full items-center justify-center rounded-full bg-pricing-blue px-6 text-[15px] font-medium text-gallery-white hover:bg-apple-blue disabled:opacity-50"
              >
                {busy
                  ? lang === "ms"
                    ? "Memproses..."
                    : "Processing..."
                  : authMode === "register"
                    ? lang === "ms"
                      ? "Cipta Akaun"
                      : "Create Account"
                    : authMode === "reset"
                      ? lang === "ms"
                        ? "Simpan Kata Laluan Baharu"
                        : "Save New Password"
                      : authMode === "forgot"
                      ? lang === "ms"
                        ? "Hantar Permintaan Tetapan Semula"
                        : "Request Password Reset"
                      : lang === "ms"
                        ? "Log Masuk"
                        : "Sign In"}
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline-silver pb-5">
              <div>
                <p className="type-kicker text-ink">
                  {lang === "ms" ? "Akaun Saya" : "My Account"}
                </p>
                <h1 className="type-section-heading mt-1 text-ink">
                  {customer.fullName}
                </h1>
                <p className="mt-1 text-[14px] text-slate">{customer.email}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/wishlist"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-hairline-silver bg-studio-mist px-4 text-[13px] font-medium text-ink hover:bg-control-gray"
                >
                  {`${lang === "ms" ? "Senarai Hajat" : "Wishlist"} (${wishlistIds.length})`}
                </Link>
                <Link
                  href="/track-order"
                  className="inline-flex min-h-[44px] items-center rounded-full border border-hairline-silver bg-studio-mist px-4 text-[13px] font-medium text-ink hover:bg-control-gray"
                >
                  {lang === "ms" ? "Jejak Pesanan" : "Track Order"}
                </Link>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleLogout()}
                  className="inline-flex min-h-[44px] items-center rounded-full border border-steel bg-gallery-white px-4 text-[13px] font-medium text-ink hover:bg-studio-mist"
                >
                  {lang === "ms" ? "Log Keluar" : "Sign Out"}
                </button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label={lang === "ms" ? "Bahagian akaun" : "Account sections"}
              className="flex flex-wrap gap-2"
            >
              {(
                [
                  { id: "orders", ms: `Pesanan (${orders.length})`, en: `Orders (${orders.length})` },
                  {
                    id: "addresses",
                    ms: `Buku Alamat (${addresses.length})`,
                    en: `Address Book (${addresses.length})`,
                  },
                  { id: "profile", ms: "Profil & Keselamatan", en: "Profile & Settings" },
                ] as Array<{ id: AccountTab; ms: string; en: string }>
              ).map((tab, idx, arr) => (
                <button
                  key={tab.id}
                  id={`account-tab-${tab.id}`}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  aria-controls={`account-panel-${tab.id}`}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  onKeyDown={(e) => {
                    let nextIdx = idx;
                    if (e.key === "ArrowRight") nextIdx = (idx + 1) % arr.length;
                    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + arr.length) % arr.length;
                    else if (e.key === "Home") nextIdx = 0;
                    else if (e.key === "End") nextIdx = arr.length - 1;
                    else return;
                    e.preventDefault();
                    const nextTab = arr[nextIdx];
                    setActiveTab(nextTab.id);
                    setError(null);
                    setNotice(null);
                    document.getElementById(`account-tab-${nextTab.id}`)?.focus();
                  }}
                  onClick={() => {
                    setActiveTab(tab.id);
                    setError(null);
                    setNotice(null);
                  }}
                  className={`min-h-[44px] rounded-full px-4 text-[13px] font-medium ${
                    activeTab === tab.id
                      ? "bg-ink text-gallery-white"
                      : "border border-hairline-silver bg-studio-mist text-ink hover:bg-control-gray"
                  }`}
                >
                  {lang === "ms" ? tab.ms : tab.en}
                </button>
              ))}
            </div>

            {error && (
              <p role="alert" className="rounded-[14px] border border-launch-orange bg-gallery-white px-4 py-3 text-[13px] font-medium text-launch-orange">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-[14px] border border-hairline-silver bg-studio-mist px-4 py-3 text-[13px] font-medium text-ink">
                {notice}
              </p>
            )}

            {activeTab === "orders" && (
              <div
                id="account-panel-orders"
                role="tabpanel"
                aria-labelledby="account-tab-orders"
                className="space-y-4"
              >
                {orders.length === 0 ? (
                  <div className="rounded-[24px] border border-hairline-silver bg-studio-mist p-10 text-center">
                    <p className="text-[17px] font-semibold text-ink">
                      {lang === "ms"
                        ? "Tiada pesanan direkodkan lagi"
                        : "No orders placed yet"}
                    </p>
                    <p className="mt-1.5 text-[14px] text-slate">
                      {lang === "ms"
                        ? "Pesanan laman web anda melalui Bayarcash akan muncul di sini."
                        : "Your verified website orders will appear here."}
                    </p>
                    <Link
                      href="/products"
                      className="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 text-[14px] font-medium text-gallery-white hover:bg-apple-blue"
                    >
                      {lang === "ms" ? "Lihat Katalog" : "Browse Catalog"}
                    </Link>
                  </div>
                ) : (
                  orders.map((ord) => (
                    <article
                      key={ord.orderNumber}
                      className="rounded-[24px] border border-hairline-silver bg-studio-mist p-5 sm:p-6"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline-silver pb-4">
                        <div>
                          <p className="font-mono text-[16px] font-semibold text-ink">
                            {ord.orderNumber}
                          </p>
                          <p className="text-[12px] text-slate">
                            {new Date(ord.createdAt).toLocaleString("en-MY")}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full border border-ink bg-ink px-3 py-0.5 text-[11px] font-semibold text-gallery-white">
                            {({
                              paid: lang === "ms" ? "Dibayar" : "Paid",
                              pending: lang === "ms" ? "Menunggu" : "Pending",
                              unpaid: lang === "ms" ? "Belum Dibayar" : "Unpaid",
                              failed: lang === "ms" ? "Gagal" : "Failed",
                              cancelled: lang === "ms" ? "Dibatalkan" : "Cancelled",
                              expired: lang === "ms" ? "Tamat Tempoh" : "Expired",
                            } as Record<string, string>)[ord.paymentStatus] ?? ord.paymentStatus}
                          </span>
                          <span className="rounded-full border border-hairline-silver bg-gallery-white px-3 py-0.5 text-[11px] font-semibold text-ink">
                            {({
                              pending_payment: lang === "ms" ? "Menunggu Bayaran" : "Pending Payment",
                              paid: lang === "ms" ? "Disahkan Dibayar" : "Paid",
                              processing: lang === "ms" ? "Sedang Diproses" : "Processing",
                              shipped: lang === "ms" ? "Dihantar" : "Shipped",
                              completed: lang === "ms" ? "Selesai" : "Completed",
                              cancelled: lang === "ms" ? "Dibatalkan" : "Cancelled",
                              expired: lang === "ms" ? "Tamat Tempoh" : "Expired",
                              failed: lang === "ms" ? "Gagal" : "Failed",
                              refunded: lang === "ms" ? "Dipulangkan" : "Refunded",
                            } as Record<string, string>)[ord.status] ?? ord.status.replace(/_/g, " ")}
                          </span>
                          <span className="text-[15px] font-semibold tabular-nums text-ink">
                            {formatSenToMyr(ord.totalSen)}
                          </span>
                        </div>
                      </div>

                      <ul className="mt-3 space-y-1.5 text-[13px]">
                        {ord.items.map((item, idx) => (
                          <li key={`${ord.orderNumber}-${idx}`} className="flex justify-between gap-2">
                            <span className="text-ink">
                              {`${item.quantity}x ${lang === "ms" ? item.nameMs : item.nameEn}`}
                            </span>
                            <span className="tabular-nums text-slate">
                              {formatSenToMyr(item.lineTotalSen)}
                            </span>
                          </li>
                        ))}
                      </ul>

                      {ord.trackingNumber && (
                        <p className="mt-3 text-[12px] font-medium text-ink">
                          {`${lang === "ms" ? "No. Tracking" : "Tracking"}: ${ord.courierName ? `${ord.courierName} ` : ""}${ord.trackingNumber}`}
                        </p>
                      )}

                      <div className="mt-4 flex justify-end">
                        <Link
                          href={`/track-order?order=${encodeURIComponent(ord.orderNumber)}`}
                          className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
                        >
                          {lang === "ms" ? "Lihat butiran & jejak" : "View tracking details"}
                        </Link>
                      </div>
                    </article>
                  ))
                )}
              </div>
            )}

            {activeTab === "addresses" && (
              <div
                id="account-panel-addresses"
                role="tabpanel"
                aria-labelledby="account-tab-addresses"
                className="grid grid-cols-1 gap-6 lg:grid-cols-12"
              >
                <div className="space-y-3 lg:col-span-6">
                  <h2 className="text-[18px] font-semibold text-ink">
                    {lang === "ms" ? "Alamat Tersimpan" : "Saved Addresses"}
                  </h2>
                  {addresses.length === 0 ? (
                    <p className="rounded-[20px] border border-hairline-silver bg-studio-mist p-5 text-[13px] text-slate">
                      {lang === "ms"
                        ? "Belum ada alamat tersimpan. Tambah alamat untuk mempercepatkan checkout."
                        : "No saved addresses yet. Add one to prefill Malaysian checkout details."}
                    </p>
                  ) : (
                    addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="rounded-[20px] border border-hairline-silver bg-studio-mist p-4 text-[13px]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-ink">
                            {addr.label}
                            {addr.isDefault && (
                              <span className="ml-2 rounded-full bg-ink px-2 py-0.5 text-[10px] text-gallery-white">
                                {lang === "ms" ? "Utama" : "Default"}
                              </span>
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            {!addr.isDefault && (
                              <button
                                type="button"
                                onClick={async () => {
                                  setError(null);
                                  setNotice(null);
                                  try {
                                    const res = await fetch("/api/account/addresses", {
                                      method: "PATCH",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ id: addr.id, setDefaultOnly: true }),
                                    });
                                    const data = (await res.json()) as {
                                      ok?: boolean;
                                      addresses?: CustomerAddressRecord[];
                                      error?: string;
                                    };
                                    if (!res.ok || !data.ok) {
                                      setError(data.error || "Unable to update default address.");
                                      return;
                                    }
                                    if (Array.isArray(data.addresses)) {
                                      setAddresses(data.addresses);
                                    }
                                    setNotice(
                                      lang === "ms"
                                        ? "Alamat utama dikemas kini."
                                        : "Default address updated."
                                    );
                                  } catch {
                                    setError(
                                      lang === "ms"
                                        ? "Ralat rangkaian semasa mengemas kini alamat."
                                        : "Network error while updating address."
                                    );
                                  }
                                }}
                                className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[12px] font-medium text-apple-blue hover:underline"
                              >
                                {lang === "ms" ? "Jadikan Utama" : "Set Default"}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteAddress(addr.id)}
                              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[12px] text-slate hover:text-launch-orange"
                            >
                              {lang === "ms" ? "Padam" : "Delete"}
                            </button>
                          </div>
                        </div>
                        <p className="mt-1 font-medium text-ink">{addr.recipientName}</p>
                        <p className="text-slate">{addr.phone}</p>
                        <p className="mt-1 text-slate">
                          {[addr.addressLine1, addr.addressLine2, `${addr.postcode} ${addr.city}`, addr.state]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={handleAddAddress}
                  className="space-y-3 rounded-[24px] border border-hairline-silver bg-studio-mist p-5 sm:p-6 lg:col-span-6"
                >
                  <h2 className="text-[18px] font-semibold text-ink">
                    {lang === "ms" ? "Tambah Alamat Baharu" : "Add New Address"}
                  </h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="addr-label" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Label" : "Label"}
                      </label>
                      <input
                        id="addr-label"
                        type="text"
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                        placeholder="Home / Office"
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-rec" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Nama Penerima *" : "Recipient Name *"}
                      </label>
                      <input
                        id="addr-rec"
                        type="text"
                        required
                        value={addrRecipient}
                        onChange={(e) => setAddrRecipient(e.target.value)}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="addr-phone" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Telefon *" : "Phone *"}
                      </label>
                      <input
                        id="addr-phone"
                        type="tel"
                        required
                        value={addrPhone}
                        onChange={(e) => setAddrPhone(e.target.value)}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="addr-l1" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Alamat Baris 1 *" : "Address Line 1 *"}
                      </label>
                      <input
                        id="addr-l1"
                        type="text"
                        required
                        value={addrLine1}
                        onChange={(e) => setAddrLine1(e.target.value)}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="addr-l2" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Alamat Baris 2" : "Address Line 2"}
                      </label>
                      <input
                        id="addr-l2"
                        type="text"
                        value={addrLine2}
                        onChange={(e) => setAddrLine2(e.target.value)}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-city" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Bandar *" : "City *"}
                      </label>
                      <input
                        id="addr-city"
                        type="text"
                        required
                        value={addrCity}
                        onChange={(e) => setAddrCity(e.target.value)}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div>
                      <label htmlFor="addr-post" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Poskod *" : "Postcode *"}
                      </label>
                      <input
                        id="addr-post"
                        type="text"
                        inputMode="numeric"
                        maxLength={5}
                        required
                        value={addrPostcode}
                        onChange={(e) => setAddrPostcode(e.target.value.replace(/\D/g, ""))}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="addr-state" className="mb-1 block text-[12px] font-medium text-ink">
                        {lang === "ms" ? "Negeri *" : "State *"}
                      </label>
                      <select
                        id="addr-state"
                        required
                        value={addrState}
                        onChange={(e) => setAddrState(e.target.value)}
                        className="min-h-[44px] w-full rounded-[10px] border border-steel bg-gallery-white px-3 text-[14px] text-ink"
                      >
                        <option value="">{lang === "ms" ? "Pilih negeri" : "Select state"}</option>
                        {MALAYSIA_STATES.map((st) => (
                          <option key={st.code} value={st.code}>
                            {lang === "ms" ? st.nameMs : st.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="sm:col-span-2 flex min-h-[44px] items-center gap-2.5 text-[13px] text-ink">
                      <input
                        type="checkbox"
                        checked={addrDefault}
                        onChange={(e) => setAddrDefault(e.target.checked)}
                        className="h-4 w-4 accent-ink"
                      />
                      <span>
                        {lang === "ms" ? "Jadikan alamat utama" : "Set as default address"}
                      </span>
                    </label>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white hover:opacity-85 disabled:opacity-50"
                  >
                    {lang === "ms" ? "Simpan Alamat" : "Save Address"}
                  </button>
                </form>
              </div>
            )}

            {activeTab === "profile" && (
              <form
                onSubmit={handleSaveProfile}
                className="max-w-[560px] space-y-4 rounded-[24px] border border-hairline-silver bg-studio-mist p-6"
              >
                <h2 className="text-[18px] font-semibold text-ink">
                  {lang === "ms" ? "Kemas Kini Profil" : "Update Profile"}
                </h2>
                <div>
                  <label htmlFor="prof-name" className="mb-1 block text-[13px] font-medium text-ink">
                    {lang === "ms" ? "Nama Penuh" : "Full Name"}
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="prof-phone" className="mb-1 block text-[13px] font-medium text-ink">
                    {lang === "ms" ? "Nombor Telefon" : "Phone Number"}
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                  />
                </div>
                <div className="border-t border-hairline-silver pt-4 space-y-3">
                  <p className="text-[13px] font-semibold text-ink">
                    {lang === "ms" ? "Tukar Kata Laluan (Pilihan)" : "Change Password (Optional)"}
                  </p>
                  <div>
                    <label htmlFor="prof-curpw" className="mb-1 block text-[12px] font-medium text-ink">
                      {lang === "ms" ? "Kata Laluan Semasa" : "Current Password"}
                    </label>
                    <input
                      id="prof-curpw"
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[14px] text-ink"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-newpw" className="mb-1 block text-[12px] font-medium text-ink">
                      {lang === "ms" ? "Kata Laluan Baharu" : "New Password"}
                    </label>
                    <input
                      id="prof-newpw"
                      type="password"
                      minLength={8}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[14px] text-ink"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex min-h-[46px] items-center justify-center rounded-full bg-ink px-6 text-[14px] font-medium text-gallery-white hover:bg-ink/85 disabled:opacity-50"
                >
                  {lang === "ms" ? "Simpan Perubahan" : "Save Profile"}
                </button>
              </form>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
