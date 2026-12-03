const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const code = ts.transpileModule(fs.readFileSync('src/features/basketInsights.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const sandbox = { exports: {} };
vm.runInNewContext(code, sandbox);
const { foodSwaps, previousSpend } = sandbox.exports;
const item = (name, spend = 100) => ({ name, spend });
assert.equal(foodSwaps([]).length, 0);
assert.equal(foodSwaps([item('Unknown product')]).length, 0);
for (const name of ['Diet cola', 'Zero sugar soda', 'Unsalted snacks', 'Sugar-free cookies', 'Unsweetened drinks', 'Chocolate cereal no added sugar']) {
  assert.equal(foodSwaps([item(name)]).length, 0, name);
}
const purchases = [item('Sweetened drinks', 100), item('Cola', 300), item('Salted snacks', 200)];
const swaps = foodSwaps(purchases);
assert.equal(swaps.length, 2);
assert.equal(swaps[0].from, 'Cola');
assert.equal(swaps[1].to, 'Carrot or cucumber sticks');
assert.equal(purchases[0].name, 'Sweetened drinks');
assert.equal(foodSwaps([item('White bread'), item('Sugary cereal'), item('Cookies'), item('Cola')]).length, 3);
assert.equal(previousSpend(120, 20), 100);
assert.equal(previousSpend(80, -20), 100);
assert.equal(previousSpend(100, 0), 100);
for (const change of [null, undefined, -100, -110, NaN, Infinity]) assert.equal(previousSpend(100, change), null);
assert.equal(previousSpend(0, -100), null);
assert.equal(previousSpend(0, 0), 0);
console.log('Basket insights tests passed.');
