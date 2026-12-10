type LogoVariant = "icon" | "full" | "inline";
type LogoTone = "ivory" | "ink";

type LogoProps = {
  /** Height of the mark in pixels. The wordmark scales from it. */
  size?: number;
  variant?: LogoVariant;
  /** `ivory` on the dark learning world, `ink` on warm paper. */
  tone?: LogoTone;
  className?: string;
};

/**
 * ScholarMind's mark and lockup.
 *
 * The artwork is the orbital mark on its own — no plate, no card, no rounding —
 * because the mark is a drawing of a world rather than an app icon. That also
 * means it cannot be recoloured at runtime without turning the gold planet
 * muddy, so there are two files: an ink tone for paper and an ivory tone for
 * the dark learning world.
 *
 * The wordmark is typeset, not baked into the SVG: it inherits the display
 * face, stays selectable, and follows the type scale of whatever chrome it sits
 * in. The mark itself is decorative in every variant — each call site already
 * carries the name as text or on its link — so it is hidden from assistive
 * technology to avoid announcing "ScholarMind" twice.
 */
const MARK_SRC: Record<LogoTone, string> = {
  ivory: "/brand/scholarmind-mark-inverse.svg",
  ink: "/brand/scholarmind-mark.svg"
};

const WORD_COLOR: Record<LogoTone, string> = {
  ivory: "#f3f1e4",
  ink: "#0d141f"
};

const TAG_COLOR: Record<LogoTone, string> = {
  ivory: "#d3a864",
  ink: "#9c6c34"
};

export function Logo({ size = 32, variant = "icon", tone = "ivory", className = "" }: LogoProps) {
  const mark = (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={MARK_SRC[tone]}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ display: "block", flex: "none", width: size, height: size }}
    />
  );

  if (variant === "icon") {
    return <span className={`inline-flex items-center ${className}`}>{mark}</span>;
  }

  const wordmark = (
    <span style={{ display: "flex", flexDirection: "column", gap: size * 0.16, minWidth: 0 }}>
      <span
        style={{
          fontFamily: "var(--font-display), Manrope, system-ui, sans-serif",
          fontSize: Math.round(size * 0.52),
          fontWeight: 600,
          letterSpacing: "-0.028em",
          lineHeight: 1,
          color: WORD_COLOR[tone],
          whiteSpace: "nowrap"
        }}
      >
        ScholarMind
      </span>
      <span
        style={{
          fontFamily: "var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace)",
          fontSize: Math.max(7, Math.round(size * 0.185)),
          fontWeight: 500,
          letterSpacing: "0.26em",
          textTransform: "uppercase",
          lineHeight: 1,
          color: TAG_COLOR[tone],
          whiteSpace: "nowrap"
        }}
      >
        Learning World
      </span>
    </span>
  );

  return (
    <span
      className={`inline-flex items-center ${className}`}
      style={{ gap: Math.round(size * 0.34) }}
    >
      {mark}
      {wordmark}
    </span>
  );
}
