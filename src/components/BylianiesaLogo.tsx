interface BylianiesaLogoProps {
  compact?: boolean;
}

export function BylianiesaLogo({ compact = false }: BylianiesaLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 text-ink select-none">
      <img
        src="/images/brand/bylianiesa-mark.svg"
        alt=""
        aria-hidden="true"
        width={compact ? 36 : 46}
        height={compact ? 25 : 32}
        decoding="async"
        className="block shrink-0"
      />
      <span
        className="font-semibold tracking-[0.012em] text-ink"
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
