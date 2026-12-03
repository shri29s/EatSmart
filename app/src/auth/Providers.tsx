import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { authAdapter } from './firebase';
import type { AuthUser } from './types';
const client = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30000 }, mutations: { retry: false } } });
const Context = createContext<{ user: AuthUser | null; ready: boolean }>({ user: null, ready: false });
export const useSession = () => useContext(Context);
export function Providers({ children }: PropsWithChildren) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => authAdapter.subscribe(next => { client.clear(); setUser(next); setReady(true); }), []);
  return <QueryClientProvider client={client}><Context.Provider key={user?.uid || 'signed-out'} value={{ user, ready }}>{children}</Context.Provider></QueryClientProvider>;
}
