import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Providers } from '@/auth/Providers';
import { BackNavigation } from '@/ui/BackNavigation';
export default function RootLayout() {
  return <GestureHandlerRootView style={{ flex: 1 }}><SafeAreaProvider><BackNavigation><Providers><StatusBar style="dark" /><Stack screenOptions={{ headerShown: false }} /></Providers></BackNavigation></SafeAreaProvider></GestureHandlerRootView>;
}
