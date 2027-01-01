const COLORS = { Alimento: "#e98a3a", Arena: "#8aa39b", Rascadores: "#a8764c", Juguetes: "#e8412c", Camas: "#6c7fd1" };

// Ilustración por categoría cuando el producto no tiene foto
export function Art({ category }) {
  const c = COLORS[category] || "#0f8b8d";
  let g;
  if (category === "Alimento") g = <><path d="M110 60h100l10 140H100z" fill={c} /><rect x="110" y="48" width="100" height="18" rx="4" fill="#2b1d14" /><circle cx="160" cy="130" r="30" fill="#fff" /><path d="M146 126l-4-14 10 8h16l10-8-4 14a18 18 0 1 1-28 0z" fill={c} /></>;
  else if (category === "Arena") g = <><rect x="80" y="110" width="160" height="80" rx="16" fill={c} /><path d="M90 112c30-24 110-24 140 0z" fill="#f3e3c8" /><rect x="200" y="70" width="12" height="50" rx="4" fill="#2b1d14" transform="rotate(20 206 95)" /></>;
  else if (category === "Rascadores") g = <><rect x="90" y="186" width="140" height="16" rx="6" fill={c} /><rect x="145" y="70" width="30" height="120" fill="#e8cfa0" /><path d="M145 80h30M145 100h30M145 120h30M145 140h30M145 160h30M145 180h30" stroke="#c9a36b" strokeWidth="4" /><rect x="110" y="58" width="100" height="18" rx="6" fill={c} /></>;
  else if (category === "Juguetes") g = <><path d="M100 200L220 60" stroke="#2b1d14" strokeWidth="6" /><path d="M220 60c20-20 40-10 34 10s-30 20-34-10zM222 64c30-4 40 20 20 28s-24-16-20-28z" fill={c} /><circle cx="120" cy="120" r="34" fill={c} opacity=".8" /><path d="M92 110c20 10 40 10 56 0M90 128c20 10 44 10 60 0" stroke="#fff" strokeWidth="4" fill="none" /></>;
  else if (category === "Camas") g = <><ellipse cx="160" cy="160" rx="100" ry="40" fill={c} /><ellipse cx="160" cy="150" rx="76" ry="24" fill="#f6efe6" /><path d="M110 148c10-24 50-30 70-14 14-10 34-6 36 10" fill="#f28c28" /></>;
  else g = <><rect x="100" y="70" width="120" height="120" rx="20" fill={c} /><path d="M130 110l-6-24 20 14h32l20-14-6 24a36 36 0 1 1-60 0z" fill="#fff" /></>;
  return <svg viewBox="0 0 320 240" aria-hidden="true">{g}</svg>;
}

export function Pic({ p }) {
  return p.image_url ? <img alt="" src={p.image_url} loading="lazy" /> : <Art category={p.category} />;
}

export function HeroCat() {
  return (
    <svg viewBox="0 0 400 320" role="img" aria-label="Gato naranja sentado junto a una caja de compras">
      <ellipse cx="200" cy="300" rx="170" ry="14" fill="rgba(0,0,0,.15)" />
      <rect x="236" y="170" width="130" height="120" rx="14" fill="#fff" /><rect x="236" y="170" width="130" height="30" rx="10" fill="var(--a)" />
      <text x="301" y="252" textAnchor="middle" fontFamily="Fredoka" fontSize="26" fill="var(--a)">KE</text>
      <path d="M70 296c-6-70 10-120 60-140l-6-58 34 34c14-4 30-4 44 0l34-34-6 58c50 20 66 70 60 140z" fill="#ffd2a1" />
      <path d="M118 120l-4-44 26 26zM222 120l4-44-26 26z" fill="#ff9e9e" />
      <path d="M110 170c20 6 40 6 60-2M170 168c20 8 40 8 60 2M90 230c30-10 60-12 90 0M180 230c30-12 60-10 90 0" stroke="#e98a3a" strokeWidth="10" fill="none" strokeLinecap="round" />
      <ellipse cx="144" cy="150" rx="11" ry="15" fill="#2b1d14" /><ellipse cx="196" cy="150" rx="11" ry="15" fill="#2b1d14" />
      <circle cx="148" cy="145" r="4" fill="#fff" /><circle cx="200" cy="145" r="4" fill="#fff" />
      <path d="M162 172h16l-8 9z" fill="#e8412c" /><path d="M170 181c-4 8-14 8-18 2M170 181c4 8 14 8 18 2" stroke="#2b1d14" strokeWidth="3" fill="none" />
      <path d="M120 176l-40-6M120 184l-38 6M220 176l40-6M220 184l38 6" stroke="#2b1d14" strokeWidth="2.5" />
      <path d="M290 296c40 0 60-30 40-60" stroke="#ffd2a1" strokeWidth="22" fill="none" strokeLinecap="round" />
    </svg>
  );
}

export function Logo() {
  return <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 34V10l8 7h12l8-7v24z" fill="#fff" /><circle cx="15" cy="23" r="2.4" fill="var(--p)" /><circle cx="25" cy="23" r="2.4" fill="var(--p)" /><path d="M18 28h4l-2 2z" fill="var(--p)" /></svg>;
}
