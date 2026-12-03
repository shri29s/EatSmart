import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import type { Item } from '@/api/hooks';
import { Body, Icon, Notice, Score, colors, money, s } from '@/ui/primitives';
import { uniqueFoodChoices } from './foodChoices';

const nutrients: Record<string, string> = { energy_kj: 'Energy (kJ)', sugars_g: 'Sugars (g)', sat_fat_g: 'Sat. fat (g)', sodium_mg: 'Sodium (mg)', fiber_g: 'Fibre (g)', protein_g: 'Protein (g)' };
export function ReceiptItemCard({ item, disabled, select }: { item: Item; disabled: boolean; select: (food: number | null) => void }) {
  const [choicesOpen, setChoicesOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const choices = uniqueFoodChoices(item.suggestions || [], item.match_id);
  const selected = item.suggestions?.find(food => food.id === item.match_id);
  return <View style={{ backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line, borderRadius: 18, padding: 16, gap: 10 }}>
    <View style={s.between}><Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.ink }}>{item.name}</Text><Text style={{ color: colors.ink, fontWeight: '600' }}>{item.price == null ? 'No price' : money(item.price)}</Text></View>
    <View style={s.between}><Text style={{ color: colors.muted, fontSize: 13 }}>{item.quantity} {item.unit || 'pcs'}</Text><Score value={item.score} bucket={item.bucket} /></View>
    {!selected && <Body>Nutrition unresolved. You can continue without correcting this item.</Body>}
    {!!item.allergen_warnings?.length && <Notice error text={`Possible allergen: ${item.allergen_warnings.join(', ')}. Check the label.`} />}
    <View style={{ flexDirection: 'row', gap: 16, flexWrap: 'wrap' }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: choicesOpen }} onPress={() => setChoicesOpen(!choicesOpen)} style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={{ color: colors.green, fontWeight: '600', fontSize: 13 }}>{selected ? 'Change food match' : 'Resolve match (optional)'}</Text><Icon name={choicesOpen ? 'chevron-up' : 'chevron-down'} size={16} /></Pressable>
      {selected && <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }} onPress={() => setDetailsOpen(!detailsOpen)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.muted, fontSize: 13 }}>{detailsOpen ? 'Hide nutrients' : 'Nutrition details'}</Text></Pressable>}
    </View>
    {choicesOpen && <View style={{ gap: 4 }}><Body>Match the food and preparation you bought.</Body>
      {choices.map(food => <Pressable key={food.id} accessibilityRole="radio" accessibilityLabel={`${food.name}, ${food.score == null ? 'score unavailable' : `${food.score} out of 100`}, ${food.bucket}`} accessibilityState={{ checked: item.match_id === food.id, disabled }} disabled={disabled || item.match_id === food.id} onPress={() => select(food.id)} style={({ pressed }) => ({ paddingVertical: 12, paddingHorizontal: 10, borderRadius: 12, borderWidth: 1, borderColor: item.match_id === food.id ? colors.green : colors.line, backgroundColor: item.match_id === food.id ? '#F0F5E8' : colors.paper, gap: 8, opacity: pressed ? 0.65 : 1 })}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}><Icon name={item.match_id === food.id ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={item.match_id === food.id ? colors.green : colors.muted} /><Text style={{ flex: 1, color: colors.ink, fontSize: 14 }}>{food.name}</Text></View>
        <View style={s.between}><Score value={food.score} bucket={food.bucket} /><Text style={{ color: colors.muted, fontSize: 12 }}>{Object.keys(food.nutrients).length}/6 nutrients</Text></View>
      </Pressable>)}
      {!choices.length && <Body>No matches yet. You can optionally edit this item with a clearer food name.</Body>}
      {selected && <Pressable accessibilityRole="button" disabled={disabled} onPress={() => select(null)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.muted, fontSize: 13 }}>Remove incorrect match</Text></Pressable>}
    </View>}
    {detailsOpen && selected && <View style={{ gap: 8, borderTopWidth: 1, borderColor: colors.line, paddingTop: 12 }}><Body>{selected.name} · per 100 g</Body>{Object.entries(nutrients).map(([key, label]) => <View key={key} style={s.between}><Text style={{ color: colors.muted, fontSize: 13 }}>{label}</Text><Text style={{ color: colors.ink, fontSize: 13 }}>{selected.nutrients[key] ?? 'Not available'}</Text></View>)}{item.score == null && <Body>Missing nutrients exclude this item from the score, but its price still counts.</Body>}</View>}
  </View>;
}
