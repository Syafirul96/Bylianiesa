interface BylianiesaLogoProps {
  compact?: boolean;
}

export function BylianiesaLogo({ compact = false }: BylianiesaLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 text-ink select-none">
      {/* Option A: single continuous-thread B monogram evoking handmade craft stitching */}
      <svg
        width={compact ? 24 : 28}
        height={compact ? 24 : 28}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M10.5 6.5V25.5M10.5 6.5H17.2C20.2 6.5 22.3 8.1 22.3 10.6C22.3 12.9 20.4 14.7 17.5 15.1C14.8 15.4 12.6 15.3 10.5 15.3M16.6 15.2C20.5 15.4 23.2 17.4 23.2 20.5C23.2 23.5 20.7 25.5 17.2 25.5H10.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="8.2" cy="25.5" r="1.25" fill="currentColor" />
      </svg>
      <span
        className="font-semibold tracking-[-0.025em] text-ink"
        style={{
          fontFamily: "var(--font-display)",
          fontSize: compact ? "1.0625rem" : "1.1875rem",
          lineHeight: 1.1,
        }}
      >
        Bylianiesa
      </span>
    </span>
  );
}
