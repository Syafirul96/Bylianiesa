"use client";

import { Suspense, useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { getCustomerSupportLabel } from "@/lib/i18n";
import { pickText } from "@/data/content";
import { buildWhatsAppUrlWithText, isExternalHttpUrl } from "@/lib/urlHelpers";

type TopicKey = "custom" | "bulk" | "diy" | "other";

function isValidTopic(val: string | null): val is TopicKey {
  return val === "custom" || val === "bulk" || val === "diy" || val === "other";
}

function ContactQuerySync({
  onSync,
}: {
  onSync: (product: string | null, topic: TopicKey | null) => void;
}) {
  const searchParams = useSearchParams();
  const productParam = searchParams.get("product");
  const topicParam = searchParams.get("topic");

  useEffect(() => {
    onSync(productParam, isValidTopic(topicParam) ? topicParam : null);
  }, [onSync, productParam, topicParam]);

  return null;
}

type FormErrorKey = "nameRequired" | "contactRequired" | "messageRequired";

interface FormErrors {
  name?: FormErrorKey;
  contact?: FormErrorKey;
  message?: FormErrorKey;
}

export function ContactClient() {
  const { lang } = useLanguage();

  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [topic, setTopic] = useState<TopicKey>("custom");
  const [product, setProduct] = useState("");
  const [quantity, setQuantity] = useState("");
  const [message, setMessage] = useState("");

  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [formattedBrief, setFormattedBrief] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const errorSummaryRef = useRef<HTMLDivElement>(null);
  const submitTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const cms = useCmsContent();
  const whatsappUrl = cms.links.whatsappUrl;
  const copy = cms.siteCopy.contactPage;
  const formCopy = copy.form;

  const handleQuerySync = useCallback(
    (prefilledProduct: string | null, prefilledTopic: TopicKey | null) => {
      if (prefilledProduct) {
        setProduct(prefilledProduct);
      }
      if (prefilledTopic) {
        setTopic(prefilledTopic);
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (submitTimerRef.current !== null) {
        window.clearTimeout(submitTimerRef.current);
      }
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (name.trim().length < 2) {
      next.name = "nameRequired";
    }
    const trimmedContact = contact.trim();
    const looksLikeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedContact);
    const looksLikePhone = /[0-9]{8,}/.test(trimmedContact.replace(/\D/g, ""));
    if (!looksLikeEmail && !looksLikePhone) {
      next.contact = "contactRequired";
    }
    if (message.trim().length < 10) {
      next.message = "messageRequired";
    }
    return next;
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const validationErrors = validate();
    setErrors(validationErrors);

    if (Object.keys(validationErrors).length > 0) {
      window.requestAnimationFrame(() => {
        if (validationErrors.name) {
          document.getElementById("contact-name")?.focus();
        } else if (validationErrors.contact) {
          document.getElementById("contact-channel")?.focus();
        } else if (validationErrors.message) {
          document.getElementById("contact-message")?.focus();
        } else {
          errorSummaryRef.current?.focus();
        }
      });
      return;
    }

    setSubmitting(true);
    setCopied(false);
    setCopyFailed(false);

    const topicLabel = pickText(formCopy.topics[topic], lang);
    const lines =
      lang === "ms"
        ? [
            "Khidmat Pelanggan Bylianiesa",
            `Nama: ${name.trim()}`,
            `Hubungi: ${contact.trim()}`,
            `Kategori: ${topicLabel}`,
            product.trim() ? `Produk: ${product.trim()}` : null,
            quantity.trim() ? `No. Pesanan: ${quantity.trim()}` : null,
            `Butiran: ${message.trim()}`,
          ].filter(Boolean)
        : [
            "Bylianiesa Customer Service",
            `Name: ${name.trim()}`,
            `Contact: ${contact.trim()}`,
            `Topic: ${topicLabel}`,
            product.trim() ? `Product: ${product.trim()}` : null,
            quantity.trim() ? `Order Number: ${quantity.trim()}` : null,
            `Details: ${message.trim()}`,
          ].filter(Boolean);

    if (submitTimerRef.current !== null) {
      window.clearTimeout(submitTimerRef.current);
    }
    submitTimerRef.current = window.setTimeout(() => {
      setFormattedBrief(lines.join("\n"));
      setSubmitting(false);
      submitTimerRef.current = null;
    }, 180);
  };

  const handleCopyBrief = async () => {
    if (!formattedBrief) return;
    setCopyFailed(false);
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    const scheduleCopiedReset = () => {
      copiedTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedTimerRef.current = null;
      }, 3500);
    };
    try {
      await navigator.clipboard.writeText(formattedBrief);
      setCopied(true);
      scheduleCopiedReset();
    } catch {
      try {
        const helper = document.createElement("textarea");
        helper.value = formattedBrief;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (ok) {
          setCopied(true);
          scheduleCopiedReset();
          return;
        }
      } catch {
        // Fall through to visible manual-copy guidance.
      }
      setCopied(false);
      setCopyFailed(true);
    }
  };

  const handleReset = () => {
    if (copiedTimerRef.current !== null) {
      window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = null;
    }
    setFormattedBrief(null);
    setCopied(false);
    setCopyFailed(false);
    setErrors({});
    setName("");
    setContact("");
    setProduct("");
    setQuantity("");
    setMessage("");
  };

  const resolvedErrors = {
    name: errors.name ? pickText(formCopy.errors[errors.name], lang) : undefined,
    contact: errors.contact
      ? pickText(formCopy.errors[errors.contact], lang)
      : undefined,
    message: errors.message
      ? pickText(formCopy.errors[errors.message], lang)
      : undefined,
  };
  const errorList = Object.values(resolvedErrors).filter(Boolean) as string[];

  return (
    <div className="bg-gallery-white">
      <Suspense fallback={null}>
        <ContactQuerySync onSync={handleQuerySync} />
      </Suspense>
      <section className="mx-auto max-w-[1160px] px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-12">
        <p className="type-kicker text-ink">{pickText(copy.kicker, lang)}</p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {pickText(copy.heading, lang)}
        </h1>
        <p className="type-body mt-4 max-w-[58ch] text-slate">
          {pickText(copy.intro, lang)}
        </p>
      </section>

      <section className="bg-studio-mist py-10 sm:py-14 lg:py-16">
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
          <aside className="space-y-4 lg:col-span-5">
            <h2 className="text-[22px] font-semibold tracking-[-0.015em] text-ink">
              {pickText(copy.channelsHeading, lang)}
            </h2>

            <div className="space-y-4">
              {copy.channels.map((channel) => (
                <div
                  key={channel.id}
                  className="rounded-[28px] bg-gallery-white p-5 sm:p-6"
                >
                  <p className="text-[12px] font-semibold text-launch-orange">
                    {pickText(channel.label, lang)}
                  </p>
                  <p className="mt-1.5 text-[17px] font-semibold text-ink">
                    {pickText(channel.value, lang)}
                  </p>
                  <p className="type-body-small mt-1.5 text-slate">
                    {pickText(channel.note, lang)}
                  </p>
                  {channel.href && channel.actionLabel && (
                    <div className="mt-3.5">
                      {isExternalHttpUrl(channel.href) || channel.href.startsWith("/go/") ? (
                        <a
                          href={channel.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={
                            channel.primary
                              ? "inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                              : "inline-flex min-h-[44px] items-center rounded-full border border-steel px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                          }
                        >
                          {channel.id === "whatsapp"
                            ? getCustomerSupportLabel(lang)
                            : pickText(channel.actionLabel, lang)}
                        </a>
                      ) : (
                        <Link
                          href={channel.href}
                          className={
                            channel.primary
                              ? "inline-flex min-h-[44px] items-center rounded-full bg-pricing-blue px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-90"
                              : "inline-flex min-h-[44px] items-center rounded-full border border-steel px-4 py-2 text-[13px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                          }
                        >
                          {pickText(channel.actionLabel, lang)}
                        </Link>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="flex flex-col items-start gap-1 pt-2">
              <Link
                href="/products"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {lang === "ms"
                  ? "Lihat galeri produk"
                  : "Browse product gallery"}
              </Link>
              <Link
                href="/payment"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {lang === "ms"
                  ? "Maklumat pembayaran Bayarcash"
                  : "Bayarcash payment information"}
              </Link>
            </div>
          </aside>

          <div className="rounded-[28px] bg-gallery-white p-6 sm:p-8 lg:col-span-7 lg:p-10">
            <h2 className="text-[24px] font-semibold tracking-[-0.015em] text-ink">
              {pickText(formCopy.heading, lang)}
            </h2>

            {formattedBrief ? (
              <div className="mt-6 space-y-5" aria-live="polite">
                <div className="rounded-[10px] border border-hairline-silver bg-studio-mist p-5">
                  <p className="text-[16px] font-semibold text-ink">
                    {pickText(formCopy.successTitle, lang)}
                  </p>
                  <p className="type-body-small mt-2 text-slate">
                    {pickText(formCopy.successBody, lang)}
                  </p>
                </div>

                <pre className="overflow-x-auto whitespace-pre-wrap rounded-[10px] border border-hairline-silver bg-paper-frost p-5 font-sans text-[14px] leading-relaxed text-ink">
                  {formattedBrief}
                </pre>

                <div className="flex flex-wrap gap-3">
                  <a
                    href={buildWhatsAppUrlWithText(whatsappUrl, formattedBrief)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-pricing-blue px-6 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-apple-blue active:opacity-85"
                  >
                    {getCustomerSupportLabel(lang)}
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyBrief}
                    className="min-h-[44px] rounded-full border border-steel px-5 py-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                  >
                    {copied
                      ? pickText(formCopy.copiedBrief, lang)
                      : pickText(formCopy.copyBrief, lang)}
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="min-h-[44px] rounded-full border border-steel px-5 py-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                  >
                    {pickText(formCopy.sendAnother, lang)}
                  </button>
                </div>

                <p aria-live="polite" className="sr-only">
                  {copied ? pickText(formCopy.copiedBrief, lang) : ""}
                </p>

                {copyFailed && (
                  <p
                    role="alert"
                    className="text-[13px] font-medium text-launch-orange"
                  >
                    {pickText(formCopy.copyFailed, lang)}
                  </p>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                noValidate
                className="mt-6 space-y-5"
              >
                {errorList.length > 0 && (
                  <div
                    ref={errorSummaryRef}
                    role="alert"
                    tabIndex={-1}
                    className="rounded-[10px] border border-launch-orange bg-studio-mist p-4 text-[14px] text-ink"
                  >
                    <p className="font-semibold text-launch-orange">
                      {pickText(formCopy.errors.summaryPrefix, lang)}
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-ink">
                      {errorList.map((err) => (
                        <li key={err}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-name"
                      className="mb-1.5 block text-[14px] font-medium text-ink"
                    >
                      {pickText(formCopy.nameLabel, lang)}
                    </label>
                    <input
                      id="contact-name"
                      name="name"
                      type="text"
                      autoComplete="name"
                      required
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (errors.name) {
                          setErrors((prev) => ({ ...prev, name: undefined }));
                        }
                      }}
                      aria-invalid={Boolean(errors.name)}
                      aria-describedby={
                        errors.name ? "contact-name-error" : undefined
                      }
                      placeholder={pickText(formCopy.namePlaceholder, lang)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                    />
                    {resolvedErrors.name && (
                      <p
                        id="contact-name-error"
                        className="mt-1.5 text-[13px] font-medium text-launch-orange"
                      >
                        {resolvedErrors.name}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="contact-channel"
                      className="mb-1.5 block text-[14px] font-medium text-ink"
                    >
                      {pickText(formCopy.contactLabel, lang)}
                    </label>
                    <input
                      id="contact-channel"
                      name="contact"
                      type="text"
                      required
                      value={contact}
                      onChange={(e) => {
                        setContact(e.target.value);
                        if (errors.contact) {
                          setErrors((prev) => ({
                            ...prev,
                            contact: undefined,
                          }));
                        }
                      }}
                      aria-invalid={Boolean(errors.contact)}
                      aria-describedby={
                        errors.contact ? "contact-channel-error" : undefined
                      }
                      placeholder={pickText(formCopy.contactPlaceholder, lang)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                    />
                    {resolvedErrors.contact && (
                      <p
                        id="contact-channel-error"
                        className="mt-1.5 text-[13px] font-medium text-launch-orange"
                      >
                        {resolvedErrors.contact}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-topic"
                    className="mb-1.5 block text-[14px] font-medium text-ink"
                  >
                    {pickText(formCopy.topicLabel, lang)}
                  </label>
                  <div className="relative">
                    <select
                      id="contact-topic"
                      name="topic"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value as TopicKey)}
                      className="min-h-[46px] w-full appearance-none rounded-[10px] border border-steel bg-gallery-white pl-4 pr-11 text-[15px] text-ink"
                    >
                      {(Object.keys(formCopy.topics) as TopicKey[]).map((key) => (
                        <option key={key} value={key}>
                          {pickText(formCopy.topics[key], lang)}
                        </option>
                      ))}
                    </select>
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 16 16"
                      fill="none"
                      aria-hidden="true"
                      className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate"
                    >
                      <path
                        d="M4 6L8 10L12 6"
                        stroke="currentColor"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="contact-product"
                      className="mb-1.5 block text-[14px] font-medium text-ink"
                    >
                      {pickText(formCopy.productLabel, lang)}
                    </label>
                    <input
                      id="contact-product"
                      name="product"
                      type="text"
                      value={product}
                      onChange={(e) => setProduct(e.target.value)}
                      placeholder={pickText(formCopy.productPlaceholder, lang)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="contact-quantity"
                      className="mb-1.5 block text-[14px] font-medium text-ink"
                    >
                      {pickText(formCopy.quantityLabel, lang)}
                    </label>
                    <input
                      id="contact-quantity"
                      name="quantity"
                      type="text"
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder={pickText(formCopy.quantityPlaceholder, lang)}
                      className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="contact-message"
                    className="mb-1.5 block text-[14px] font-medium text-ink"
                  >
                    {pickText(formCopy.messageLabel, lang)}
                  </label>
                  <textarea
                    id="contact-message"
                    name="message"
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (errors.message) {
                        setErrors((prev) => ({ ...prev, message: undefined }));
                      }
                    }}
                    aria-invalid={Boolean(errors.message)}
                    aria-describedby={
                      errors.message ? "contact-message-error" : undefined
                    }
                    placeholder={pickText(formCopy.messagePlaceholder, lang)}
                    className="w-full rounded-[10px] border border-steel bg-gallery-white p-4 text-[15px] text-ink placeholder:text-slate"
                  />
                  {resolvedErrors.message && (
                    <p
                      id="contact-message-error"
                      className="mt-1.5 text-[13px] font-medium text-launch-orange"
                    >
                      {resolvedErrors.message}
                    </p>
                  )}
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="min-h-[48px] w-full rounded-full bg-ink px-6 py-3 text-[15px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85 disabled:bg-control-gray disabled:text-disabled-ink sm:w-auto"
                  >
                    {submitting
                      ? pickText(formCopy.submitBusy, lang)
                      : pickText(formCopy.submitIdle, lang)}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
