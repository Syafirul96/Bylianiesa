interface BylianiesaLogoProps {
  compact?: boolean;
}

export function BylianiesaLogo({ compact = false }: BylianiesaLogoProps) {
  return (
    <span className="inline-flex items-center gap-2 text-ink select-none">
      <svg
        width={compact ? 19 : 23}
        height={compact ? 23 : 28}
        viewBox="7.2 5.4 17.6 21.2"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M18.15 15.6H12.2V6.5H18.15C20.66 6.5 22.7 8.54 22.7 11.05C22.7 13.56 20.66 15.6 18.15 15.6ZM12.2 15.6H18.15C21.22 15.6 23.7 17.82 23.7 20.55C23.7 23.28 21.22 25.5 18.15 25.5H12.2V15.6Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
        <circle cx="8.65" cy="25.25" r="1.2" fill="currentColor" />
      </svg>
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
