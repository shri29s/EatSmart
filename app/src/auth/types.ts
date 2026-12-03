export type AuthUser = { uid: string; email: string | null; getIdToken: (refresh?: boolean) => Promise<string> };
export type AuthAdapter = {
  subscribe: (callback: (user: AuthUser | null) => void) => () => void;
  email: (email: string, password: string, signup: boolean) => Promise<unknown>;
  google: () => Promise<unknown>;
  signOut: () => Promise<void>;
  current: () => AuthUser | null;
};
