// WCAG contrast check for the token palette. Run: node scripts/contrast.mjs
const L = (hex) => {
  const c = hex.replace('#', '').match(/../g).map((h) => parseInt(h, 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const themes = {
  dark: { bg: '#0A0A0B', surface: '#151517', raised: '#1F1F22', fg: '#FAFAFA', muted: '#A1A1AA', positive: '#30CF43', destructive: '#F45A4F', warning: '#F5B83D', info: '#5EA8FF', primary: '#FAFAFA', onPrimary: '#09090B' },
  light: { bg: '#FFFFFF', surface: '#FFFFFF', raised: '#F4F4F5', fg: '#09090B', muted: '#52525B', positive: '#15803D', destructive: '#C81E1E', warning: '#B45309', info: '#1D4ED8', primary: '#09090B', onPrimary: '#FFFFFF' },
};
let fail = 0;
for (const [name, t] of Object.entries(themes)) {
  for (const fgKey of ['fg', 'muted', 'positive', 'destructive', 'warning', 'info']) {
    for (const bgKey of ['bg', 'surface', 'raised']) {
      const r = ratio(t[fgKey], t[bgKey]);
      if (r < 4.5) { fail++; console.log(`FAIL ${name} ${fgKey} on ${bgKey}: ${r.toFixed(2)}`); }
    }
  }
  const r = ratio(t.onPrimary, t.primary);
  if (r < 4.5) { fail++; console.log(`FAIL ${name} onPrimary: ${r.toFixed(2)}`); }
}
console.log(fail ? `${fail} failures` : 'all pairs >= 4.5:1');
process.exit(fail ? 1 : 0);
