const FILES = {
  '--img-frame': 'frame.webp',
  '--img-header': 'header.webp',
  '--img-btn': 'btn.webp',
  '--img-btn-hover': 'btn-hover.webp',
  '--img-btn-down': 'btn-down.webp',
  '--img-portrait': 'portrait-ring.webp',
  '--img-minimap': 'minimap-ring.webp',
} as const;

export function applyUiTheme(): void {
  const root = document.documentElement;
  for (const [cssVar, file] of Object.entries(FILES)) {
    root.style.setProperty(cssVar, `url("${new URL(`./ui/${file}`, window.location.href).href}")`);
  }
  if (document.getElementById('lozd-fonts')) return;
  const href = (file: string) => new URL(`./fonts/${file}`, window.location.href).href;
  const style = document.createElement('style');
  style.id = 'lozd-fonts';
  style.textContent = `
    @font-face { font-family: 'Lozd Display'; src: url('${href('display-latin.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; unicode-range: U+0000-00FF, U+2000-206F, U+20AC, U+2122; }
    @font-face { font-family: 'Lozd Display'; src: url('${href('display-cyrillic.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; unicode-range: U+0400-04FF, U+2116; }
    @font-face { font-family: 'Lozd Text'; src: url('${href('text-latin-cyr-400.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; unicode-range: U+0000-00FF, U+0400-04FF, U+2000-206F, U+20AC, U+2116, U+2122; }
    @font-face { font-family: 'Lozd Text'; src: url('${href('text-latin-cyr-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; unicode-range: U+0000-00FF, U+0400-04FF, U+2000-206F, U+20AC, U+2116, U+2122; }
  `;
  document.head.appendChild(style);
}
