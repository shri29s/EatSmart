import { useState, useRef, useEffect } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMutation } from '@tanstack/react-query';
import { useSession } from '@/auth/Providers';
import { authAdapter } from '@/auth/firebase';
import { useMe, type ReceiptOut } from '@/api/hooks';
import { apiCall, errorMessage } from '@/services/api';
import { AuthScreen } from '@/features/AuthScreen';
import { ProfileScreen } from '@/features/ProfileScreen';
import { Home, Reports } from '@/features/Dashboard';
import { ScanScreen } from '@/features/ScanScreen';
import { ReceiptScreen } from '@/features/ReceiptScreen';
import { Body, Button, Card, Heading, Icon, Label, Loading, Notice, colors, s } from '@/ui/primitives';
import type { ComponentProps } from 'react';
import { useAndroidBack } from '@/ui/BackNavigation';
type Tab = 'Home' | 'Scan' | 'Reports' | 'Settings';
const tabs: { name: Tab; icon: ComponentProps<typeof Icon>['name'] }[] = [{ name: 'Home', icon: 'grid-outline' }, { name: 'Scan', icon: 'scan-outline' }, { name: 'Reports', icon: 'bar-chart-outline' }, { name: 'Settings', icon: 'options-outline' }];
export default function Index() {
  const { user, ready } = useSession(); const [demo, setDemo] = useState(false);
  const [tab, setTab] = useState<Tab>('Home'); const [receipt, setReceipt] = useState<ReceiptOut | null>(null);
  const scroll = useRef<ScrollView>(null); const wide = useWindowDimensions().width > 900;
  const history = useRef<Tab[]>([]);
  useEffect(() => { history.current = []; setReceipt(null); setTab('Home'); setDemo(false); }, [user?.uid]);
  function navigate(next: Tab) {
    if (next !== tab) history.current.push(tab);
    setTab(next); setReceipt(null); scroll.current?.scrollTo({ y: 0, animated: false });
  }
  function closeReceipt() { setReceipt(null); scroll.current?.scrollTo({ y: 0, animated: false }); }
  useAndroidBack(() => {
    if (receipt) { closeReceipt(); return true; }
    const previous = history.current.pop();
    if (previous) { setTab(previous); scroll.current?.scrollTo({ y: 0, animated: false }); return true; }
    if (tab !== 'Home') { setTab('Home'); return true; }
    if (demo) { setDemo(false); return true; }
    return false;
  });
  function open(r: ReceiptOut) {
    setReceipt(r);
    // Updating the open receipt (for example a food match) is not navigation.
    if (r.id !== receipt?.id) scroll.current?.scrollTo({ y: 0, animated: false });
  }
  const active = !!user || demo;
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <View style={[styles.header, wide && { paddingHorizontal: 56 }]}><View style={s.row}><View style={styles.logo}><Icon name="leaf" color={colors.lime} size={22} /></View><Text style={styles.wordmark}>eatsmart<Text style={{ color: '#7C9B54' }}>.</Text></Text></View>{active && <Text numberOfLines={1} style={[s.label, { flexShrink: 1, textAlign: 'right', fontSize: 10 }]}>{demo ? 'SAMPLE' : wide ? 'YOUR EVERYDAY COMPANION' : 'COMPANION'}</Text>}</View>
    <View style={{ flex: 1, flexDirection: 'row', width: '100%', maxWidth: 1250, alignSelf: 'center' }}>
      {wide && active && <View style={styles.sidebar}><Label>YOUR SPACE</Label>{tabs.map(t => <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: t.name === tab }} onPress={() => navigate(t.name)} style={[styles.sideTab, t.name === tab && { backgroundColor: colors.lime }]}><Icon name={t.icon} size={21} /><Text style={{ color: colors.ink, fontWeight: '600' }}>{t.name}</Text></Pressable>)}<View style={{ flex: 1 }} /><Body>Better habits begin with a little awareness.</Body></View>}
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: wide ? 40 : 20, paddingBottom: 48, width: '100%', maxWidth: 760, alignSelf: 'center', gap: 24 }}>
        {demo && <Notice text="Sample preview · Illustrative data only. Nothing here is saved to your account." />}
        {!ready ? <Loading /> : !active ? <AuthScreen preview={() => { setDemo(true); navigate('Home'); }} /> : user ? <AccountContent tab={tab} receipt={receipt} open={open} navigate={navigate} closeReceipt={closeReceipt} /> : <Content tab={tab} receipt={receipt} open={open} navigate={navigate} closeReceipt={closeReceipt} demo exitDemo={() => { setDemo(false); navigate('Home'); }} />}
      </ScrollView>
    </View>
    {!wide && active && <View style={styles.nav}>{tabs.map(t => <Pressable key={t.name} accessibilityRole="tab" accessibilityState={{ selected: tab === t.name }} onPress={() => navigate(t.name)} style={styles.navItem}><View style={[styles.navIcon, tab === t.name && { backgroundColor: colors.lime }]}><Icon name={t.icon} size={22} /></View><Text style={{ fontSize: 10, color: tab === t.name ? colors.ink : colors.muted, fontWeight: tab === t.name ? '700' : '400' }}>{t.name}</Text></Pressable>)}</View>}
  </SafeAreaView>;
}
type ContentProps = { tab: Tab; receipt: ReceiptOut | null; open: (r: ReceiptOut) => void; navigate: (t: Tab) => void; closeReceipt: () => void; demo?: boolean; exitDemo?: () => void };
function AccountContent(props: ContentProps) {
  const me = useMe();
  if (me.isPending) return <Loading />;
  if (me.error) return <><Notice error text={errorMessage(me.error)} /><Button title="Retry connection" onPress={() => me.refetch()} /><Button secondary title="Sign out" onPress={() => authAdapter.signOut()} /></>;
  if (!me.data?.profile) return <ProfileScreen done={() => props.navigate('Home')} />;
  if (props.tab === 'Settings') return <Settings profile={me.data.profile} />;
  return <Content {...props} />;
}
function Content({ tab, receipt, open, navigate, closeReceipt, demo = false, exitDemo }: ContentProps) {
  if (receipt) return <ReceiptScreen key={receipt.id} receipt={receipt} update={open} back={closeReceipt} demo={demo} />;
  if (tab === 'Home') return <Home demo={demo} scan={() => navigate('Scan')} open={open} report={() => navigate('Reports')} />;
  if (tab === 'Scan') return <ScanScreen open={open} demo={demo} />;
  if (tab === 'Reports') return <Reports demo={demo} />;
  return <><Heading>A little more you.</Heading><Card><Label>SAMPLE MODE</Label><Body>Sign in to save receipts, set your preferences, and see your own shopping story.</Body><Button title="Back to sign in" onPress={exitDemo!} /></Card></>;
}
function Settings({ profile }: { profile: NonNullable<ReturnType<typeof useMe>['data']>['profile'] }) {
  const [editing, setEditing] = useState(false); const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const remove = useMutation({ mutationFn: () => apiCall.delete('/me'), onSuccess: () => authAdapter.signOut() });
  useAndroidBack(() => {
    if (remove.isPending) return true;
    if (deleting) { setDeleting(false); return true; }
    if (editing) { setEditing(false); return true; }
    return false;
  }, 10);
  if (editing) return <><Button secondary title="Back to settings" onPress={() => setEditing(false)} /><ProfileScreen initial={profile} done={() => setEditing(false)} /></>;
  return <View style={{ gap: 22 }}><Label>MAKE IT YOURS</Label><Heading>Your preferences.</Heading><Card><Label>YOUR ACCOUNT</Label><Text style={s.title}>{authAdapter.current()?.email || 'EatSmart member'}</Text><Body>Goal: {profile?.goal.replaceAll('_', ' ')}{profile?.allergies?.length ? `\nFlagged ingredients: ${profile.allergies.join(', ')}` : '\nNo allergy preferences added'}</Body><Button secondary title="Edit profile & preferences" icon="person-outline" onPress={() => setEditing(true)} /></Card><Card><Label>ABOUT YOUR SCORES</Label><Body>Scores compare foods using nutrition per 100 g, personalized according to your age, sex, and dietary goal.</Body><Body>Receipt text is processed by our extraction provider. Photos stay on your device. Your saved receipts are visible only to your account.</Body></Card><Button secondary title="Sign out" icon="log-out-outline" onPress={async () => { try { await authAdapter.signOut(); } catch (e) { setError(errorMessage(e)); } }} />
    <Card><Label>ACCOUNT DATA</Label><Body>Deleting your account permanently removes your profile and every saved receipt.</Body>{deleting ? <><Notice error text="Delete your account and all receipts permanently? This cannot be undone." /><Button title={remove.isPending ? 'Deleting…' : 'Yes, delete my account'} disabled={remove.isPending} onPress={() => remove.mutate()} /><Button secondary title="Keep my account" disabled={remove.isPending} onPress={() => setDeleting(false)} /></> : <Button secondary title="Delete account" onPress={() => setDeleting(true)} />}</Card>{(error || remove.error) && <Notice error text={error || errorMessage(remove.error)} />}
  </View>;
}
const styles = StyleSheet.create({ header: { paddingHorizontal: 18, paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }, logo: { height: 34, width: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink }, wordmark: { color: colors.ink, fontSize: 24, fontWeight: '700', letterSpacing: -1.2 }, sidebar: { width: 235, padding: 28, gap: 12, borderRightWidth: 1, borderColor: colors.line }, sideTab: { padding: 16, flexDirection: 'row', gap: 15, alignItems: 'center', borderRadius: 15 }, nav: { flexDirection: 'row', paddingTop: 6, paddingBottom: 8, backgroundColor: '#FFF', borderTopWidth: 1, borderColor: colors.line }, navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, minHeight: 52 }, navIcon: { borderRadius: 14, paddingHorizontal: 16, paddingVertical: 5 } });
