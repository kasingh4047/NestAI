/**
 * A person's picture: their uploaded photo when they have one, otherwise a simple drawn portrait
 * chosen from their id. The drawing is made at render time, so it costs no storage and looks the
 * same on every visit.
 */
const BACKGROUNDS = ["#dfe9e1", "#efe4d3", "#e3e7f1", "#f1e1e1", "#e6efdc", "#ece3f0", "#f3ead2", "#dcebee"];
const SKIN = ["#f2d3b5", "#e6bc98", "#d6a47c", "#b97f57", "#9a6440", "#7a4b2d"];
const HAIR = ["#2b1d14", "#3e2a1e", "#5a3a22", "#1b1b1b", "#7a5230", "#a7a09a"];
const TOPS = ["#5f7d6a", "#b5835a", "#4f6d8f", "#8c5a7a", "#c49a3c", "#6b8e8e", "#9a4f4f", "#3f5a4a"];

function hash(text = "") {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const from = (list, h, shift) => list[(h >>> shift) % list.length];

export function PersonAvatar({ id, name, photo, className = "size-9" }) {
  if (photo) {
    return <img src={photo} alt={name ? `Photo of ${name}` : "Customer photo"} className={`${className} shrink-0 rounded-xl object-cover`} />;
  }
  const h = hash(id || name);
  const hairStyle = (h >>> 3) % 4; // 0 short, 1 long, 2 bun, 3 side part
  const hair = from(HAIR, h, 7);
  return (
    <svg viewBox="0 0 64 64" role="img" aria-label={name ? `Picture of ${name}` : "Customer picture"} className={`${className} shrink-0 rounded-xl`}>
      <rect width="64" height="64" fill={from(BACKGROUNDS, h, 11)} />
      {hairStyle === 1 && <path d="M15 30c0-13 7-20 17-20s17 7 17 20v20H15z" fill={hair} />}
      <path d="M8 64c2-12 12-18 24-18s22 6 24 18z" fill={from(TOPS, h, 15)} />
      <rect x="27" y="38" width="10" height="9" rx="3" fill={from(SKIN, h, 19)} />
      <ellipse cx="32" cy="29" rx="12" ry="13.5" fill={from(SKIN, h, 19)} />
      {hairStyle === 0 && <path d="M20 27c0-9 5-14 12-14s12 5 12 14c-3-5-7-7-12-7s-9 2-12 7z" fill={hair} />}
      {hairStyle === 1 && <path d="M20 28c0-9 5-14 12-14s12 5 12 14c-4-4-8-6-12-6s-8 2-12 6z" fill={hair} />}
      {hairStyle === 2 && (
        <>
          <circle cx="32" cy="12" r="6" fill={hair} />
          <path d="M20 27c0-9 5-13 12-13s12 4 12 13c-3-4-7-6-12-6s-9 2-12 6z" fill={hair} />
        </>
      )}
      {hairStyle === 3 && <path d="M20 28c0-10 5-15 13-15 6 0 11 4 11 12-6-1-11-4-14-8-2 5-6 9-10 11z" fill={hair} />}
      <circle cx="27.5" cy="30" r="1.4" fill="#2b2b2b" />
      <circle cx="36.5" cy="30" r="1.4" fill="#2b2b2b" />
      <path d="M28.5 35.5c2 1.6 5 1.6 7 0" stroke="#7a4b3a" strokeWidth="1.3" fill="none" strokeLinecap="round" />
    </svg>
  );
}
