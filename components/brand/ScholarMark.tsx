type MarkTone = "ink" | "ivory";

type Props = {
  /** `ink` reads on paper, `ivory` reads on the dark learning world. */
  tone?: MarkTone;
  size?: number;
  className?: string;
};

const SOURCES: Record<MarkTone, string> = {
  ink: "/brand/scholarmind-mark.svg",
  ivory: "/brand/scholarmind-mark-inverse.svg"
};

/**
 * The ScholarMind mark.
 *
 * Two hand-tuned files rather than one recoloured at runtime: the constellation
 * hairlines need an ink darker than the paper and an ivory lighter than the ink,
 * and neither can be produced from the other by a filter without turning the
 * gold accent muddy.
 *
 * The image is decorative — every place this appears sits next to the wordmark,
 * which carries the accessible name.
 */
export function ScholarMark({ tone = "ink", size = 28, className }: Props) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={SOURCES[tone]}
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={className}
      // Intrinsic size only: CSS is allowed to override it, so a lockup can
      // scale the mark with its type instead of pinning it to pixels.
      style={{ display: "block" }}
    />
  );
}
