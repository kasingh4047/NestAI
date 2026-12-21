/**
 * Placeholder product artwork per category (until admins upload real product images).
 */
const C = { forest: "#263B32", sage: "#A9B9A5", sageLight: "#DCE4D9", beige: "#EFE9DE", gold: "#C5A46D", wood: "#B48A5A", woodDark: "#8A6A4E", grey: "#C9C6BF" };

const art = {
  Plywood: (
    <>
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(${70 - i * 6} ${70 + i * 18})`}>
          <rect width="170" height="16" rx="2" fill={i % 2 ? C.wood : "#C9A177"} />
          <path d="M0 5 H170 M0 10 H170" stroke={C.woodDark} strokeWidth="0.8" opacity="0.5" />
        </g>
      ))}
    </>
  ),
  Laminates: (
    <>
      <rect x="80" y="40" width="140" height="120" rx="6" fill="#B98F62" />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <path key={i} d={`M80 ${55 + i * 18} C120 ${45 + i * 18}, 170 ${68 + i * 18}, 220 ${52 + i * 18}`} stroke="#8F6A44" strokeWidth="1.5" fill="none" opacity="0.6" />
      ))}
      <rect x="196" y="40" width="24" height="120" fill="#fff" opacity="0.18" />
    </>
  ),
  Tiles: (
    <>
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((col) => <rect key={`${r}${col}`} x={70 + col * 41} y={45 + r * 41} width="38" height="38" rx="3" fill={(r + col) % 2 ? "#E7E2D8" : "#D6CFC2"} />),
      )}
    </>
  ),
  Paints: (
    <>
      <rect x="95" y="62" width="80" height="92" rx="8" fill={C.grey} />
      <rect x="95" y="62" width="80" height="16" rx="6" fill="#A7A39B" />
      <rect x="105" y="92" width="60" height="34" rx="4" fill={C.sage} />
      <path d="M185 60 q30 10 25 50 q-4 30 6 46" stroke={C.gold} strokeWidth="14" fill="none" strokeLinecap="round" />
    </>
  ),
  Flooring: (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect x={60 + (i % 2) * 30} y={48 + i * 22} width="120" height="19" rx="2" fill={i % 2 ? "#A98157" : "#C29C70"} />
          <rect x={184 + (i % 2) * 30} y={48 + i * 22} width="70" height="19" rx="2" fill={i % 2 ? "#C29C70" : "#A98157"} />
        </g>
      ))}
    </>
  ),
  Lighting: (
    <>
      <line x1="150" y1="20" x2="150" y2="70" stroke={C.forest} strokeWidth="2" />
      <path d="M105 120 Q150 50 195 120 Z" fill={C.gold} />
      <ellipse cx="150" cy="120" rx="45" ry="7" fill="#A88A55" />
      <circle cx="150" cy="128" r="8" fill="#FFF4D6" />
      <ellipse cx="150" cy="168" rx="70" ry="10" fill="#FFF4D6" opacity="0.6" />
    </>
  ),
  Furniture: (
    <>
      <rect x="78" y="78" width="144" height="40" rx="10" fill="#D3C6B3" />
      <rect x="66" y="100" width="168" height="48" rx="12" fill="#B9A894" />
      <rect x="98" y="90" width="36" height="26" rx="6" fill="#7F9483" />
      <rect x="166" y="90" width="36" height="26" rx="6" fill={C.gold} />
      <rect x="78" y="148" width="8" height="14" fill={C.woodDark} />
      <rect x="214" y="148" width="8" height="14" fill={C.woodDark} />
    </>
  ),
  Hardware: (
    <>
      <rect x="85" y="60" width="50" height="90" rx="6" fill={C.grey} />
      <circle cx="110" cy="80" r="6" fill="#8F8B84" />
      <circle cx="110" cy="130" r="6" fill="#8F8B84" />
      <rect x="135" y="95" width="70" height="20" rx="10" fill="#9D9991" />
      <circle cx="200" cy="105" r="18" fill="none" stroke={C.forest} strokeWidth="6" />
    </>
  ),
  Wallpaper: (
    <>
      <rect x="80" y="40" width="110" height="130" fill={C.sageLight} />
      {[0, 1, 2].map((r) =>
        [0, 1].map((col) => <path key={`${r}${col}`} d={`M${105 + col * 55} ${65 + r * 40} q10 -16 20 0 q-10 16 -20 0`} fill="#7F9483" />),
      )}
      <rect x="190" y="40" width="26" height="130" rx="13" fill="#C8D3C4" />
    </>
  ),
  Decorative: (
    <>
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <rect key={i} x={84 + i * 19} y="40" width="15" height="130" rx="7" fill={i % 2 ? "#8A6A4E" : "#9C7A5A"} />
      ))}
    </>
  ),
};

const TINTS = { Plywood: "#F1EBE0", Laminates: "#EFE8DD", Tiles: "#EEF0EC", Paints: "#ECF0EA", Flooring: "#F2ECE2", Lighting: "#EFF1EC", Furniture: "#F2EDE5", Hardware: "#EEEEEA", Wallpaper: "#EDF1EB", Decorative: "#F1EBE3" };

export function ProductImage({ category, className = "", label }) {
  return (
    <svg viewBox="0 0 300 200" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} role="img" aria-label={label || `${category} product image`}>
      <rect width="300" height="200" fill={TINTS[category] || C.beige} />
      {art[category] || art.Decorative}
    </svg>
  );
}
