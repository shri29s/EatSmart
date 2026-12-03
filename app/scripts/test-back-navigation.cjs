const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
let context, nativeBack, removeNative = false;
const cleanups = [], focusedCleanups = [];
const react = {
  createContext: value => (context = { value, Provider: 'provider' }),
  useContext: ctx => ctx.value,
  useCallback: fn => fn,
  useRef: current => ({ current }),
  useEffect: fn => cleanups.push(fn()),
};
const mocks = {
  react,
  'react/jsx-runtime': { jsx: (_, props) => { context.value = props.value; return null; } },
  'react-native': { BackHandler: { addEventListener: (event, handler) => {
    assert.equal(event, 'hardwareBackPress'); nativeBack = handler;
    return { remove: () => { removeNative = true; } };
  } } },
  'expo-router': { useFocusEffect: fn => focusedCleanups.push(fn()) },
};
const code = ts.transpileModule(fs.readFileSync('src/ui/BackNavigation.tsx', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const exportsObject = {};
vm.runInNewContext(code, { exports: exportsObject, require: name => mocks[name] });
exportsObject.BackNavigation({ children: null });
let editing = true, receiptOpen = true;
const visits = [];
exportsObject.useAndroidBack(() => { visits.push('screen'); if (receiptOpen) { receiptOpen = false; return true; } return false; });
exportsObject.useAndroidBack(() => { visits.push('edit'); if (editing) { editing = false; return true; } return false; }, 20);
assert.equal(nativeBack(), true);
assert.deepEqual(visits, ['edit']);
assert.equal(receiptOpen, true);
visits.length = 0;
assert.equal(nativeBack(), true);
assert.deepEqual(visits, ['edit', 'screen']);
assert.equal(receiptOpen, false);
assert.equal(nativeBack(), false);
for (const cleanup of focusedCleanups) cleanup();
visits.length = 0;
assert.equal(nativeBack(), false);
assert.deepEqual(visits, []);
cleanups.forEach(fn => fn());
assert.equal(removeNative, true);
console.log('Nested back handling, root exit, focus cleanup, and listener cleanup tests passed.');
