// The app pins qrcode.react 4.2.0, which exposes the SVG but not the cell matrix.
// Read only its complete horizontal runs. If its format changes, leave the
// encoder's scannable original alone rather than risk drawing a partial code.
export function roundStoreQr(svg) {
  const ink = svg?.querySelector('path+path');
  if (!ink) return;
  const side = Number(svg.getAttribute('viewBox')?.split(' ')[2]);
  const source = ink.getAttribute('d');
  if (!source || !Number.isInteger(side) || side < 29 || side > 185) return;

  const run = /M(\d+)[ ,](\d+) ?h(\d+)v1H\1z/y;
  const rows = [];
  const cells = new Uint8Array(side * side);
  const margin = 4;
  const end = side - margin;
  while (run.lastIndex < source.length) {
    const match = run.exec(source);
    if (!match) return;
    const x = Number(match[1]), y = Number(match[2]), count = Number(match[3]);
    if (x < margin || x + count > end || y < margin || y >= end || !count) return;
    const start = y * side + x;
    cells.fill(1, start, start + count);
    rows.push({ x, y, count, start });
  }

  // Keep the full 1:1:3:1:1 finder cross-sections. Only outside corners
  // of the connected data modules are softened, including isolated dots.
  const far = end - 7;
  const paths = [finder(margin, margin), finder(far, margin), finder(margin, far)];
  for (const { x, y, count, start } of rows) {
    if ((x < margin + 7 && (y < margin + 7 || y >= far)) || (x >= far && y < margin + 7)) continue;
    const last = start + count - 1;
    paths.push(box(x, y, count, 1,
      cells[start - side] ? 0 : 0.5, cells[last - side] ? 0 : 0.5,
      cells[last + side] ? 0 : 0.5, cells[start + side] ? 0 : 0.5));
  }
  ink.setAttribute('d', paths.join(''));
  ink.setAttribute('fill-rule', 'evenodd');
  ink.setAttribute('shape-rendering', 'geometricPrecision');
}

function finder(x, y) {
  return box(x, y, 7, 7, 2.25) + box(x + 1, y + 1, 5, 5, 1.25) + box(x + 2, y + 2, 3, 3, 1);
}

function box(x, y, width, height, tl, tr = tl, br = tl, bl = tl) {
  const right = x + width, bottom = y + height;
  return `M${x + tl} ${y}H${right - tr}Q${right} ${y} ${right} ${y + tr}` +
    `V${bottom - br}Q${right} ${bottom} ${right - br} ${bottom}` +
    `H${x + bl}Q${x} ${bottom} ${x} ${bottom - bl}V${y + tl}Q${x} ${y} ${x + tl} ${y}Z`;
}
