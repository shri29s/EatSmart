export type OcrWord = { text: string; x: number; y: number; height: number; width?: number };

// Work in text-height units so small screenshots and full-resolution photos
// do not merge adjacent rows or split columns just because their scale differs.
// Optional `slope` (dy/dx) deskews slightly tilted photos before grouping rows.
export function groupIntoRows(words: OcrWord[], slope = 0): OcrWord[][] {
  const deskew = (w: OcrWord) => w.y - slope * w.x;
  const rows: OcrWord[][] = [];
  for (const word of [...words].sort((a, b) => deskew(a) - deskew(b))) {
    const wy = deskew(word);
    let best: OcrWord[] | undefined;
    let distance = Infinity;
    for (const row of rows) {
      const center = row.reduce((sum, w) => sum + deskew(w), 0) / row.length;
      const height = row.reduce((sum, w) => sum + w.height, 0) / row.length;
      const delta = Math.abs(center - wy);
      if (delta <= Math.max(2, Math.min(height, word.height) * 0.45) && delta < distance) {
        best = row; distance = delta;
      }
    }
    if (best) best.push(word); else rows.push([word]);
  }
  return rows
    .map(row => row.sort((a, b) => a.x - b.x))
    .sort((a, b) => {
      const ay = a.reduce((sum, w) => sum + deskew(w), 0) / a.length;
      const by = b.reduce((sum, w) => sum + deskew(w), 0) / b.length;
      return ay - by;
    });
}

export function rowToPlainText(row: OcrWord[]): string {
  if (row.length === 0) return '';
  let out = row[0].text;
  for (let i = 1; i < row.length; i++) {
    const prev = row[i - 1];
    const curr = row[i];
    const prevRight = prev.x + (prev.width ?? prev.text.length * prev.height * 0.55);
    const gap = curr.x - prevRight;
    const colGapThreshold = Math.max(prev.height, curr.height) * 1.5;
    out += (gap > colGapThreshold ? '   ' : ' ') + curr.text;
  }
  return out;
}
