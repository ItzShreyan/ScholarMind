import { ScholarMark } from "./ScholarMark";
import "./brand.css";

type Tone = "ink" | "ivory";
type Size = "sm" | "md" | "lg";

type Props = {
  /** `ink` for paper, `ivory` for the dark learning world. */
  tone?: Tone;
  size?: Size;
  /** The tracked "Learning World" line. Off for tight horizontal chrome. */
  tagline?: boolean;
  className?: string;
};

/**
 * The ScholarMind lockup: mark plus typeset wordmark.
 *
 * Sizing is driven by `font-size` on the root (see `brand.css`), so the mark
 * and both lines of type scale together and the lockup can be dropped into a
 * top bar or an opening title without retuning numbers.
 *
 * It renders a plain span, never a heading and never a link — the caller owns
 * the semantics.
 */
export function ScholarLockup({ tone = "ink", size = "sm", tagline = true, className }: Props) {
  const classes = className ? `sm-lockup ${className}` : "sm-lockup";

  return (
    <span className={classes} data-tone={tone} data-size={size}>
      <ScholarMark tone={tone} size={28} className="sm-lockup__mark" />
      <span className="sm-lockup__text">
        <span className="sm-lockup__name">ScholarMind</span>
        {tagline ? <span className="sm-lockup__tag">Learning World</span> : null}
      </span>
    </span>
  );
}
