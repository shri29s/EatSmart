const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const code = ts.transpileModule(fs.readFileSync('src/features/foodChoices.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(code, sandbox);
const { uniqueFoodChoices } = sandbox.exports;
const foods = [
  { id: 1, name: 'Rice, raw', nutrients: { protein_g: 2 }, confidence: 1 },
  { id: 2, name: 'RICE RAW', nutrients: { protein_g: 2, sugars_g: 0 }, confidence: .9 },
  { id: 3, name: 'Rice, cooked', nutrients: { protein_g: 1 }, confidence: .8 },
];
assert.equal(uniqueFoodChoices(foods).length, 2);
assert.equal(uniqueFoodChoices(foods)[0].id, 2);
assert.equal(uniqueFoodChoices(foods, 1)[0].id, 1);
assert.equal(uniqueFoodChoices(foods, 2)[0].id, 2);
assert.equal(uniqueFoodChoices(foods)[1].name, 'Rice, cooked');
assert.equal(foods.length, 3);
assert.equal(uniqueFoodChoices([]).length, 0);
console.log('Food-choice deduplication tests passed.');
