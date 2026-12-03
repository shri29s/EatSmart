import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
export const colors = { bg: '#F7F7EF', paper: '#FFFFFF', ink: '#183E32', muted: '#737C70', green: '#246748', lime: '#D8EC9C', line: '#E5E8DC', healthy: '#4D8052', moderate: '#C58B35', unhealthy: '#C36551', unknown: '#87918D' };
export function Icon({ name, size = 22, color = colors.ink }: { name: ComponentProps<typeof Ionicons>['name']; size?: number; color?: string }) { return <Ionicons name={name} size={size} color={color} />; }
export function Label({ children }: PropsWithChildren) { return <Text style={s.label}>{children}</Text>; }
export function Heading({ children }: PropsWithChildren) { return <Text style={s.heading}>{children}</Text>; }
export function Body({ children }: PropsWithChildren) { return <Text style={s.body}>{children}</Text>; }
export function Card({ children }: PropsWithChildren) { return <View style={s.card}>{children}</View>; }
export function Button({ title, onPress, secondary = false, disabled = false, icon }: { title: string; onPress: () => void; secondary?: boolean; disabled?: boolean; icon?: ComponentProps<typeof Ionicons>['name'] }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, secondary && s.secondary, { opacity: disabled ? .45 : pressed ? .75 : 1 }]}>{icon && <Icon name={icon} color={secondary ? colors.ink : '#FFF'} size={20} />}<Text style={[s.buttonText, secondary && { color: colors.ink }]}>{title}</Text></Pressable>;
}
export function Field({ label, ...props }: TextInputProps & { label: string }) { return <View style={{ gap: 7 }}><Text style={s.fieldLabel}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor="#92998D" {...props} style={[s.input, props.multiline && { minHeight: 120, textAlignVertical: 'top' }, props.style]} /></View>; }
export function Notice({ text, error = false }: { text: string; error?: boolean }) { return <View accessibilityRole={error ? 'alert' : 'text'} style={[s.notice, error && { backgroundColor: '#FBEAE4' }]}><Icon name={error ? 'alert-circle-outline' : 'information-circle-outline'} size={20} /><Text style={[s.body, { flex: 1, color: colors.ink }]}>{text}</Text></View>; }
export function Loading() { return <View style={{ padding: 40, alignItems: 'center', gap: 14 }}><ActivityIndicator color={colors.green} /><Body>Getting things ready…</Body></View>; }
export function Empty({ title, detail }: { title: string; detail: string }) { return <Card><Icon name="leaf-outline" size={32} /><Text style={s.title}>{title}</Text><Body>{detail}</Body></Card>; }
export function Score({ value, bucket }: { value?: number | null; bucket?: string }) { const label = bucket || (value == null ? 'unknown' : value >= 70 ? 'healthy' : value >= 40 ? 'moderate' : 'unhealthy'); return <View style={[s.badge, { backgroundColor: `${colors[label as keyof typeof colors] || colors.unknown}18` }]}><Text style={{ fontSize: 12, fontWeight: '700', color: colors.ink }}>{value == null ? '—' : Math.round(value)} · {label.charAt(0).toUpperCase() + label.slice(1)}</Text></View>; }
export const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const s = StyleSheet.create({
  card: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 24, padding: 22, gap: 16 },
  heading: { color: colors.ink, fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -1.1 },
  title: { color: colors.ink, fontSize: 19, fontWeight: '600', letterSpacing: -.4 },
  label: { color: colors.muted, fontSize: 11, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
  body: { color: colors.muted, fontSize: 14, lineHeight: 22 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  button: { minHeight: 52, paddingHorizontal: 20, paddingVertical: 14, borderRadius: 16, backgroundColor: colors.green, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  secondary: { backgroundColor: '#ECF0E4', borderWidth: 1, borderColor: colors.line },
  buttonText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.ink },
  input: { minHeight: 50, borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 14, color: colors.ink, backgroundColor: '#FAFBF7', fontSize: 15 },
  notice: { flexDirection: 'row', gap: 12, backgroundColor: '#EBF0E0', padding: 16, borderRadius: 16 },
  badge: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, alignSelf: 'flex-start' },
});
