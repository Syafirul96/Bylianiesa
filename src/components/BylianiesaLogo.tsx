interface BylianiesaLogoProps {
  compact?: boolean;
}

export function BylianiesaLogo({ compact = false }: BylianiesaLogoProps) {
  return (
    <span className="inline-flex items-center gap-1.5 text-ink select-none">
      <img
        src="/images/brand/bylianiesa-mark.svg"
        alt=""
        aria-hidden="true"
        width={compact ? 38 : 48}
        height={compact ? 27 : 34}
        decoding="async"
        className="block shrink-0 translate-y-[0.5px]"
      />
      <span
        className="whitespace-nowrap font-semibold tracking-[0.012em] text-ink"
        style={{
          fontFamily: "var(--font-display)",
          fontSize: compact ? "1.0625rem" : "1.1875rem",
          lineHeight: 1.21,
        }}
      >
        Bylianiesa
      </span>
    </span>
  );
}
