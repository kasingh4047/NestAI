/**
 * Flat-style room illustrations in the NestAI mockup style.
 * Used for project covers, concept previews (mock mode) and empty states until real photos /
 * AI-generated images are available. Colours can be driven by a design palette.
 */
const TYPE_TO_VARIANT = {
  "Living Room": "living",
  Bedroom: "bedroom",
  Kitchen: "kitchen",
  "Dining Room": "dining",
  Office: "office",
  Bathroom: "bathroom",
};

export const variantForRoom = (type) => TYPE_TO_VARIANT[type] || "living";

const DEFAULT = {
  bg: "#E8E3D9",
  floor: "#DED7CA",
  window: "#D6E0E0",
  art: "#C8B08A",
  soft: "#D3C6B3",
  main: "#B9A894",
  accent: "#7F9483",
  accent2: "#C9A877",
  wood: "#8A6A4E",
  rug: "#9A7756",
  plant: "#7A917C",
};

export function paletteColors(palette) {
  if (!palette) return DEFAULT;
  const [light, mid, accent, dark] = palette;
  return { ...DEFAULT, bg: light, floor: mix(light, mid, 0.25), soft: mix(light, mid, 0.55), main: mid, accent, accent2: DEFAULT.accent2, rug: dark, wood: mix(dark, mid, 0.3), art: mix(mid, DEFAULT.art, 0.5) };
}

function mix(a, b, t) {
  const pa = a.match(/\w\w/g).map((h) => parseInt(h, 16));
  const pb = b.match(/\w\w/g).map((h) => parseInt(h, 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
}

function Window({ x, y, w = 92, h = 112, c }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="6" fill={c.window} />
      <rect x={x + w / 2 - 1.5} y={y} width="3" height={h} fill="#fff" />
      <rect x={x} y={y + h / 2 - 1.5} width={w} height="3" fill="#fff" />
    </g>
  );
}

function Plant({ x, y, c, s = 1 }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="0" cy="0" r="17" fill={c.plant} />
      <rect x="-10" y="15" width="20" height="30" rx="2" fill={c.wood} />
    </g>
  );
}

const scenes = {
  living: (c) => (
    <>
      <Window x={46} y={46} c={c} />
      <rect x={290} y={52} width={56} height={50} rx="3" fill={c.art} />
      <rect x={124} y={132} width={176} height={46} rx="10" fill={c.soft} />
      <rect x={112} y={154} width={200} height={66} rx="12" fill={c.main} />
      <rect x={146} y={145} width={42} height={32} rx="6" fill={c.accent} />
      <rect x={238} y={145} width={42} height={32} rx="6" fill={c.accent2} />
      <ellipse cx={212} cy={232} rx={98} ry={12} fill={c.rug} />
      <Plant x={348} y={168} c={c} />
    </>
  ),
  bedroom: (c) => (
    <>
      <Window x={36} y={48} w={78} h={100} c={c} />
      <rect x={180} y={48} width={84} height={44} rx="3" fill={c.art} />
      <rect x={146} y={104} width={152} height={66} rx="12" fill={c.soft} />
      <rect x={134} y={160} width={176} height={58} rx="10" fill={c.main} />
      <rect x={134} y={176} width={176} height={42} rx="10" fill={c.accent} opacity="0.85" />
      <rect x={160} y={146} width={50} height={22} rx="8" fill="#fff" opacity="0.85" />
      <rect x={234} y={146} width={50} height={22} rx="8" fill="#fff" opacity="0.85" />
      <rect x={322} y={168} width={40} height={50} rx="4" fill={c.wood} />
      <path d="M330 168 l12 -34 l12 34 z" fill={c.accent2} />
      <rect x={340} y={134} width={4} height={34} fill={c.wood} opacity="0" />
      <ellipse cx={222} cy={232} rx={110} ry={10} fill={c.rug} opacity="0.8" />
    </>
  ),
  kitchen: (c) => (
    <>
      <rect x={30} y={40} width={340} height={56} rx="6" fill={c.soft} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={38 + i * 66} y={48} width={58} height={40} rx="4" fill={c.main} />
      ))}
      <rect x={176} y={96} width={48} height={22} rx="3" fill={c.wood} />
      <rect x={30} y={150} width={340} height={12} rx="3" fill={c.floor} stroke={c.main} />
      <rect x={30} y={162} width={340} height={58} rx="4" fill={c.accent} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={40 + i * 66} y={172} width={54} height={40} rx="3" fill="#fff" opacity="0.18" />
      ))}
      <circle cx={110} cy={128} r={9} fill={c.accent2} />
      <line x1={110} y1={96} x2={110} y2={119} stroke={c.wood} strokeWidth="2" />
      <circle cx={290} cy={128} r={9} fill={c.accent2} />
      <line x1={290} y1={96} x2={290} y2={119} stroke={c.wood} strokeWidth="2" />
      <Plant x={330} y={130} s={0.6} c={c} />
    </>
  ),
  dining: (c) => (
    <>
      <Window x={40} y={44} w={84} h={108} c={c} />
      <line x1={232} y1={0} x2={232} y2={78} stroke={c.wood} strokeWidth="2" />
      <path d="M210 78 h44 l-8 18 h-28 z" fill={c.accent2} />
      <rect x={152} y={152} width={160} height={14} rx="4" fill={c.wood} />
      <rect x={164} y={166} width={8} height={52} fill={c.wood} />
      <rect x={292} y={166} width={8} height={52} fill={c.wood} />
      {[140, 310].map((x) => (
        <g key={x}>
          <rect x={x - 12} y={128} width={24} height={52} rx="6" fill={c.accent} />
          <rect x={x - 14} y={176} width={28} height={8} rx="3" fill={c.main} />
          <rect x={x - 10} y={184} width={4} height={34} fill={c.main} />
          <rect x={x + 6} y={184} width={4} height={34} fill={c.main} />
        </g>
      ))}
      <rect x={340} y={150} width={44} height={68} rx="4" fill={c.soft} />
      <ellipse cx={232} cy={230} rx={120} ry={10} fill={c.rug} opacity="0.7" />
    </>
  ),
  office: (c) => (
    <>
      <Window x={40} y={44} w={80} h={100} c={c} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect x={250} y={56 + i * 34} width={110} height={5} rx="2" fill={c.wood} />
          <rect x={258 + i * 14} y={34 + i * 34} width={12} height={22} fill={i === 1 ? c.accent : c.accent2} />
          <rect x={274 + i * 14} y={38 + i * 34} width={10} height={18} fill={c.main} />
        </g>
      ))}
      <rect x={130} y={156} width={190} height={12} rx="3" fill={c.wood} />
      <rect x={140} y={168} width={8} height={50} fill={c.wood} />
      <rect x={302} y={168} width={8} height={50} fill={c.wood} />
      <rect x={196} y={110} width={74} height={46} rx="4" fill="#2f3a35" />
      <rect x={228} y={156} width={10} height={4} fill="#2f3a35" />
      <rect x={176} y={176} width={46} height={40} rx="10" fill={c.accent} />
      <Plant x={360} y={170} c={c} />
    </>
  ),
  bathroom: (c) => (
    <>
      {Array.from({ length: 6 }).map((_, r) =>
        Array.from({ length: 10 }).map((_, col) => <rect key={`${r}-${col}`} x={col * 40 + 2} y={r * 26 + 2} width="36" height="22" rx="2" fill={c.soft} opacity="0.55" />),
      )}
      <ellipse cx={200} cy={88} rx={44} ry={52} fill={c.window} stroke={c.accent2} strokeWidth="5" />
      <rect x={136} y={152} width={128} height={14} rx="4" fill="#fff" />
      <rect x={146} y={166} width={108} height={50} rx="6" fill={c.main} />
      <rect x={196} y={140} width={6} height={14} fill={c.wood} />
      <Plant x={322} y={176} s={0.8} c={c} />
    </>
  ),
};

export function RoomIllustration({ variant = "living", palette, tint, className = "", label }) {
  const c = paletteColors(palette);
  const bg = tint || c.bg;
  return (
    <svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} role="img" aria-label={label || `${variant} illustration`}>
      <rect width="400" height="250" fill={bg} />
      <rect y="218" width="400" height="32" fill={c.floor} opacity="0.55" />
      {(scenes[variant] || scenes.living)(c)}
    </svg>
  );
}

export const COVER_TINTS = ["#E8E3D9", "#E3E8E1", "#EAE2D8", "#E6E4DE"];
