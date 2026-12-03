import { initializeApp, getApps } from 'firebase/app';
import { getAuth, onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, signInWithPopup, GoogleAuthProvider } from 'firebase/auth';
import type { AuthAdapter } from './types';
export const configured = !!process.env.EXPO_PUBLIC_FIREBASE_API_KEY;
function instance() {
  const app = getApps()[0] ?? initializeApp({ apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN, projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID, appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID });
  return getAuth(app);
}
export const authAdapter: AuthAdapter = {
  subscribe: cb => configured ? onAuthStateChanged(instance(), cb) : (cb(null), () => {}),
  current: () => configured ? instance().currentUser : null,
  email: (email, password, signup) => signup ? createUserWithEmailAndPassword(instance(), email, password) : signInWithEmailAndPassword(instance(), email, password),
  google: () => {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    return signInWithPopup(instance(), provider);
  },
  signOut: () => signOut(instance()),
};
