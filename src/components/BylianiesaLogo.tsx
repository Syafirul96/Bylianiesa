interface BylianiesaLogoProps {
  compact?: boolean;
}

export function BylianiesaLogo({ compact = false }: BylianiesaLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 text-ink select-none">
      <img
        src="/images/brand/bylianiesa-mark.png"
        alt=""
        aria-hidden="true"
        width={compact ? 32 : 40}
        height={compact ? 24 : 30}
        decoding="async"
        className="block shrink-0 object-contain"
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
