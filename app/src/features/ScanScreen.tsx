import { useRef, useState } from 'react';
import { View, Text, Image, Platform, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useQueryClient } from '@tanstack/react-query';
import { apiCall, errorMessage } from '@/services/api';
import { extractReceiptText, rotateImage } from '@/services/ocrService';
import type { ReceiptOut } from '@/api/hooks';
import { useAndroidBack } from '@/ui/BackNavigation';
import { Body, Button, Card, Field, Heading, Icon, Label, Notice, colors, s } from '@/ui/primitives';
export function ScanScreen({ open, demo }: { open: (r: ReceiptOut) => void; demo: boolean }) {
  const [image, setImage] = useState(''); const [raw, setRaw] = useState(''); const [store, setStore] = useState('');
  const [error, setError] = useState(''); const [step, setStep] = useState(''); const [denied, setDenied] = useState(false);
  const client = useQueryClient();
  const submitting = useRef(false);
  useAndroidBack(() => submitting.current, 20);
  async function pick(camera: boolean) {
    setError(''); setDenied(false);
    try {
      if (camera) { const permission = await ImagePicker.requestCameraPermissionsAsync(); if (!permission.granted) { setDenied(true); setError('Camera access is off. Choose a photo from your library, paste text, or enable camera access in Settings.'); return; } }
      const result = camera ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
      if (result.canceled) return;
      const context = ImageManipulator.manipulate(result.assets[0].uri);
      if (result.assets[0].width > 3000) context.resize({ width: 3000 });
      const ref = await context.renderAsync();
      const compressed = await ref.saveAsync({ compress: 1, format: SaveFormat.JPEG });
      setImage(compressed.uri); setRaw('');
    } catch (e) { setError(errorMessage(e)); }
  }
  async function submit(photo?: string) {
    if (submitting.current) return;
    submitting.current = true;
    setError('');
    try {
      let text = photo ? '' : raw;
      if (!text.trim() && (photo || image)) { setStep('Reading text on your device…'); text = await extractReceiptText(photo || image); }
      if (!text.trim()) throw new Error('No readable text found. Try a sharper photo, or paste the receipt text below.');
      setStep('Finding items and matching nutrition…');
      const receipt = (await apiCall.post<ReceiptOut>('/receipts', { raw_ocr_text: text, store_name: store.trim() || 'Grocery receipt' }, { timeout: 180000 })).data;
      await client.invalidateQueries({ queryKey: ['receipts'] }); open(receipt);
    } catch (e) { setError(errorMessage(e)); } finally { submitting.current = false; setStep(''); }
  }
  return <View style={{ gap: 22 }}><Label>FROM PAPER TO PERSPECTIVE</Label><Heading>Meet your basket.</Heading><Body>Keep the whole receipt in frame. Good light and a flat surface make all the difference.</Body>
    <View style={{ backgroundColor: '#E8EEDC', borderRadius: 22, padding: 18, minHeight: 240, justifyContent: 'center', alignItems: 'center' }}>{image ? <Image accessibilityLabel="Selected receipt" source={{ uri: image }} style={{ width: '100%', height: 240, resizeMode: 'contain' }} /> : <View style={{ width: 175, padding: 18, borderWidth: 2, borderStyle: 'dashed', borderColor: '#779469', borderRadius: 16, gap: 10, alignItems: 'center' }}><Icon name="receipt-outline" size={44} /><Text style={{ color: colors.ink, fontWeight: '600', fontSize: 13 }}>YOUR RECEIPT</Text>{[90, 110, 80, 110].map((w, i) => <View key={i} style={{ height: 4, width: w, borderRadius: 2, backgroundColor: '#BCCCAE' }} />)}<Text style={{ color: colors.muted, fontSize: 10 }}>ALL FOUR CORNERS IN FRAME</Text></View>}</View>
    {demo && <Notice text="Sample mode: sign in to scan and save your own receipts." />}
    <View style={s.row}><View style={{ flex: 1 }}><Button title="Camera" icon="camera-outline" onPress={() => pick(true)} disabled={!!step || demo} /></View><View style={{ flex: 1 }}><Button secondary title="Gallery" icon="images-outline" onPress={() => pick(false)} disabled={!!step || demo} /></View></View>
    {!!image && <Button secondary title="Rotate receipt" disabled={!!step} icon="refresh-outline" onPress={async () => { try { setImage(await rotateImage(image, 90)); setRaw(''); } catch (e) { setError(errorMessage(e)); } }} />}
    <Card><Field label="Store name (optional)" value={store} onChangeText={setStore} placeholder="Your neighborhood market" /><Field label={Platform.OS === 'web' ? 'Paste receipt text (web preview)' : 'Receipt text (optional alternative)'} value={raw} onChangeText={setRaw} multiline placeholder="Paste text here, or use a photo above…" /><Body>Only receipt text is sent for analysis. Your photo stays on your device.</Body></Card>
    {Platform.OS === 'web' && <Notice text="Photo text recognition runs in the Android or iOS development build. Paste receipt text to use this flow on the web." />}
    {error && <Notice error text={error} />}{denied && <Button secondary title="Open device settings" onPress={() => Linking.openSettings()} />}
    <Button title={step || 'Continue'} icon="arrow-forward" disabled={demo || !!step || (!raw.trim() && (!image || Platform.OS === 'web'))} onPress={() => submit()} />
    <Body>Use the original receipt photo rather than a photo of a screen. Crop out browser controls and keep small print sharp. Items and nutrition appear automatically. You can correct anything afterward.</Body>
  </View>;
}
