const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const code = ts.transpileModule(fs.readFileSync('src/services/ocrRows.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(code, sandbox);
const { groupIntoRows, rowToPlainText } = sandbox.exports;
for (const scale of [0.5, 1, 4]) {
  const words = [
    { text: 'Rice', x: 10, y: 10, height: 8 },
    { text: '40', x: 100, y: 12, height: 8 },
    { text: 'Milk', x: 10, y: 20, height: 8 },
    { text: '30', x: 100, y: 21, height: 8 },
  ].map(w => ({ ...w, x: w.x * scale, y: w.y * scale, height: w.height * scale }));
  const rows = groupIntoRows(words).map(row => row.map(w => w.text).join(' '));
  assert.equal(JSON.stringify(rows), JSON.stringify(['Rice 40', 'Milk 30']));
}

// Tilted receipt: ~3 degree tilt (slope = 0.05) across 600px width shifts right-hand prices by 30px
const slope = 0.05;
const tiltedWords = [
  { text: 'FREEDOM', x: 50, y: 100, height: 20, width: 80 },
  { text: 'REFINED', x: 140, y: 104.5, height: 20, width: 80 },
  { text: '3.00', x: 450, y: 120, height: 20, width: 40 },
  { text: '525.00', x: 650, y: 130, height: 20, width: 60 },
  { text: 'SUNFLOWER', x: 50, y: 125, height: 20, width: 100 },
  { text: 'DOUBLEHORSEMOC1.00', x: 50, y: 150, height: 20, width: 180 },
  { text: '88.00', x: 650, y: 180, height: 20, width: 50 },
];
const tiltedRows = groupIntoRows(tiltedWords, slope).map(rowToPlainText);
assert.equal(
  JSON.stringify(tiltedRows),
  JSON.stringify([
    'FREEDOM REFINED   3.00   525.00',
    'SUNFLOWER',
    'DOUBLEHORSEMOC1.00   88.00',
  ])
);
console.log('OCR row tests passed at three image scales and tilted layout.');
