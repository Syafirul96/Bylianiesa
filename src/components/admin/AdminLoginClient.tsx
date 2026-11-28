"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BylianiesaLogo } from "@/components/BylianiesaLogo";
import { ADMIN_LABELS } from "./adminLabels";

export function AdminLoginClient({ configured }: { configured: boolean }) {
  const router = useRouter();
  const copy = ADMIN_LABELS.login;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.lang = "ms";
  }, []);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError("Masukkan nama pengguna dan kata laluan.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
      };

      if (!response.ok || !payload.ok) {
        setError(payload.error || "Log masuk tidak berjaya.");
        return;
      }

      router.refresh();
    } catch {
      setError("Tidak dapat menghubungi pelayan pengesahan.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-studio-mist text-ink">
      <a href="#admin-login-main" className="skip-link">
        {ADMIN_LABELS.skipToContent}
      </a>

      <header className="border-b border-hairline-silver bg-gallery-white">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <BylianiesaLogo compact />
            <span className="hidden border-l border-hairline-silver pl-3 text-[13px] font-medium text-slate sm:inline">
              {ADMIN_LABELS.brandTitle}
            </span>
          </div>

          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center rounded-full px-3 text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
          >
            {copy.backToSite}
          </Link>
        </div>
      </header>

      <main
        id="admin-login-main"
        tabIndex={-1}
        className="mx-auto flex max-w-[520px] flex-col justify-center px-4 py-14 sm:px-6 sm:py-20"
      >
        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6 sm:p-8">
          <p className="text-[12px] font-semibold text-launch-orange">
            {copy.kicker}
          </p>
          <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[30px]">
            {copy.heading}
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-slate">
            {copy.subtitle}
          </p>

          {!configured ? (
            <div
              role="alert"
              className="mt-6 rounded-[20px] border border-launch-orange bg-studio-mist p-5"
            >
              <p className="text-[14px] font-semibold text-launch-orange">
                {copy.notConfiguredTitle}
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-ink">
                {copy.notConfiguredBody}
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded-[10px] border border-launch-orange bg-studio-mist p-3.5 text-[14px] font-medium text-launch-orange"
                >
                  {error}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-username"
                  className="mb-1.5 block text-[14px] font-medium text-ink"
                >
                  {copy.usernameLabel}
                </label>
                <input
                  id="admin-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink"
                />
              </div>

              <div>
                <label
                  htmlFor="admin-password"
                  className="mb-1.5 block text-[14px] font-medium text-ink"
                >
                  {copy.passwordLabel}
                </label>
                <div className="relative flex items-center">
                  <input
                    id="admin-password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white pl-4 pr-24 text-[15px] text-ink"
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-1.5 inline-flex min-h-[44px] items-center rounded-[10px] px-3 text-[13px] font-medium text-apple-blue hover:bg-studio-mist"
                  >
                    {showPassword ? copy.hidePassword : copy.showPassword}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 min-h-[48px] w-full rounded-full bg-pricing-blue px-6 py-3 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 disabled:bg-control-gray disabled:text-disabled-ink"
              >
                {submitting ? copy.submitBusy : copy.submitIdle}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
