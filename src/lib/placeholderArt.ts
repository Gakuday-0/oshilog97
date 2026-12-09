/**
 * 仮データ用の絵（SVG）。実在の人物の写真は使わない。
 * - チェキ：メンバーカラーの地に、人の形の影と落書きのサイン（「SAMPLE」入り）
 * - 記事の扉：記号的な図形
 */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function rng(seed: string) {
  let x = hash(seed) || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
}
function tint(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  const ch = (i: number) => parseInt(h.slice(i, i + 2), 16);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(ch(0))},${mix(ch(2))},${mix(ch(4))})`;
}
const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** チェキの絵（縦 46:62 の比率） */
export function chekiArt(seed: string, colors: string[], people: number, date: string): string {
  const r = rng(seed);
  const W = 460;
  const H = 620;
  const bg = tint(colors[0] ?? '#888888', 0.78);
  const floor = tint(colors[0] ?? '#888888', 0.6);
  const n = Math.max(1, Math.min(3, people));
  let figures = '';
  for (let i = 0; i < n; i++) {
    const cx = (W / (n + 1)) * (i + 1) + (r() - 0.5) * 30;
    const scale = n === 1 ? 1.15 : n === 2 ? 0.95 : 0.8;
    const head = 62 * scale;
    const cy = 250 + (r() - 0.5) * 30;
    const c = tint(colors[i % colors.length] ?? '#555555', 0.25);
    figures += `<circle cx="${cx}" cy="${cy}" r="${head}" fill="${c}"/>`;
    figures += `<path d="M${cx - head * 1.9} ${H} Q${cx - head * 1.7} ${cy + head * 1.3} ${cx} ${cy + head * 1.2} Q${cx + head * 1.7} ${cy + head * 1.3} ${cx + head * 1.9} ${H} Z" fill="${c}"/>`;
  }
  const sx = 40 + r() * 120;
  const sy = 90 + r() * 60;
  const sign = `<path d="M${sx} ${sy} c 20 -40, 50 30, 70 -10 s 40 -30, 60 10 s 30 20, 50 -20" fill="none" stroke="#1a1a1a" stroke-width="5" stroke-linecap="round"/>`;
  const heart = `<path d="M${W - 90} ${H - 150} c -18 -22 -50 -4 -30 22 l 30 30 l 30 -30 c 20 -26 -12 -44 -30 -22z" fill="none" stroke="#1a1a1a" stroke-width="4"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">
<rect width="${W}" height="${H}" fill="${bg}"/>
<rect y="${H * 0.72}" width="${W}" height="${H * 0.28}" fill="${floor}"/>
${figures}${sign}${heart}
<text x="${W - 24}" y="${H - 28}" text-anchor="end" font-family="sans-serif" font-size="26" fill="#1a1a1a">${date.replaceAll('-', '.')}</text>
<text x="24" y="${H - 28}" font-family="sans-serif" font-size="20" letter-spacing="4" fill="#1a1a1a" opacity=".55">SAMPLE</text>
</svg>`;
  return svgUrl(svg);
}

/** 記事の扉の図形（白黒＋1色） */
export function coverArt(seed: string, accent: string, dark = false): string {
  const r = rng(seed);
  const W = 600;
  const H = 400;
  const fg = dark ? '#F2F2F2' : '#111111';
  const bg = dark ? '#1A1A1A' : '#F4F4F2';
  const kind = Math.floor(r() * 3);
  let shapes = '';
  if (kind === 0) {
    for (let i = 0; i < 9; i++) shapes += `<rect x="${i * 70 - 20}" y="0" width="${18 + r() * 20}" height="${H}" fill="${fg}" opacity="${0.08 + r() * 0.5}"/>`;
    shapes += `<circle cx="${380 + r() * 120}" cy="${140 + r() * 120}" r="${70 + r() * 40}" fill="${accent}"/>`;
  } else if (kind === 1) {
    for (let y = 30; y < H; y += 46) for (let x = 30; x < W; x += 46) shapes += `<circle cx="${x}" cy="${y}" r="${4 + r() * 9}" fill="${fg}" opacity=".75"/>`;
    shapes += `<rect x="${60 + r() * 200}" y="${80 + r() * 80}" width="180" height="180" fill="${accent}"/>`;
  } else {
    shapes += `<path d="M0 ${H} L${W * 0.55} 40 L${W} ${H} Z" fill="${fg}"/>`;
    shapes += `<path d="M${W * 0.25} ${H} L${W * 0.7} 140 L${W} ${H} Z" fill="${accent}"/>`;
  }
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice"><rect width="${W}" height="${H}" fill="${bg}"/>${shapes}</svg>`);
}
