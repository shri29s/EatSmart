import { useState } from 'react';
import { Alert, View, Text } from 'react-native';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { ReceiptOut, ItemInput } from '@/api/hooks';
import { apiCall, errorMessage } from '@/services/api';
import { SpendSplit } from './Dashboard';
import { validDate } from './reportPeriod';
import { ReceiptItemCard } from './ReceiptItemCard';
import { useAndroidBack } from '@/ui/BackNavigation';
import { Body, Button, Card, Field, Heading, Label, Notice, Score, s, money } from '@/ui/primitives';
type Draft = { id?: string; name: string; raw_name: string; quantity: string; price: string; unit: string };
const toDrafts = (receipt: ReceiptOut): Draft[] => (receipt.items || []).map(i => ({ id: i.id, name: i.name, raw_name: i.raw_name || i.name, quantity: String(i.quantity ?? 1), price: i.price == null ? '' : String(i.price), unit: i.unit || 'pcs' }));
export function ReceiptScreen({ receipt, update, back, demo }: { receipt: ReceiptOut; update: (r: ReceiptOut) => void; back: () => void; demo: boolean }) {
  const [editing, setEditing] = useState(false);
  const [drafts, setDrafts] = useState<Draft[]>(() => toDrafts(receipt));
  const [validation, setValidation] = useState('');
  const [spendingOpen, setSpendingOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [purchaseDate, setPurchaseDate] = useState(receipt.purchased_at || '');
  const [retryingExtraction, setRetryingExtraction] = useState(false);
  const client = useQueryClient();
  async function received(data: ReceiptOut) { update(data); setEditing(false); await client.invalidateQueries(); }
  const confirm = useMutation({ mutationFn: async (items: ItemInput[]) => (await apiCall.put<ReceiptOut>(`/receipts/${receipt.id}/items`, { items, purchased_at: purchaseDate })).data, onSuccess: received });
  const match = useMutation({ mutationFn: async ({ item, food }: { item: string; food: number | null }) => (await apiCall.post<ReceiptOut>(`/receipts/${receipt.id}/items/${item}/match`, { food_id: food })).data, onSuccess: received });
  const remove = useMutation({ mutationFn: () => apiCall.delete(`/receipts/${receipt.id}`), onSuccess: async () => { await client.invalidateQueries(); back(); } });
  const extract = useMutation({ mutationFn: async () => (await apiCall.post<ReceiptOut>(`/receipts/${receipt.id}/extract`)).data, onSuccess: async data => { update(data); setDrafts(toDrafts(data)); setRetryingExtraction(false); setEditing(false); await client.invalidateQueries(); } });
  const busy = confirm.isPending || match.isPending || remove.isPending || extract.isPending;
  useAndroidBack(() => {
    if (busy) return true;
    if (deleting) { setDeleting(false); return true; }
    if (retryingExtraction) { setRetryingExtraction(false); return true; }
    if (editing) {
      const reviewed = ['confirmed', 'scored'].includes(receipt.status);
      const leave = () => {
        setDrafts(toDrafts(receipt)); setPurchaseDate(receipt.purchased_at || '');
        if (reviewed) setEditing(false); else back();
      };
      if (JSON.stringify(drafts) !== JSON.stringify(toDrafts(receipt)) || purchaseDate !== receipt.purchased_at) {
        Alert.alert('Discard changes?', 'Your unsaved receipt edits will be lost.', [{ text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: leave }]);
        return true;
      }
      if (reviewed) { leave(); return true; }
    }
    return false;
  }, 20);
  const edit = (index: number, key: keyof Draft, value: string) => setDrafts(items => items.map((i, n) => n === index ? { ...i, [key]: value } : i));
  function save() {
    if (!validDate(purchaseDate)) { setValidation('Enter a valid purchase date as YYYY-MM-DD.'); return; }
    if (!drafts.length) { setValidation('Add at least one item before saving.'); return; }
    const invalid = drafts.some(i => !i.name.trim() || !Number.isFinite(Number(i.quantity)) || Number(i.quantity) <= 0 || (i.price.trim() !== '' && (!Number.isFinite(Number(i.price)) || Number(i.price) < 0)));
    if (invalid) { setValidation('Each item needs a name, a positive quantity, and a valid non-negative price (or leave price blank).'); return; }
    setValidation(''); confirm.mutate(drafts.map(i => ({ ...i, name: i.name.trim(), quantity: Number(i.quantity), price: i.price.trim() === '' ? null : Number(i.price) })));
  }
  const total = (receipt.items || []).reduce((sum, item) => sum + (item.price || 0), 0);
  const buckets: Record<string, number> = { healthy: 0, moderate: 0, unhealthy: 0, unknown: 0 };
  for (const item of receipt.items || []) buckets[item.bucket || 'unknown'] += item.price || 0;
  const spending = { total, buckets, percentages: Object.fromEntries(Object.entries(buckets).map(([key, value]) => [key, total ? Math.round(value / total * 1000) / 10 : 0])), unpriced_items: (receipt.items || []).filter(i => i.price == null).length, change_percent: null };
  return <View style={{ gap: 16 }}><Button secondary title="Back" disabled={busy} onPress={back} /><Label>{editing ? 'OPTIONAL CORRECTIONS' : 'YOUR RECEIPT, UNDERSTOOD'}</Label><Heading>{editing ? 'Edit receipt' : receipt.store_name}</Heading><Body>{editing ? 'Correct names, quantities, and line totals. Leave a price blank if it’s not on the receipt.' : `${receipt.purchased_at} · ${receipt.items?.length || 0} items · ${receipt.status}`}</Body>
    {receipt.notice && <Notice text={receipt.notice} />}
    {editing && <Card><Field label="Purchase date (YYYY-MM-DD)" value={purchaseDate} onChangeText={setPurchaseDate} placeholder="2026-11-05" /><Body>Spending appears in the week and month of this date, which may have been read from the receipt. Correct it here if needed.</Body></Card>}
    {editing && !['confirmed', 'scored'].includes(receipt.status) && !demo && <Card><Button secondary title="Try extraction again" disabled={busy} onPress={() => setRetryingExtraction(true)} />{retryingExtraction && <><Notice text="This replaces the item draft with a new extraction from the saved receipt text." /><Button title={extract.isPending ? 'Extracting…' : 'Replace draft & extract'} disabled={busy} onPress={() => extract.mutate()} /><Button secondary title="Keep current draft" disabled={busy} onPress={() => setRetryingExtraction(false)} /></>}</Card>}
    {editing && <Button secondary title="Cancel edits" disabled={busy} onPress={() => setEditing(false)} />}
    {editing ? <>{drafts.map((item, i) => <Card key={i}><View style={s.between}><Label>ITEM {i + 1}</Label><Button secondary title="Remove" disabled={busy} onPress={() => setDrafts(d => d.filter((_, n) => n !== i))} /></View><Field label="Item name" value={item.name} onChangeText={v => edit(i, 'name', v)} /><View style={s.row}><View style={{ flex: 1 }}><Field label="Quantity" value={item.quantity} onChangeText={v => edit(i, 'quantity', v)} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><Field label="Line total (₹)" value={item.price} onChangeText={v => edit(i, 'price', v)} keyboardType="decimal-pad" placeholder="Not printed" /></View></View><Field label="Unit" value={item.unit} onChangeText={v => edit(i, 'unit', v)} /></Card>)}<Button secondary title="Add an item" icon="add" disabled={busy || drafts.length >= 100} onPress={() => setDrafts(d => [...d, { name: '', raw_name: '', quantity: '1', price: '', unit: 'pcs' }])} />{validation && <Notice error text={validation} />}<Button title={confirm.isPending ? 'Matching foods & scoring…' : 'Save changes & update nutrition'} disabled={busy || demo} onPress={save} /></> : <>
      <Card><View style={[s.between, { alignItems: 'flex-start' }]}><View style={{ flex: 1, gap: 4, marginRight: 8 }}><Label>RECEIPT TOTAL</Label><Text numberOfLines={1} adjustsFontSizeToFit style={[s.title, { fontSize: 24 }]}>{money(total)}</Text></View><Score value={receipt.score} /></View><Button secondary title={spendingOpen ? 'Hide spending breakdown' : 'Spending breakdown'} onPress={() => setSpendingOpen(!spendingOpen)} />{spendingOpen && <SpendSplit spending={spending} />}</Card>
      {(receipt.items || []).map(item => <ReceiptItemCard key={item.id} item={item} disabled={busy || demo} select={food => match.mutate({ item: item.id, food })} />)}
      <Button secondary title="Edit items (optional)" disabled={demo || busy} onPress={() => { setDrafts(toDrafts(receipt)); setEditing(true); }} /><Body>Scores use nutrition per 100 g. They do not measure serving size or dietary intake. Allergen checks may miss ingredients.</Body>
    </>}
    {!demo && <Card><Label>DELETE RECEIPT</Label>{deleting ? <><Notice error text="Permanently delete this receipt and remove it from your reports?" /><Button title={remove.isPending ? 'Deleting…' : 'Yes, delete receipt'} disabled={busy} onPress={() => remove.mutate()} /><Button secondary title="Keep receipt" disabled={busy} onPress={() => setDeleting(false)} /></> : <Button secondary title="Delete receipt" disabled={busy} onPress={() => setDeleting(true)} />}</Card>}
    {(confirm.error || match.error || remove.error || extract.error) && <Notice error text={errorMessage(confirm.error || match.error || remove.error || extract.error)} />}
  </View>;
}
