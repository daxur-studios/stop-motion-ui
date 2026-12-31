// For equal-width columns with centered headings and row labels at the top of each block.
// Pass complete, validated heading sets from ONE frame. Adapt the geometry for other grids.
const center = w => w.x + w.width / 2;
export function gridBlock({ columns, rows, column, row }) {
  const across = [...columns].sort((a, b) => center(a) - center(b));
  const down = [...rows].sort((a, b) => a.y - b.y);
  for (const axis of [across, down]) {
    if (axis.length < 2 || new Set(axis.map(w => w.text)).size !== axis.length)
      throw new Error('Expected at least two distinct headings on each axis');
  }
  const i = across.findIndex(w => w.text === column);
  const j = down.findIndex(w => w.text === row);
  if (i < 0 || j < 0) throw new Error('Missing row or column');
  const x = center(across[i]);
  const left = i ? (center(across[i-1]) + x) / 2 : x - (center(across[1]) - x) / 2;
  const right = across[i+1] ? (center(across[i+1]) + x) / 2 : x + (x - center(across[i-1])) / 2;
  const top = down[j].y;
  const bottom = down[j+1]?.y ?? top + (top - down[j-1].y);
  return word => center(word) > left && center(word) < right &&
    word.y + word.height / 2 >= top && word.y + word.height / 2 < bottom;
}
