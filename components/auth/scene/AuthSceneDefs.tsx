/**
 * Gradients for the gate scene.
 *
 * Every id is suffixed with the scene's `uid` so two scenes on one page can
 * never resolve each other's paint servers.
 *
 * There is deliberately no SVG `filter` here. Blurs are the usual reason an
 * animated SVG drops frames on a school laptop, so every soft edge in this
 * scene is a radial gradient instead — the same look for a fraction of the
 * cost. Nothing glows for decoration: warm light belongs to the doorway, and
 * mint appears only when a verification has genuinely succeeded.
 */
export function GateSceneDefs({ uid }: { uid: string }) {
  return (
    <defs>
      <linearGradient id={`${uid}-steel`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#8fa3ae" />
        <stop offset="22%" stopColor="#5a6f7b" />
        <stop offset="48%" stopColor="#33454f" />
        <stop offset="74%" stopColor="#5f7480" />
        <stop offset="100%" stopColor="#2a3941" />
      </linearGradient>

      <linearGradient id={`${uid}-steel-deep`} x1="0" y1="0" x2="0.2" y2="1">
        <stop offset="0%" stopColor="#31434d" />
        <stop offset="55%" stopColor="#1d2a32" />
        <stop offset="100%" stopColor="#101920" />
      </linearGradient>

      {/* The seal pane: smoked glass, dark enough to read as shut, clear
          enough that the castle behind it is still legible. */}
      <linearGradient id={`${uid}-glass`} x1="0" y1="0" x2="0.18" y2="1">
        <stop offset="0%" stopColor="#0d1a22" stopOpacity="0.66" />
        <stop offset="42%" stopColor="#14262f" stopOpacity="0.4" />
        <stop offset="100%" stopColor="#09131a" stopOpacity="0.7" />
      </linearGradient>

      {/* A single raking highlight across the pane, so it reads as glass. */}
      <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#dfeaf0" stopOpacity="0" />
        <stop offset="40%" stopColor="#dfeaf0" stopOpacity="0.14" />
        <stop offset="52%" stopColor="#fff3d8" stopOpacity="0.06" />
        <stop offset="64%" stopColor="#dfeaf0" stopOpacity="0.13" />
        <stop offset="100%" stopColor="#dfeaf0" stopOpacity="0" />
      </linearGradient>

      <linearGradient id={`${uid}-bronze`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="#f4e2bb" />
        <stop offset="34%" stopColor="#d3a864" />
        <stop offset="70%" stopColor="#8a6031" />
        <stop offset="100%" stopColor="#e8cd99" />
      </linearGradient>

      <radialGradient id={`${uid}-bloom`} cx="50%" cy="56%" r="54%">
        <stop offset="0%" stopColor="#fff6e0" stopOpacity="0.98" />
        <stop offset="30%" stopColor="#f0d6a4" stopOpacity="0.82" />
        <stop offset="64%" stopColor="#d3a864" stopOpacity="0.42" />
        <stop offset="100%" stopColor="#d3a864" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={`${uid}-mint`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#c6ecdb" stopOpacity="0.92" />
        <stop offset="44%" stopColor="#8fc2ac" stopOpacity="0.44" />
        <stop offset="100%" stopColor="#8fc2ac" stopOpacity="0" />
      </radialGradient>

      <radialGradient id={`${uid}-ember`} cx="50%" cy="62%" r="58%">
        <stop offset="0%" stopColor="#d3a864" stopOpacity="0.34" />
        <stop offset="55%" stopColor="#d3a864" stopOpacity="0.1" />
        <stop offset="100%" stopColor="#d3a864" stopOpacity="0" />
      </radialGradient>

      <linearGradient id={`${uid}-paper`} x1="0" y1="0" x2="0.3" y2="1">
        <stop offset="0%" stopColor="#faf8f3" />
        <stop offset="62%" stopColor="#efe8da" />
        <stop offset="100%" stopColor="#d8cfbe" />
      </linearGradient>

      <radialGradient id={`${uid}-paper-glow`} cx="50%" cy="50%" r="50%">
        <stop offset="0%" stopColor="#e9ce9a" stopOpacity="0.5" />
        <stop offset="100%" stopColor="#e9ce9a" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}
/**
 * The ScholarMind starburst: tapered rays around a bright core.
 *
 * The same idea as the brand mark's gold planet, drawn as geometry so it can
 * ignite and turn without loading a raster asset.
 */
export function Starburst({
  cx,
  cy,
  radius,
  rayCount = 12,
  fill = "#fff3d8",
  opacity = 1,
  rotation = 0
}: {
  cx: number;
  cy: number;
  radius: number;
  rayCount?: number;
  fill?: string;
  opacity?: number;
  rotation?: number;
}) {
  const rays = Array.from({ length: rayCount }, (_unused, index) => {
    const angle = (index / rayCount) * 360 + rotation;
    const long = index % 2 === 0 ? radius : radius * 0.58;
    return (
      <rect
        key={index}
        x={-1.5}
        y={-(radius * 0.15)}
        width={3}
        height={long}
        rx={1.5}
        fill={fill}
        transform={`rotate(${angle})`}
      />
    );
  });

  return (
    <g transform={`translate(${cx} ${cy})`} opacity={opacity}>
      {rays}
      <circle r={radius * 0.2} fill={fill} />
    </g>
  );
}
