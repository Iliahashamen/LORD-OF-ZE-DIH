const UI = [
  'wood', 'paper', 'special', 'banner',
  'btn', 'btn-hover', 'btn-down', 'btn-off',
  'btn-red', 'btn-red-hover', 'btn-red-down',
  'ribbon', 'ribbon-red', 'ribbon-gold',
  'slot-blue', 'slot-blue-hover', 'slot-blue-down', 'slot-blue-off',
  'btn-small', 'btn-small-hover', 'btn-small-down', 'btn-small-off',
  'ribbon-small', 'ribbon-small-gold',
  'tiny-blue', 'tiny-red', 'tiny-blue-hover', 'tiny-red-hover',
  'bar', 'bar-small', 'bar-fill', 'bar-fill-small',
  'cursor', 'cursor-hand',
] as const;

export function applyUiTheme(): void {
  const root = document.documentElement;
  const asset = (file: string) => new URL(`./assets/ui/${file}`, window.location.href).href;
  for (const name of UI) root.style.setProperty(`--ui-${name}`, `url("${asset(`${name}.png`)}")`);
  if (!document.getElementById('lozd-fonts')) {
    const href = (file: string) => new URL(`./fonts/${file}`, window.location.href).href;
    const style = document.createElement('style');
    style.id = 'lozd-fonts';
    style.textContent = `
      @font-face { font-family: 'Lozd Text'; src: url('${href('text-latin-cyr-400.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; }
      @font-face { font-family: 'Lozd Text'; src: url('${href('text-latin-cyr-700.woff2')}') format('woff2'); font-weight: 700; font-style: normal; font-display: swap; }
      @font-face { font-family: 'Lozd Display'; src: url('${href('display-latin-cyr.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; }
      @font-face { font-family: 'Lozd Pixel'; src: url('${href('press-start-2p.woff2')}') format('woff2'); font-weight: 400; font-style: normal; font-display: swap; }
    `;
    document.head.appendChild(style);
  }
  if (!document.getElementById('lozd-cursor')) {
    const cursor = document.createElement('style');
    cursor.id = 'lozd-cursor';
    cursor.textContent = `
      html, body, button, input, label, canvas { cursor: url('${asset('cursor.png')}') 1 0, auto; }
      button, a, label, input[type='range'], input[type='checkbox'] { cursor: url('${asset('cursor-hand.png')}') 4 1, pointer; }
      button:disabled { cursor: url('${asset('cursor.png')}') 1 0, default; }
    `;
    document.head.appendChild(cursor);
  }
}
