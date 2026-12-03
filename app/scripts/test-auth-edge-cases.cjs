const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');
const axios = require('axios');
function load(path, mocks) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  vm.runInNewContext(code, { exports, require: name => {
    if (!(name in mocks)) throw Error(`Unexpected dependency: ${name}`);
    return mocks[name];
  }, process: { env: { EXPO_PUBLIC_FIREBASE_ENABLED: 'true' } } });
  return exports;
}
async function main() {
  const events = [];
  let canceled = false;
  const native = load('src/auth/firebase.ts', {
    '@react-native-firebase/auth': { getAuth: () => ({}), GoogleAuthProvider: { credential: token => token }, signInWithCredential: async () => events.push('firebase') },
    '@react-native-google-signin/google-signin': { GoogleSignin: {
      configure: () => events.push('configure'), hasPlayServices: async () => events.push('services'),
      signOut: async () => events.push('clear-selection'), signIn: async () => { events.push('choose-account'); return canceled ? { type: 'cancelled' } : { type: 'success', data: { idToken: 'test' } }; },
    } },
  });
  await native.authAdapter.google();
  assert.deepEqual(events, ['configure', 'services', 'clear-selection', 'choose-account', 'firebase']);
  events.length = 0; canceled = true;
  await assert.rejects(native.authAdapter.google(), /canceled/);
  assert.equal(events.includes('firebase'), false);

  let options;
  const web = load('src/auth/firebase.web.ts', {
    'firebase/app': { getApps: () => [{}] },
    'firebase/auth': { getAuth: () => ({}), GoogleAuthProvider: class { setCustomParameters(value) { options = value; } }, signInWithPopup: async () => {} },
  });
  await web.authAdapter.google();
  assert.equal(options.prompt, 'select_account');

  let user = { uid: 'alice', getIdToken: async () => 'alice-token' };
  let signouts = 0;
  const { apiCall } = load('src/services/api.ts', {
    axios, 'expo-constants': { __esModule: true, default: { expoConfig: { hostUri: 'localhost:8081' } } },
    'react-native': { Platform: { OS: 'android' } },
    '@/auth/firebase': { authAdapter: { current: () => user, signOut: async () => { signouts++; } } },
  });
  const request = apiCall.interceptors.request.handlers[0].fulfilled;
  const success = apiCall.interceptors.response.handlers[0].fulfilled;
  const failure = apiCall.interceptors.response.handlers[0].rejected;
  const config = await request({ headers: new axios.AxiosHeaders() });
  assert.equal(config.headers.Authorization, 'Bearer alice-token');
  user = { uid: 'bob', getIdToken: async () => 'bob-token' };
  assert.throws(() => success({ config }), /Account changed/);
  await assert.rejects(failure({ config, response: { status: 401 } }), /Account changed/);
  await assert.rejects(request(config), /Account changed/);
  assert.equal(signouts, 0);

  const networkError = Object.assign(new Error('offline'), { code: 'auth/network-request-failed' });
  user = { uid: 'alice', getIdToken: async () => { throw networkError; } };
  await assert.rejects(failure({ config: { ...config, _retried: false }, response: { status: 401 } }), /offline/);
  assert.equal(signouts, 0);
  user = { uid: 'alice', getIdToken: async () => { throw Object.assign(new Error('expired'), { code: 'auth/user-token-expired' }); } };
  await assert.rejects(failure({ config: { ...config, _retried: false }, response: { status: 401 } }), /expired/);
  assert.equal(signouts, 1);

  let resolveToken;
  user = { uid: 'alice', getIdToken: () => new Promise(resolve => { resolveToken = resolve; }) };
  const pending = request({ headers: new axios.AxiosHeaders() });
  user = { uid: 'bob', getIdToken: async () => 'bob-token' };
  resolveToken('old-token');
  await assert.rejects(pending, /Account changed/);
  console.log('Google account selection, cancellation, account-switch races, and refresh failure tests passed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
