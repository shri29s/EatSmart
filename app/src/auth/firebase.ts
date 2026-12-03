import type { AuthAdapter } from './types';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, GoogleAuthProvider, signInWithCredential } from '@react-native-firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';
export const configured = process.env.EXPO_PUBLIC_FIREBASE_ENABLED === 'true';
export const authAdapter: AuthAdapter = {
  subscribe: cb => configured ? onAuthStateChanged(getAuth(), cb) : (cb(null), () => {}),
  current: () => configured ? getAuth().currentUser : null,
  email: (email, password, signup) => signup ? createUserWithEmailAndPassword(getAuth(), email, password) : signInWithEmailAndPassword(getAuth(), email, password),
  google: async () => {
    GoogleSignin.configure({ webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID });
    await GoogleSignin.hasPlayServices();
    // Firebase sign-out does not clear the Google SDK's remembered account.
    // Clear that selection before an explicit sign-in, without revoking access.
    await GoogleSignin.signOut();
    const result = await GoogleSignin.signIn();
    if (result.type !== 'success' || !result.data.idToken) throw new Error('Google sign-in was canceled.');
    return signInWithCredential(getAuth(), GoogleAuthProvider.credential(result.data.idToken));
  },
  signOut: () => signOut(getAuth()),
};
