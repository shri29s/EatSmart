import { useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { authAdapter, configured } from '@/auth/firebase';
import { errorMessage } from '@/services/api';
import { useAndroidBack } from '@/ui/BackNavigation';
import { Button, Field, Heading, Body, Label, Notice, Icon, colors } from '@/ui/primitives';
export function AuthScreen({ preview }: { preview: () => void }) {
  const [signup, setSignup] = useState(false);
  const schema = z.object({ email: z.string().trim().pipe(z.email('Enter a valid email address.')), password: z.string().min(signup ? 8 : 1, signup ? 'Use at least 8 characters.' : 'Enter your password.') });
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useAndroidBack(() => {
    if (busy) return true;
    if (signup) { setSignup(false); setError(''); return true; }
    return false;
  }, 10);
  const { control, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });
  async function run(action: () => Promise<unknown>) { if (inFlight.current) return; inFlight.current = true; setError(''); setBusy(true); try { await action(); } catch (e) { setError(errorMessage(e)); } finally { inFlight.current = false; setBusy(false); } }
  return <View style={{ gap: 18, paddingVertical: 10 }}>
    <View style={{ backgroundColor: colors.lime, borderRadius: 26, padding: 22, minHeight: 190, justifyContent: 'space-between' }}><Icon name="leaf" size={40} /><View><Label>SMALL CHOICES. BETTER EVERY DAY.</Label><Text style={{ color: colors.ink, fontSize: 28, lineHeight: 34, fontWeight: '700', letterSpacing: -1, marginTop: 12 }}>{'A healthier basket\nstarts here.'}</Text></View></View>
    <View style={{ gap: 8 }}><Heading>{signup ? 'Make room for better.' : 'Welcome to EatSmart.'}</Heading><Body>Turn your grocery receipts into a clearer picture of your shopping habits.</Body></View>
    {!configured && <Notice text="Sign-in is not configured in this build yet. You can explore the design with a clearly labeled sample basket." />}
    <Controller control={control} name="email" render={({ field }) => <Field label="Email address" value={field.value} onChangeText={field.onChange} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />} />
    {errors.email && <Notice error text={errors.email.message!} />}
    <Controller control={control} name="password" render={({ field }) => <Field label="Password" value={field.value} onChangeText={field.onChange} secureTextEntry autoComplete={signup ? 'new-password' : 'current-password'} placeholder="At least 8 characters" />} />
    {errors.password && <Notice error text={errors.password.message!} />}
    {error && <Notice error text={error} />}
    <Button title={busy ? 'Signing in…' : signup ? 'Create account' : 'Sign in'} disabled={!configured || busy} onPress={handleSubmit(v => run(() => authAdapter.email(v.email.trim(), v.password, signup)))} icon="arrow-forward" />
    <Button secondary title="Continue with Google" disabled={!configured || busy} onPress={() => run(authAdapter.google)} icon="logo-google" />
    <Button secondary title={signup ? 'Already a member? Sign in' : 'New here? Create an account'} disabled={busy} onPress={() => { setSignup(!signup); setError(''); }} />
    <Button secondary title="Explore a sample basket" onPress={preview} icon="eye-outline" />
  </View>;
}

