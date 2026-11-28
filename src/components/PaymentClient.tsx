"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { useCmsContent } from "@/context/CmsContext";
import { pickText } from "@/data/content";
import { buildWhatsAppUrlWithText } from "@/lib/urlHelpers";
import type {
  PaymentChannelId,
  PaymentPurposeId,
  PaymentQrSlot,
} from "@/data/payment";

export function PaymentClient() {
  const { lang } = useLanguage();
  const cms = useCmsContent();
  const paymentCopy = cms.paymentCopy;
  const paymentQrSlots = cms.paymentQrSlots;
  const tiktokUrl = cms.links.tiktokUrl;
  const whatsappUrl = cms.links.whatsappUrl;
  const [purpose, setPurpose] = useState<PaymentPurposeId>("live");
  const [channel, setChannel] = useState<PaymentChannelId>("maybank");
  const [customerName, setCustomerName] = useState("");
  const [amount, setAmount] = useState("");
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [copiedAccountId, setCopiedAccountId] = useState<PaymentChannelId | null>(null);
  const [accountCopyFailedId, setAccountCopyFailedId] = useState<PaymentChannelId | null>(null);
  const [zoomedSlot, setZoomedSlot] = useState<PaymentQrSlot | null>(null);

  const modalRef = useRef<HTMLDivElement>(null);
  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);
  const copiedNoteTimerRef = useRef<number | null>(null);
  const copiedAccountTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedNoteTimerRef.current !== null) {
        window.clearTimeout(copiedNoteTimerRef.current);
      }
      if (copiedAccountTimerRef.current !== null) {
        window.clearTimeout(copiedAccountTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!zoomedSlot || !modalRef.current) return;

    const modalEl = modalRef.current;
    const focusable = modalEl.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    first?.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setZoomedSlot(null);
        return;
      }
      if (event.key !== "Tab" || focusable.length === 0) return;

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
      lastTriggerRef.current?.focus();
    };
  }, [zoomedSlot]);

  const activePurpose =
    paymentCopy.purposes.find((p) => p.id === purpose) ??
    paymentCopy.purposes[0];
  const activeChannel =
    paymentQrSlots.find((s) => s.id === channel) ?? paymentQrSlots[0];

  const cleanedAmount = amount.trim().replace(/^RM\s*/i, "");

  const receiptMessage =
    lang === "ms"
      ? [
          "Pengesahan Pembayaran Bylianiesa",
          `Jenis bayaran: ${pickText(activePurpose.title, lang)}`,
          `Saluran QR: ${pickText(activeChannel.name, lang)}`,
          cleanedAmount ? `Jumlah: RM${cleanedAmount}` : null,
          customerName.trim()
            ? `Nama / TikTok: ${customerName.trim()}`
            : null,
          "Saya sertakan resit pembayaran untuk semakan admin.",
        ]
          .filter(Boolean)
          .join("\n")
      : [
          "Bylianiesa Payment Confirmation",
          `Payment purpose: ${pickText(activePurpose.title, lang)}`,
          `QR channel: ${pickText(activeChannel.name, lang)}`,
          cleanedAmount ? `Amount: RM${cleanedAmount}` : null,
          customerName.trim()
            ? `Name / TikTok: ${customerName.trim()}`
            : null,
          "I am attaching my payment receipt for admin verification.",
        ]
          .filter(Boolean)
          .join("\n");

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      try {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(helper);
        if (ok) return true;
      } catch {
        // Fall through to visible manual-copy guidance.
      }
      return false;
    }
  };

  const handleCopyNote = async () => {
    setCopyFailed(false);
    if (copiedNoteTimerRef.current !== null) {
      window.clearTimeout(copiedNoteTimerRef.current);
      copiedNoteTimerRef.current = null;
    }
    const ok = await copyTextToClipboard(receiptMessage);
    setCopied(ok);
    setCopyFailed(!ok);
    if (ok) {
      copiedNoteTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copiedNoteTimerRef.current = null;
      }, 3500);
    }
  };

  const handleCopyAccount = async (slotId: PaymentChannelId, number: string) => {
    setAccountCopyFailedId(null);
    if (copiedAccountTimerRef.current !== null) {
      window.clearTimeout(copiedAccountTimerRef.current);
      copiedAccountTimerRef.current = null;
    }
    const ok = await copyTextToClipboard(number);
    if (ok) {
      setCopiedAccountId(slotId);
      copiedAccountTimerRef.current = window.setTimeout(() => {
        setCopiedAccountId(null);
        copiedAccountTimerRef.current = null;
      }, 3500);
    } else {
      setCopiedAccountId(null);
      setAccountCopyFailedId(slotId);
    }
  };

  return (
    <div className="bg-gallery-white">
      <section className="mx-auto max-w-[1160px] px-4 pb-10 pt-12 sm:px-6 sm:pt-16 lg:px-8 lg:pb-14">
        <p className="type-kicker text-ink">
          {pickText(paymentCopy.kicker, lang)}
        </p>
        <h1 className="type-hero mt-3 max-w-[18ch] text-ink">
          {pickText(paymentCopy.heading, lang)}
        </h1>

        <div className="mt-6 max-w-[66ch] rounded-[20px] border border-hairline-silver bg-studio-mist p-5 sm:p-6">
          <p className="text-[12px] font-semibold tracking-[-0.01em] text-launch-orange">
            {pickText(paymentCopy.scopeNoticeTitle, lang)}
          </p>
          <p className="type-feature-copy mt-2 text-ink">
            {pickText(paymentCopy.scopeNoticeBody, lang)}
          </p>
          <div className="mt-2">
            <a
              href={tiktokUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center text-[15px] font-medium tracking-[-0.015em] text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
            >
              {pickText(paymentCopy.shopInsteadCta, lang)}
            </a>
          </div>
        </div>

        <dl className="mt-10 grid grid-cols-1 gap-6 border-t border-hairline-silver pt-8 md:grid-cols-3 md:gap-8">
          {paymentCopy.purposes.map((item) => (
            <div key={item.id}>
              <dt className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
                {pickText(item.title, lang)}
              </dt>
              <dd className="type-body-small mt-1.5 text-slate">
                {pickText(item.description, lang)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="payment-qr-heading"
        className="bg-studio-mist py-12 sm:py-16 lg:py-[90px]"
      >
        <div className="mx-auto max-w-[1160px] px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <h2
              id="payment-qr-heading"
              className="type-section-heading text-ink"
            >
              {pickText(paymentCopy.slotsHeading, lang)}
            </h2>
            <p className="type-body mt-3 text-slate">
              {pickText(paymentCopy.slotsIntro, lang)}
            </p>
            <p className="type-body-small mt-3 max-w-[60ch] text-ink">
              {pickText(paymentCopy.mobileScanTip, lang)}
            </p>
          </div>

          <p aria-live="polite" className="sr-only">
            {copiedAccountId !== null
              ? pickText(paymentCopy.accountCopiedAnnouncement, lang)
              : ""}
          </p>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-8">
            {paymentQrSlots.map((slot) => {
              const whatsappRequestHref = buildWhatsAppUrlWithText(
                whatsappUrl,
                pickText(slot.requestQrMessage, lang)
              );

              return (
                <article
                  key={slot.id}
                  className="flex flex-col justify-between rounded-[28px] bg-gallery-white p-6 sm:p-8"
                >
                  <div>
                    <p className="text-[12px] font-semibold text-launch-orange">
                      {pickText(slot.slotTag, lang)}
                    </p>
                    <h3 className="mt-1.5 text-[24px] font-semibold leading-tight tracking-[-0.015em] text-ink sm:text-[28px]">
                      {pickText(slot.name, lang)}
                    </h3>
                    <p className="type-body-small mt-1.5 text-slate">
                      {pickText(slot.methodNote, lang)}
                    </p>

                    <div className="mt-6">
                      {slot.qrImage ? (
                        <div className="flex aspect-[4/5] w-full items-center justify-center overflow-hidden rounded-[20px] border border-hairline-silver bg-studio-mist p-3 sm:p-4">
                          <img
                            src={slot.qrImage}
                            alt={pickText(slot.qrAlt, lang)}
                            width={slot.qrWidth}
                            height={slot.qrHeight}
                            loading="eager"
                            fetchPriority="high"
                            decoding="async"
                            className="h-full w-full rounded-[10px] object-contain"
                          />
                        </div>
                      ) : (
                        <div className="flex aspect-[4/5] w-full flex-col items-center justify-center rounded-[20px] border border-dashed border-steel bg-studio-mist px-6 py-8 text-center">
                          <p className="text-[17px] font-semibold tracking-[-0.015em] text-ink">
                            {pickText(slot.unavailableTitle, lang)}
                          </p>
                          <p className="type-body-small mt-2.5 max-w-[34ch] text-slate">
                            {pickText(slot.unavailableBody, lang)}
                          </p>
                        </div>
                      )}
                    </div>

                    {(slot.accountHolder ||
                      slot.accountNumber ||
                      slot.channelDetail) && (
                      <dl className="mt-4 space-y-2.5 border-t border-hairline-silver pt-4">
                        {slot.accountHolder && (
                          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                            <dt className="text-[13px] text-slate">
                              {pickText(paymentCopy.accountHolderLabel, lang)}
                            </dt>
                            <dd className="min-w-0 break-words text-right text-[15px] font-semibold text-ink">
                              {slot.accountHolder}
                            </dd>
                          </div>
                        )}
                        {slot.accountNumber ? (
                          <div>
                            <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 sm:gap-3">
                              <dt className="text-[13px] text-slate">
                                {pickText(paymentCopy.accountNumberLabel, lang)}
                              </dt>
                              <dd className="flex flex-wrap items-center gap-2">
                                <span className="tabular-nums text-[15px] font-semibold tracking-[0.02em] text-ink">
                                  {slot.accountNumber}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyAccount(
                                      slot.id,
                                      slot.accountNumber!
                                    )
                                  }
                                  className="inline-flex min-h-[44px] items-center rounded-full border border-steel px-3.5 text-[12px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                                >
                                  {copiedAccountId === slot.id
                                    ? pickText(
                                        paymentCopy.copiedAccountButton,
                                        lang
                                      )
                                    : pickText(
                                        paymentCopy.copyAccountButton,
                                        lang
                                      )}
                                </button>
                              </dd>
                            </div>
                            {accountCopyFailedId === slot.id && (
                              <p
                                role="alert"
                                className="mt-2 text-[13px] font-medium text-launch-orange"
                              >
                                {pickText(paymentCopy.accountCopyFailed, lang)}{" "}
                                <span className="tabular-nums">
                                  {slot.accountNumber}
                                </span>
                              </p>
                            )}
                          </div>
                        ) : slot.channelDetail ? (
                          <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-4 gap-y-1">
                            <dt className="text-[13px] text-slate">
                              {pickText(paymentCopy.channelDetailLabel, lang)}
                            </dt>
                            <dd className="min-w-0 break-words text-right text-[15px] font-semibold text-ink">
                              {pickText(slot.channelDetail, lang)}
                            </dd>
                          </div>
                        ) : null}
                      </dl>
                    )}
                  </div>

                  <div className="mt-6 flex flex-col gap-2.5 border-t border-hairline-silver pt-5">
                    {slot.qrImage ? (
                      <>
                        <div className="flex flex-wrap gap-2.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              lastTriggerRef.current = e.currentTarget;
                              setZoomedSlot(slot);
                            }}
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-steel px-4 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                          >
                            {pickText(paymentCopy.zoomQrButton, lang)}
                          </button>
                          <a
                            href={slot.qrImage}
                            download={slot.downloadFilename}
                            className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full border border-steel px-4 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
                          >
                            {pickText(paymentCopy.downloadQrButton, lang)}
                          </a>
                        </div>
                        <a
                          href="#receipt-confirmation"
                          onClick={() => setChannel(slot.id)}
                          className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
                        >
                          {pickText(paymentCopy.sendReceiptShort, lang)}
                        </a>
                      </>
                    ) : (
                      <a
                        href={whatsappRequestHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] w-full items-center justify-center rounded-full bg-ink px-5 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
                      >
                        {pickText(slot.requestQrLabel, lang)}
                      </a>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section
        id="receipt-confirmation"
        aria-labelledby="receipt-heading"
        className="bg-gallery-white py-14 sm:py-16 lg:py-[90px]"
      >
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:items-start lg:gap-12 lg:px-8">
          <div className="lg:col-span-5">
            <p className="type-kicker text-ink">
              {pickText(paymentCopy.receiptSection.kicker, lang)}
            </p>
            <h2
              id="receipt-heading"
              className="type-section-heading mt-3 text-ink"
            >
              {pickText(paymentCopy.receiptSection.heading, lang)}
            </h2>
            <p className="type-feature-copy mt-4 text-slate">
              {pickText(paymentCopy.receiptSection.intro, lang)}
            </p>

            <ul className="mt-6 space-y-3 border-t border-hairline-silver pt-5">
              {paymentCopy.receiptSection.checklist[lang].map((line, lineIdx) => (
                <li
                  key={`receipt-step-${lineIdx}`}
                  className="flex items-start gap-3 text-[15px] leading-snug text-ink"
                >
                  <span
                    aria-hidden="true"
                    className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ink"
                  />
                  <span>{line}</span>
                </li>
              ))}
            </ul>

            <div className="mt-5">
              <Link
                href="/contact"
                className="inline-flex min-h-[44px] items-center text-[15px] font-medium text-apple-blue underline-offset-4 transition-opacity hover:underline active:opacity-75"
              >
                {pickText(paymentCopy.receiptSection.contactCrossLink, lang)}
              </Link>
            </div>
          </div>

          <div className="rounded-[28px] bg-studio-mist p-6 sm:p-8 lg:col-span-7">
            <h3 className="text-[22px] font-semibold tracking-[-0.015em] text-ink">
              {pickText(paymentCopy.receiptSection.helperHeading, lang)}
            </h3>

            <div className="mt-5 space-y-5">
              <div>
                <p className="mb-2 text-[14px] font-medium text-ink">
                  {pickText(paymentCopy.receiptSection.purposeLabel, lang)}
                </p>
                <div
                  role="group"
                  aria-label={pickText(
                    paymentCopy.receiptSection.purposeLabel,
                    lang
                  )}
                  className="flex flex-wrap gap-2"
                >
                  {paymentCopy.purposes.map((item) => {
                    const isSelected = purpose === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setPurpose(item.id);
                          setCopied(false);
                        }}
                        className={`min-h-[44px] rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                          isSelected
                            ? "bg-ink text-gallery-white active:opacity-85"
                            : "border border-steel bg-gallery-white text-ink hover:bg-control-gray/70 active:bg-control-gray"
                        }`}
                      >
                        {pickText(item.title, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <p className="mb-2 text-[14px] font-medium text-ink">
                  {pickText(paymentCopy.receiptSection.channelLabel, lang)}
                </p>
                <div
                  role="group"
                  aria-label={pickText(
                    paymentCopy.receiptSection.channelLabel,
                    lang
                  )}
                  className="flex flex-wrap gap-2"
                >
                  {paymentQrSlots.map((slot) => {
                    const isSelected = channel === slot.id;
                    return (
                      <button
                        key={slot.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setChannel(slot.id);
                          setCopied(false);
                        }}
                        className={`min-h-[44px] rounded-full px-4 py-2 text-[14px] font-medium transition-colors ${
                          isSelected
                            ? "bg-ink text-gallery-white active:opacity-85"
                            : "border border-steel bg-gallery-white text-ink hover:bg-control-gray/70 active:bg-control-gray"
                        }`}
                      >
                        {pickText(slot.name, lang)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="payment-customer-name"
                    className="mb-1.5 block text-[14px] font-medium text-ink"
                  >
                    {pickText(paymentCopy.receiptSection.nameLabel, lang)}
                  </label>
                  <input
                    id="payment-customer-name"
                    type="text"
                    value={customerName}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setCopied(false);
                    }}
                    placeholder={pickText(
                      paymentCopy.receiptSection.namePlaceholder,
                      lang
                    )}
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                  />
                </div>

                <div>
                  <label
                    htmlFor="payment-amount"
                    className="mb-1.5 block text-[14px] font-medium text-ink"
                  >
                    {pickText(paymentCopy.receiptSection.amountLabel, lang)}
                  </label>
                  <input
                    id="payment-amount"
                    type="text"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => {
                      setAmount(e.target.value);
                      setCopied(false);
                    }}
                    placeholder={pickText(
                      paymentCopy.receiptSection.amountPlaceholder,
                      lang
                    )}
                    className="min-h-[46px] w-full rounded-[10px] border border-steel bg-gallery-white px-4 text-[15px] text-ink placeholder:text-slate"
                  />
                </div>
              </div>

              <pre className="overflow-x-auto whitespace-pre-wrap rounded-[10px] border border-hairline-silver bg-gallery-white p-4 font-sans text-[14px] leading-relaxed text-ink">
                {receiptMessage}
              </pre>

              <div className="flex flex-wrap gap-3">
                <a
                  href={buildWhatsAppUrlWithText(whatsappUrl, receiptMessage)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-full bg-ink px-6 py-2.5 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
                >
                  {pickText(paymentCopy.receiptSection.sendWhatsAppCta, lang)}
                </a>
                <button
                  type="button"
                  onClick={handleCopyNote}
                  className="min-h-[44px] rounded-full border border-steel bg-gallery-white px-5 py-2.5 text-[14px] font-medium text-ink transition-colors hover:bg-control-gray/70 active:bg-control-gray"
                >
                  {copied
                    ? pickText(paymentCopy.receiptSection.copiedNoteCta, lang)
                    : pickText(paymentCopy.receiptSection.copyNoteCta, lang)}
                </button>
              </div>

              <p aria-live="polite" className="sr-only">
                {copied
                  ? pickText(paymentCopy.receiptSection.copiedNoteCta, lang)
                  : ""}
              </p>

              {copyFailed && (
                <p
                  role="alert"
                  className="text-[13px] font-medium text-launch-orange"
                >
                  {pickText(paymentCopy.receiptSection.copyFailed, lang)}
                </p>
              )}
            </div>
          </div>
        </div>
      </section>

      {zoomedSlot && zoomedSlot.qrImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label={pickText(paymentCopy.closeModal, lang)}
            onClick={() => setZoomedSlot(null)}
            className="fixed inset-0 border-0 bg-ink/50 p-0"
          />
          <div
            ref={modalRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-modal-title"
            data-lenis-prevent
            className="relative z-10 max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[28px] bg-gallery-white p-6 sm:p-8"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[12px] font-semibold text-launch-orange">
                  {pickText(zoomedSlot.slotTag, lang)}
                </p>
                <h2
                  id="qr-modal-title"
                  className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.015em] text-ink"
                >
                  {pickText(zoomedSlot.name, lang)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setZoomedSlot(null)}
                aria-label={pickText(paymentCopy.closeModal, lang)}
                className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border border-steel bg-gallery-white text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M4 4L12 12M12 4L4 12"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                  />
                </svg>
              </button>
            </div>

            <div className="mt-5 flex justify-center overflow-hidden rounded-[20px] border border-hairline-silver bg-studio-mist p-3">
              <img
                src={zoomedSlot.qrImage}
                alt={pickText(zoomedSlot.qrAlt, lang)}
                width={zoomedSlot.qrWidth}
                height={zoomedSlot.qrHeight}
                className="block max-h-[65dvh] w-auto max-w-full rounded-[10px] object-contain"
              />
            </div>

            {(zoomedSlot.accountHolder || zoomedSlot.accountNumber) && (
              <div className="mt-4 text-center">
                {zoomedSlot.accountHolder && (
                  <p className="text-[15px] font-semibold text-ink">
                    {zoomedSlot.accountHolder}
                  </p>
                )}
                {zoomedSlot.accountNumber && (
                  <p className="mt-0.5 tabular-nums text-[14px] text-slate">
                    {zoomedSlot.accountNumber}
                  </p>
                )}
              </div>
            )}

            <div className="mt-5 flex flex-wrap gap-3">
              <a
                href={zoomedSlot.qrImage}
                download={zoomedSlot.downloadFilename}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center rounded-full bg-ink px-5 py-2 text-[14px] font-medium text-gallery-white transition-colors hover:bg-ink/85 active:opacity-85"
              >
                {pickText(paymentCopy.downloadQrButton, lang)}
              </a>
              <button
                type="button"
                onClick={() => setZoomedSlot(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-steel px-5 py-2 text-[14px] font-medium text-ink transition-colors hover:bg-studio-mist active:bg-control-gray"
              >
                {pickText(paymentCopy.closeModal, lang)}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
