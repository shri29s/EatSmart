import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import type { ReceiptOut, Report } from '@/api/hooks';
import { Body, Card, Icon, Label, Notice, colors, money, s } from '@/ui/primitives';
import {
  foodSwaps,
  proactiveSwaps,
  calculateSwapImpact,
  previousSpend,
  SWAP_SOURCE,
  type SwapItem,
} from './basketInsights';

function Bar({ label, value, max, caption, color = colors.green }: { label: string; value: number; max: number; caption: string; color?: string }) {
  const width = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <View accessible accessibilityLabel={`${label}: ${caption}`} style={{ gap: 8 }}>
      <View style={[s.between, { alignItems: 'flex-start' }]}>
        <Text numberOfLines={1} style={{ flex: 1, color: colors.ink, fontSize: 14, marginRight: 8 }}>
          {label}
        </Text>
        <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 14, flexShrink: 0 }}>
          {caption}
        </Text>
      </View>
      <View style={{ height: 12, borderRadius: 6, backgroundColor: colors.line, overflow: 'hidden' }}>
        <View style={{ height: '100%', width: `${width}%`, borderRadius: 6, backgroundColor: color }} />
      </View>
    </View>
  );
}

export function CoverageChart({ report }: { report: Report }) {
  const total = report.total_items ?? 0;
  const scored = Math.min(total, Math.max(0, report.scored_items ?? 0));
  return (
    <Card>
      <View style={s.between}>
        <Label>BEHIND YOUR SCORE</Label>
        <Icon name="analytics-outline" size={20} />
      </View>
      <Text style={s.title}>How much of your basket is known?</Text>
      {total > 0 ? (
        <>
          <Bar label="Items with a nutrition score" value={scored} max={total} caption={`${Math.round((scored / total) * 100)}%`} />
          <View style={s.between}>
            <Body>{scored} scored</Body>
            <Body>{total - scored} unscored · {total} total</Body>
          </View>
          <Body>More matched items give a fuller picture of your purchases.</Body>
        </>
      ) : (
        <Body>Review a receipt to see your nutrition-data coverage.</Body>
      )}
    </Card>
  );
}

export function SpendingComparison({ report }: { report: Report }) {
  const previous = previousSpend(report.spending.total, report.spending.change_percent);
  const max = Math.max(report.spending.total, previous ?? 0);
  return (
    <Card>
      <Label>SPENDING SIDE BY SIDE</Label>
      <Text style={s.title}>This {report.period === 'weekly' ? 'week' : 'month'} and the last</Text>
      <Bar label="Selected period" value={report.spending.total} max={max} caption={money(report.spending.total)} />
      {previous == null ? (
        <Body>A comparable previous total is not available yet.</Body>
      ) : (
        <>
          <Bar label="Previous period (approx.)" value={previous} max={max} caption={money(previous)} color={colors.unknown} />
          <Body>Previous spend is estimated from reported changes. An ongoing period may have fewer shopping days.</Body>
        </>
      )}
    </Card>
  );
}

export function PurchaseChart({ items }: { items: Report['top_unhealthy'] }) {
  const max = Math.max(0, ...items.map(item => item.spend));
  return (
    <View style={{ gap: 16 }}>
      {items.map((item, index) => (
        <Bar key={`${item.name}-${index}`} label={item.name} value={item.spend} max={max} caption={money(item.spend)} color={colors.unhealthy} />
      ))}
    </View>
  );
}

export function SwapSuggestions({ report, receipts }: { report: Report; receipts?: ReceiptOut[] }) {
  // Aggregate candidates from report.top_unhealthy and receipts
  const candidates: { name: string; spend?: number; score?: number | null }[] = [...report.top_unhealthy];

  if (receipts?.length) {
    for (const r of receipts) {
      if (r.items) {
        for (const item of r.items) {
          if (item.bucket === 'unhealthy' || (item.score != null && item.score < 55)) {
            candidates.push({ name: item.name, spend: item.price ?? 40, score: item.score });
          }
        }
      }
    }
  }

  const targetedSwaps = foodSwaps(candidates);
  const isPantryFallback = targetedSwaps.length === 0;
  const displaySwaps: SwapItem[] = isPantryFallback ? proactiveSwaps().slice(0, 3) : targetedSwaps;

  const impact = calculateSwapImpact(report.average_score, displaySwaps);
  const [sourceError, setSourceError] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'pantry'>('all');

  async function openNhsGuide() {
    setSourceError(false);
    try {
      await WebBrowser.openBrowserAsync(SWAP_SOURCE);
    } catch {
      try {
        await Linking.openURL(SWAP_SOURCE);
      } catch {
        setSourceError(true);
      }
    }
  }

  const itemsToRender = activeTab === 'pantry' ? proactiveSwaps() : displaySwaps;

  return (
    <Card>
      {/* Header with responsive wrapping */}
      <View style={[s.between, { alignItems: 'center' }]}>
        <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1, marginRight: 8 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#EBF4DD', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="swap-horizontal-outline" color={colors.green} size={20} />
          </View>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Label>SMART CHOICES</Label>
            <Text numberOfLines={1} style={[s.title, { fontSize: 18 }]}>Healthier Swaps</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Switch swap category"
          onPress={() => setActiveTab(activeTab === 'all' ? 'pantry' : 'all')}
          style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, backgroundColor: '#F0F3E9', flexShrink: 0 }}
        >
          <Text style={{ fontSize: 12, fontWeight: '600', color: colors.ink }}>
            {activeTab === 'all' ? 'Pantry Upgrades →' : 'Basket Swaps →'}
          </Text>
        </Pressable>
      </View>

      {/* Simulator impact banner */}
      <View style={{ backgroundColor: '#183E32', borderRadius: 18, padding: 18, gap: 8 }}>
        <View style={s.between}>
          <View style={[s.row, { gap: 8 }]}>
            <Icon name="sparkles-outline" color={colors.lime} size={18} />
            <Text style={{ color: colors.lime, fontWeight: '700', fontSize: 13, letterSpacing: 0.8 }}>
              WHAT-IF SCORE IMPACT
            </Text>
          </View>
          <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 14 }}>
            +{impact.scoreDelta} PTS
          </Text>
        </View>
        <Text style={{ color: '#EAF3E4', fontSize: 14, lineHeight: 21 }}>
          Making these subtle swaps could raise your basket score from{' '}
          <Text style={{ fontWeight: '700', color: '#FFF' }}>{report.average_score ? Math.round(report.average_score) : 70}</Text> to{' '}
          <Text style={{ fontWeight: '700', color: colors.lime }}>{impact.projectedScore}</Text> and save approximately{' '}
          <Text style={{ fontWeight: '700', color: '#FFF' }}>₹{impact.estimatedMonthlySavings}/month</Text>.
        </Text>
      </View>

      <Body>
        {isPantryFallback
          ? 'Your recent basket contains great choices! Here are proactive staple upgrades to enhance your nutrition further:'
          : 'Personalized alternatives matched to your purchases, designed to reduce refined sugars and saturated fats:'}
      </Body>

      <View style={{ gap: 16 }}>
        {itemsToRender.map((swap, idx) => (
          <View
            key={`${swap.from}-${swap.to}-${idx}`}
            style={{
              borderRadius: 18,
              backgroundColor: '#F3F6EC',
              borderWidth: 1,
              borderColor: '#E2E8D7',
              padding: 16,
              gap: 12,
            }}
          >
            {/* Header: Instead of & Category Tag */}
            <View style={[s.between, { alignItems: 'flex-start' }]}>
              <View style={{ flex: 1, flexShrink: 1, gap: 2, marginRight: 8 }}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: colors.unhealthy, letterSpacing: 0.8 }}>
                  INSTEAD OF
                </Text>
                <Text style={{ color: colors.ink, fontSize: 16, fontWeight: '600' }}>
                  {swap.from}
                </Text>
              </View>
              <View style={{ backgroundColor: '#E4EBDA', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7, flexShrink: 0 }}>
                <Text style={{ fontSize: 11, fontWeight: '600', color: colors.ink }}>
                  {swap.category}
                </Text>
              </View>
            </View>

            {/* Swap With Target */}
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, padding: 14, gap: 8, borderWidth: 1, borderColor: '#DCE4CF' }}>
              <View style={s.row}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: '#E5F3D8', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                  <Icon name="arrow-down" color={colors.green} size={15} />
                </View>
                <Text style={{ color: colors.green, fontSize: 15, fontWeight: '700', flex: 1 }}>
                  {swap.to}
                </Text>
              </View>

              <Text style={{ color: '#4F5E4B', fontSize: 13, lineHeight: 19 }}>
                {swap.reason}
              </Text>

              {/* Impact Badge */}
              <View style={[s.row, { flexWrap: 'wrap', gap: 8, paddingTop: 3 }]}>
                <View style={{ backgroundColor: '#E7F2D8', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 }}>
                  <Text style={{ color: colors.green, fontSize: 12, fontWeight: '700' }}>
                    {swap.impact}
                  </Text>
                </View>
                {swap.savingsEstimate && (
                  <View style={{ backgroundColor: '#F0F3E9', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 }}>
                    <Text style={{ color: colors.ink, fontSize: 12, fontWeight: '600' }}>
                      {swap.savingsEstimate}
                    </Text>
                  </View>
                )}
              </View>
            </View>

            {/* Practical Tip */}
            <View style={[s.row, { alignItems: 'flex-start', gap: 8, backgroundColor: '#FAFCF7', padding: 10, borderRadius: 10 }]}>
              <Icon name="bulb-outline" size={16} color={colors.moderate} />
              <Text style={{ flex: 1, fontSize: 12, color: colors.muted, lineHeight: 18 }}>
                <Text style={{ fontWeight: '600', color: colors.ink }}>Tip: </Text>
                {swap.tip}
              </Text>
            </View>
          </View>
        ))}
      </View>

      <Pressable
        accessibilityRole="link"
        onPress={openNhsGuide}
        style={{ minHeight: 44, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', gap: 6 }}
      >
        <Text style={{ color: colors.green, fontWeight: '600', fontSize: 14 }}>
          Explore NHS Healthier Food Swaps Guide
        </Text>
        <Icon name="arrow-forward" size={16} color={colors.green} />
      </Pressable>

      {sourceError && <Notice error text="Could not open the food-swap guide. Please check your browser." />}
    </Card>
  );
}
