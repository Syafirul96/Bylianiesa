"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BylianiesaLogo } from "@/components/BylianiesaLogo";
import { useLanguage } from "@/context/LanguageContext";
import { ADMIN_LABELS, adminText } from "./adminLabels";

export function AdminLoginClient({ configured }: { configured: boolean }) {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const copy = ADMIN_LABELS.login;

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!username.trim() || !password) {
      setError(
        lang === "ms"
          ? "Masukkan nama pengguna dan kata laluan."
          : "Enter both username and password."
      );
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
        setError(
          payload.error ||
            (lang === "ms"
              ? "Log masuk tidak berjaya."
              : "Could not sign in.")
        );
        return;
      }

      router.refresh();
    } catch {
      setError(
        lang === "ms"
          ? "Tidak dapat menghubungi pelayan pengesahan."
          : "Could not reach the authentication server."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-studio-mist text-ink">
      <a href="#admin-login-main" className="skip-link">
        {adminText(ADMIN_LABELS.skipToContent, lang)}
      </a>

      <header className="border-b border-hairline-silver bg-gallery-white">
        <div className="mx-auto flex h-14 max-w-[1160px] items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BylianiesaLogo compact />
            <span className="border-l border-hairline-silver pl-3 text-[13px] font-medium text-slate">
              {adminText(ADMIN_LABELS.brandTitle, lang)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLang(lang === "ms" ? "en" : "ms")}
              className="min-h-[44px] rounded-full border border-hairline-silver bg-gallery-white px-3.5 text-[12px] font-medium text-ink transition-colors hover:bg-studio-mist"
            >
              {lang === "ms" ? "EN" : "BM"}
            </button>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-[13px] font-medium text-apple-blue underline-offset-4 hover:underline"
            >
              {adminText(copy.backToSite, lang)}
            </Link>
          </div>
        </div>
      </header>

      <main
        id="admin-login-main"
        tabIndex={-1}
        className="mx-auto flex max-w-[520px] flex-col justify-center px-4 py-14 sm:px-6 sm:py-20"
      >
        <div className="rounded-[28px] border border-hairline-silver bg-gallery-white p-6 sm:p-8">
          <p className="text-[12px] font-semibold text-launch-orange">
            {adminText(copy.kicker, lang)}
          </p>
          <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[30px]">
            {adminText(copy.heading, lang)}
          </h1>
          <p className="mt-2.5 text-[14px] leading-relaxed text-slate">
            {adminText(copy.subtitle, lang)}
          </p>

          {!configured ? (
            <div
              role="alert"
              className="mt-6 rounded-[20px] border border-launch-orange bg-studio-mist p-5"
            >
              <p className="text-[14px] font-semibold text-launch-orange">
                {adminText(copy.notConfiguredTitle, lang)}
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-ink">
                {adminText(copy.notConfiguredBody, lang)}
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
                  {adminText(copy.usernameLabel, lang)}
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
                  {adminText(copy.passwordLabel, lang)}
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
                    {showPassword
                      ? adminText(copy.hidePassword, lang)
                      : adminText(copy.showPassword, lang)}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="mt-2 min-h-[48px] w-full rounded-full bg-pricing-blue px-6 py-3 text-[15px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90 disabled:bg-control-gray disabled:text-disabled-ink"
              >
                {submitting
                  ? adminText(copy.submitBusy, lang)
                  : adminText(copy.submitIdle, lang)}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
