"use client";

import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export type ButtonVariant = "primary" | "dark" | "secondary" | "ghost" | "danger";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-pricing-blue text-gallery-white hover:bg-apple-blue active:opacity-90 disabled:bg-control-gray disabled:text-disabled-ink",
  dark:
    "bg-ink text-gallery-white hover:opacity-90 active:opacity-80 disabled:bg-control-gray disabled:text-disabled-ink",
  secondary:
    "border border-hairline-silver bg-gallery-white text-ink hover:bg-studio-mist active:bg-control-gray disabled:bg-control-gray disabled:text-disabled-ink",
  ghost:
    "bg-transparent text-ink hover:bg-studio-mist active:bg-control-gray disabled:text-disabled-ink",
  danger:
    "border border-launch-orange/40 bg-gallery-white text-launch-orange hover:bg-launch-orange/10 active:bg-launch-orange/15 disabled:bg-control-gray disabled:text-disabled-ink",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  compact?: boolean;
}

export function Button({
  variant = "primary",
  compact = false,
  className = "",
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors min-h-[44px] ${
        compact ? "px-4 py-2 text-[13px]" : "px-5 py-2.5 text-[14px]"
      } ${BUTTON_VARIANTS[variant]} ${className}`}
      {...rest}
    />
  );
}

export interface SurfaceCardProps {
  children: ReactNode;
  tone?: "white" | "mist" | "frost";
  padded?: boolean;
  className?: string;
}

const SURFACE_TONES = {
  white: "bg-gallery-white border border-hairline-silver/70",
  mist: "bg-studio-mist border border-hairline-silver/60",
  frost: "bg-paper-frost border border-hairline-silver/70",
} as const;

export function SurfaceCard({
  children,
  tone = "white",
  padded = true,
  className = "",
}: SurfaceCardProps) {
  return (
    <div
      className={`rounded-[28px] ${SURFACE_TONES[tone]} ${
        padded ? "p-6 sm:p-7" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export function TextInput({
  className = "",
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full min-h-[44px] rounded-[14px] border border-steel/60 bg-gallery-white px-4 py-2.5 text-[14px] text-ink placeholder:text-slate transition-colors focus:border-apple-blue disabled:bg-control-gray disabled:text-disabled-ink ${className}`}
      {...rest}
    />
  );
}

export function SelectInput({
  className = "",
  ...rest
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`w-full min-h-[44px] rounded-[14px] border border-steel/60 bg-gallery-white px-4 py-2.5 text-[14px] text-ink transition-colors focus:border-apple-blue disabled:bg-control-gray disabled:text-disabled-ink ${className}`}
      {...rest}
    />
  );
}

export function TextAreaInput({
  className = "",
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full min-h-[96px] rounded-[14px] border border-steel/60 bg-gallery-white px-4 py-3 text-[14px] text-ink placeholder:text-slate transition-colors focus:border-apple-blue disabled:bg-control-gray disabled:text-disabled-ink ${className}`}
      {...rest}
    />
  );
}

/**
 * Bare launch/promotional marker following DESIGN.md ("Leave it as plain text with no pill background or border").
 */
export function LaunchLabel({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-block text-[12px] font-semibold leading-[1.33] tracking-[-0.12px] text-launch-orange ${className}`}
    >
      {children}
    </span>
  );
}

export type AlertTone = "info" | "success" | "warning" | "error";

const ALERT_STYLES: Record<AlertTone, string> = {
  info: "border-hairline-silver bg-studio-mist text-ink",
  success: "border-apple-blue/35 bg-paper-frost text-ink",
  warning: "border-launch-orange/45 bg-paper-frost text-ink",
  error: "border-launch-orange/60 bg-gallery-white text-launch-orange",
};

export function InlineAlert({
  tone = "info",
  title,
  children,
  className = "",
}: {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const role = tone === "error" || tone === "warning" ? "alert" : "status";
  return (
    <div
      role={role}
      className={`rounded-[20px] border px-4 py-3.5 text-[14px] leading-relaxed ${ALERT_STYLES[tone]} ${className}`}
    >
      {title ? <p className="font-semibold text-ink mb-1">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
  className = "",
}: {
  title: string;
  description: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[28px] border border-hairline-silver/70 bg-studio-mist px-6 py-10 text-center ${className}`}
    >
      <p className="text-[17px] font-semibold text-ink">{title}</p>
      <p className="mt-2 mx-auto max-w-[460px] text-[14px] text-slate leading-relaxed">
        {description}
      </p>
      {action ? <div className="mt-5 flex justify-center">{action}</div> : null}
    </div>
  );
}

export function LoadingSkeleton({
  rows = 3,
  label = "Loading content...",
  className = "",
}: {
  rows?: number;
  label?: string;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className={`space-y-3 ${className}`}
    >
      <span className="sr-only">{label}</span>
      {Array.from({ length: Math.max(1, rows) }).map((_, idx) => (
        <div
          key={idx}
          className="h-12 rounded-[16px] bg-studio-mist border border-hairline-silver/50 animate-pulse"
        />
      ))}
    </div>
  );
}

/**
 * Standardized WhatsApp customer-service-only CTA button.
 * English source default is "Contact Customer Service" (Malay: "Hubungi Khidmat Pelanggan") and never acts as an ordering channel.
 */
export interface WhatsAppSupportLinkProps
  extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  variant?: "primary" | "secondary" | "link";
  label?: string;
}

export function WhatsAppSupportLink({
  href,
  variant = "secondary",
  label = "Contact Customer Service",
  className = "",
  ...rest
}: WhatsAppSupportLinkProps) {
  const styles =
    variant === "primary"
      ? "inline-flex items-center justify-center gap-2 rounded-full bg-pricing-blue px-5 py-2.5 text-[14px] font-medium text-gallery-white min-h-[44px] hover:bg-apple-blue transition-colors"
      : variant === "link"
        ? "inline-flex items-center gap-1.5 text-[14px] font-medium text-apple-blue hover:underline min-h-[44px]"
        : "inline-flex items-center justify-center gap-2 rounded-full border border-hairline-silver bg-gallery-white px-5 py-2.5 text-[14px] font-medium text-ink min-h-[44px] hover:bg-studio-mist transition-colors";

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`${styles} ${className}`}
      {...rest}
    >
      {label}
    </a>
  );
}
