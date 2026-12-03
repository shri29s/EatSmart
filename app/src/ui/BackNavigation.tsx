import { createContext, useCallback, useContext, useEffect, useRef, type PropsWithChildren } from 'react';
import { BackHandler } from 'react-native';
import { useFocusEffect } from 'expo-router';

type Entry = { handler: () => boolean; priority: number };
type Register = (entry: Entry) => () => void;
const Context = createContext<Register>(() => () => {});

export function BackNavigation({ children }: PropsWithChildren) {
  const entries = useRef(new Set<Entry>());
  const register = useCallback<Register>(entry => {
    entries.current.add(entry);
    return () => { entries.current.delete(entry); };
  }, []);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      for (const entry of [...entries.current].sort((a, b) => b.priority - a.priority)) {
        if (entry.handler()) return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, []);
  return <Context.Provider value={register}>{children}</Context.Provider>;
}

// One native listener dispatches nested actions before screen navigation.
export function useAndroidBack(handler: () => boolean, priority = 0) {
  const register = useContext(Context);
  const latest = useRef(handler);
  latest.current = handler;
  useFocusEffect(useCallback(() => register({ handler: () => latest.current(), priority }), [register, priority]));
}
