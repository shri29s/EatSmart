import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiCall, errorMessage } from '@/services/api';
import type { Profile } from '@/api/hooks';
import { Body, Button, Card, Field, Heading, Label, Notice, s, colors } from '@/ui/primitives';
import { useAndroidBack } from '@/ui/BackNavigation';
export function ProfileScreen({ initial, done }: { initial?: Profile | null; done: () => void }) {
  const [age, setAge] = useState(initial ? String(initial.age) : '');
  const [sex, setSex] = useState<Profile['sex']>(initial?.sex || 'other');
  const [goal, setGoal] = useState<Profile['goal']>(initial?.goal || 'balanced');
  const [allergies, setAllergies] = useState((initial?.allergies || []).join(', '));
  const [validation, setValidation] = useState('');
  const client = useQueryClient();
  const save = useMutation({ mutationFn: (body: Profile) => apiCall.put('/me/profile', body), onSuccess: async () => { await client.invalidateQueries(); done(); } });
  useAndroidBack(() => save.isPending, 20);
  const goals: [Profile['goal'], string, string][] = [['balanced', 'A balanced basket', 'A little more variety, every shop'], ['less_sugar', 'Less added sugar', 'Be more mindful of sweet purchases'], ['more_protein', 'More protein', 'Make room for protein-rich foods'], ['heart_health', 'Heart-conscious choices', 'Pay attention to salt and saturated fat']];
  return <View style={{ gap: 16 }}><Label>YOUR EVERYDAY PREFERENCES</Label><Heading>{initial ? 'Make it yours.' : 'Let’s get to know you.'}</Heading><Body>Your preferences help us personalize your food scores, recommendations, and allergen warnings. You can change these anytime.</Body>
    <Card><Field label="Age" value={age} onChangeText={setAge} keyboardType="number-pad" placeholder="Your age (13–120)" /><Label>Sex</Label><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{(['female', 'male', 'other'] as const).map(v => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: sex === v }} onPress={() => setSex(v)} style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 12, backgroundColor: sex === v ? colors.lime : colors.bg }}><Text style={{ color: colors.ink, textTransform: 'capitalize' }}>{v === 'other' ? 'Prefer not to say' : v}</Text></Pressable>)}</View></Card>
    <Label>What would you like to focus on?</Label>{goals.map(([v, title, detail]) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: goal === v }} onPress={() => setGoal(v)} style={[s.card, { borderColor: goal === v ? colors.green : colors.line, backgroundColor: goal === v ? '#EDF3E4' : '#FFF', gap: 4, padding: 14 }]}><Text style={s.title}>{title}</Text><Body>{detail}</Body></Pressable>)}
    <Card><Field label="Allergies or ingredients to flag" value={allergies} onChangeText={setAllergies} placeholder="e.g. milk, nuts, gluten" /><Body>Separate with commas. Warnings use food names and may miss ingredients. Always check the product label.</Body></Card>
    {(validation || save.error) && <Notice error text={validation || errorMessage(save.error)} />}
    <Button title={save.isPending ? 'Saving…' : 'Save preferences'} disabled={save.isPending} onPress={() => { const n = Number(age); if (!Number.isInteger(n) || n < 13 || n > 120) { setValidation('Enter an age between 13 and 120.'); return; } setValidation(''); save.mutate({ age: n, sex, goal, allergies: allergies.split(',').map(a => a.trim()).filter(Boolean) }); }} />
  </View>;
}
