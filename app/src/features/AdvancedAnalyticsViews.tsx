import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import type { ComponentProps } from 'react';
import { Body, Card, Icon, Label, Score, colors, money, s } from '@/ui/primitives';
import type {
  ExecutiveKPIs,
  MacroCategory,
  StoreBenchmark,
  HabitAnalytics,
  ScoreDistribution,
  GoalAlignment,
} from './advancedAnalytics';

export function ExecutiveKpiGrid({ kpis }: { kpis: ExecutiveKPIs }) {
  return (
    <View style={{ gap: 12 }}>
      {/* Row 1: KPI 1 & KPI 2 */}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {/* KPI 1: Health Efficiency */}
        <View
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 18,
            padding: 15,
            gap: 8,
          }}
        >
          <View style={[s.between, { alignItems: 'center' }]}>
            <View style={[s.row, { gap: 6, flex: 1, flexShrink: 1 }]}>
              <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: '#EDF5E5', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                <Icon name="leaf-outline" color={colors.green} size={14} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, flexShrink: 1 }}>
                HEALTH EFFICIENCY
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 26, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 }}>
            {kpis.healthEfficiencyIndex}%
          </Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${kpis.healthEfficiencyIndex}%`, backgroundColor: colors.green }} />
          </View>
          <Text numberOfLines={2} style={{ fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
            of spend fuels healthy nutrition
          </Text>
        </View>

        {/* KPI 2: Basket Grade */}
        <View
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 18,
            padding: 15,
            gap: 8,
          }}
        >
          <View style={[s.between, { alignItems: 'center' }]}>
            <View style={[s.row, { gap: 6, flex: 1, flexShrink: 1 }]}>
              <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: '#FBF0DF', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                <Icon name="trophy-outline" color={colors.moderate} size={14} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, flexShrink: 1 }}>
                BASKET GRADE
              </Text>
            </View>
          </View>
          <View style={[s.row, { gap: 8, alignItems: 'center' }]}>
            <Text style={{ fontSize: 26, fontWeight: '700', color: kpis.basketGrade.color, letterSpacing: -0.5 }}>
              {kpis.basketGrade.letter}
            </Text>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.ink }}>
                {kpis.basketGrade.label}
              </Text>
            </View>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: '100%', backgroundColor: kpis.basketGrade.color }} />
          </View>
          <Text numberOfLines={2} style={{ fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
            {kpis.scoreTrajectory.text}
          </Text>
        </View>
      </View>

      {/* Row 2: KPI 3 & KPI 4 */}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {/* KPI 3: Healthy to Treat Ratio */}
        <View
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 18,
            padding: 15,
            gap: 8,
          }}
        >
          <View style={[s.between, { alignItems: 'center' }]}>
            <View style={[s.row, { gap: 6, flex: 1, flexShrink: 1 }]}>
              <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: '#EAF3F7', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                <Icon name="pie-chart-outline" color="#2C698D" size={14} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, flexShrink: 1 }}>
                HEALTH : TREAT
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 }}>
            {kpis.healthyToUnhealthyRatio} : 1
          </Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${Math.min(100, kpis.healthyToUnhealthyRatio * 15)}%`, backgroundColor: '#2C698D' }} />
          </View>
          <Text numberOfLines={2} style={{ fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
            ₹{kpis.healthyToUnhealthyRatio} healthy per ₹1 treats
          </Text>
        </View>

        {/* KPI 4: Cadence & Basket Density */}
        <View
          style={{
            flex: 1,
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.line,
            borderRadius: 18,
            padding: 15,
            gap: 8,
          }}
        >
          <View style={[s.between, { alignItems: 'center' }]}>
            <View style={[s.row, { gap: 6, flex: 1, flexShrink: 1 }]}>
              <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: '#F0F3E9', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                <Icon name="receipt-outline" color={colors.ink} size={14} />
              </View>
              <Text numberOfLines={1} style={{ fontSize: 10, fontWeight: '700', color: colors.muted, letterSpacing: 0.6, flexShrink: 1 }}>
                AVG TRIP SPEND
              </Text>
            </View>
          </View>
          <Text style={{ fontSize: 24, fontWeight: '700', color: colors.ink, letterSpacing: -0.5 }}>
            {money(kpis.avgSpendPerTrip)}
          </Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${kpis.nutritionCoverage}%`, backgroundColor: colors.green }} />
          </View>
          <Text numberOfLines={2} style={{ fontSize: 11.5, color: colors.muted, lineHeight: 16 }}>
            ~{kpis.avgItemsPerTrip} items/trip · {kpis.nutritionCoverage}% scored
          </Text>
        </View>
      </View>
    </View>
  );
}

export function CategoryBreakdownView({ categories }: { categories: MacroCategory[] }) {
  if (!categories.length) {
    return (
      <Card>
        <Text style={s.title}>Macro Food Group Diversity</Text>
        <Body>Scan receipts to see your spend and nutritional balance across different grocery food groups.</Body>
      </Card>
    );
  }

  const healthyCategoriesCount = categories.filter(c => c.status === 'healthy').length;
  const diversityGrade = healthyCategoriesCount >= 4 ? 'Optimal Variety' : healthyCategoriesCount >= 2 ? 'Moderate Variety' : 'Concentrated';

  return (
    <Card>
      <View style={[s.between, { alignItems: 'center' }]}>
        <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1, marginRight: 8 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#EBF4DD', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="nutrition-outline" color={colors.green} size={20} />
          </View>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Label>DIETARY DIVERSITY</Label>
            <Text numberOfLines={1} style={[s.title, { fontSize: 18 }]}>Food Groups</Text>
          </View>
        </View>
        <View style={{ backgroundColor: '#EDF5E5', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, flexShrink: 0 }}>
          <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.green }}>
            {diversityGrade}
          </Text>
        </View>
      </View>

      <Body>
        A colorful and diverse basket feeds a resilient microbiome. Here is where your grocery spending goes by category:
      </Body>

      <View style={{ gap: 14 }}>
        {categories.map(cat => {
          const statusColor = cat.status === 'healthy' ? colors.healthy : cat.status === 'moderate' ? colors.moderate : colors.unhealthy;
          return (
            <View
              key={cat.id}
              style={{
                backgroundColor: '#FAFBF7',
                borderWidth: 1,
                borderColor: '#E6EAE0',
                borderRadius: 16,
                padding: 15,
                gap: 10,
              }}
            >
              <View style={[s.between, { alignItems: 'flex-start' }]}>
                <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1, marginRight: 8 }]}>
                  <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: '#EFF3E9', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                    <Icon name={cat.icon as ComponentProps<typeof Icon>['name']} size={16} color={colors.ink} />
                  </View>
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', fontSize: 14.5 }}>
                      {cat.name}
                    </Text>
                    <Text style={{ color: colors.muted, fontSize: 12 }}>
                      {cat.itemCount} items · {cat.avgScore != null ? `Score ${cat.avgScore}/100` : 'Pending'}
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', flexShrink: 0 }}>
                  <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 14.5 }}>
                    {money(cat.spend)}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {cat.percentage}% of spend
                  </Text>
                </View>
              </View>

              <View style={{ height: 7, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' }}>
                <View style={{ height: '100%', width: `${Math.min(100, cat.percentage * 1.5)}%`, backgroundColor: statusColor, borderRadius: 4 }} />
              </View>

              {cat.sampleItems.length > 0 && (
                <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>
                  <Text style={{ fontWeight: '600', color: colors.ink }}>Purchases: </Text>
                  {cat.sampleItems.join(', ')}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </Card>
  );
}

export function StoreBenchmarksView({ stores }: { stores: StoreBenchmark[] }) {
  if (!stores.length) {
    return (
      <Card>
        <Text style={s.title}>Store & Merchant Health Matrix</Text>
        <Body>Review multiple receipts to see which supermarkets and grocers offer the highest nutritional quality.</Body>
      </Card>
    );
  }

  const healthiest = stores.find(s => s.isHealthiest);

  return (
    <Card>
      <View style={[s.between, { alignItems: 'center' }]}>
        <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#EBF4DD', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="storefront-outline" color={colors.green} size={20} />
          </View>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Label>VENDOR BENCHMARKING</Label>
            <Text numberOfLines={1} style={[s.title, { fontSize: 18 }]}>Where You Shop Healthiest</Text>
          </View>
        </View>
      </View>

      {healthiest && (
        <View style={{ backgroundColor: '#246748', borderRadius: 16, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.lime, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="trophy-outline" color={colors.ink} size={20} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={{ color: colors.lime, fontSize: 11, fontWeight: '700', letterSpacing: 0.7 }}>
              HEALTH CHAMPION STORE
            </Text>
            <Text numberOfLines={1} style={{ color: '#FFF', fontSize: 16, fontWeight: '700' }}>
              {healthiest.storeName}
            </Text>
            <Text style={{ color: '#DCE7D6', fontSize: 12, lineHeight: 17 }}>
              Highest average basket score ({healthiest.avgScore}/100) with {healthiest.healthyPercent}% wholesome items.
            </Text>
          </View>
        </View>
      )}

      <View style={{ gap: 12 }}>
        {stores.map((store, idx) => (
          <View
            key={store.storeName}
            style={{
              borderRadius: 16,
              backgroundColor: '#FAFBF7',
              borderWidth: 1,
              borderColor: '#E6EAE0',
              padding: 15,
              gap: 10,
            }}
          >
            <View style={[s.between, { alignItems: 'center' }]}>
              <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1, marginRight: 8 }]}>
                <View style={{ width: 26, height: 26, borderRadius: 8, backgroundColor: '#EAF0DF', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
                  <Text style={{ fontWeight: '700', color: colors.ink, fontSize: 12 }}>{idx + 1}</Text>
                </View>
                <View style={{ flex: 1, flexShrink: 1 }}>
                  <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', fontSize: 14.5 }}>
                    {store.storeName}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 12 }}>
                    {store.visitCount} visits · {money(store.totalSpend)}
                  </Text>
                </View>
              </View>
              <View style={{ flexShrink: 0 }}>
                <Score value={store.avgScore} />
              </View>
            </View>

            <View style={[s.between, { paddingTop: 4, alignItems: 'center' }]}>
              <Text style={{ fontSize: 12, color: colors.muted }}>
                Healthy Items: <Text style={{ fontWeight: '600', color: colors.ink }}>{store.healthyPercent}%</Text>
              </Text>
              <View style={{ width: 85, height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
                <View style={{ height: '100%', width: `${store.healthyPercent}%`, backgroundColor: colors.green }} />
              </View>
            </View>
          </View>
        ))}
      </View>
    </Card>
  );
}

export function HabitAnalyticsView({ habits }: { habits: HabitAnalytics }) {
  const maxSpend = Math.max(habits.weekdaySpend, habits.weekendSpend, 1);

  return (
    <Card>
      <View style={[s.between, { alignItems: 'center' }]}>
        <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#EBF4DD', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="calendar-outline" color={colors.green} size={20} />
          </View>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Label>BEHAVIORAL RHYTHM</Label>
            <Text numberOfLines={1} style={[s.title, { fontSize: 18 }]}>Shopping Habits</Text>
          </View>
        </View>
      </View>

      <View style={{ backgroundColor: '#F0F5E8', padding: 14, borderRadius: 14, flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        <Icon name="bulb-outline" color={colors.green} size={20} />
        <Text style={{ flex: 1, fontSize: 13, color: colors.ink, lineHeight: 19 }}>
          {habits.insight}
        </Text>
      </View>

      {/* Weekday vs Weekend Comparison */}
      <View style={{ gap: 12 }}>
        <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 15, gap: 10 }}>
          <View style={[s.between, { alignItems: 'center' }]}>
            <View style={[s.row, { gap: 8, flex: 1, flexShrink: 1 }]}>
              <Icon name="briefcase-outline" size={17} color={colors.green} />
              <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 14 }}>
                Weekdays (Mon – Fri)
              </Text>
            </View>
            <Score value={habits.weekdayScore} />
          </View>
          <View style={s.between}>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {habits.weekdayCount} shopping trips
            </Text>
            <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 14 }}>
              {money(habits.weekdaySpend)}
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${(habits.weekdaySpend / maxSpend) * 100}%`, backgroundColor: colors.green }} />
          </View>
        </View>

        <View style={{ backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 15, gap: 10 }}>
          <View style={[s.between, { alignItems: 'center' }]}>
            <View style={[s.row, { gap: 8, flex: 1, flexShrink: 1 }]}>
              <Icon name="sunny-outline" size={17} color={colors.moderate} />
              <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 14 }}>
                Weekends (Sat – Sun)
              </Text>
            </View>
            <Score value={habits.weekendScore} />
          </View>
          <View style={s.between}>
            <Text style={{ color: colors.muted, fontSize: 12 }}>
              {habits.weekendCount} shopping trips
            </Text>
            <Text style={{ color: colors.ink, fontWeight: '700', fontSize: 14 }}>
              {money(habits.weekendSpend)}
            </Text>
          </View>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'hidden' }}>
            <View style={{ height: '100%', width: `${(habits.weekendSpend / maxSpend) * 100}%`, backgroundColor: colors.moderate }} />
          </View>
        </View>
      </View>

      {habits.shoppingFrequencyDays != null && (
        <View style={[s.between, { paddingHorizontal: 6 }]}>
          <Text style={{ fontSize: 13, color: colors.muted }}>Shopping Cadence</Text>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink }}>
            Every ~{habits.shoppingFrequencyDays} days
          </Text>
        </View>
      )}
    </Card>
  );
}

export function ScoreDistributionView({ dist }: { dist: ScoreDistribution }) {
  return (
    <Card>
      <View style={[s.between, { alignItems: 'center' }]}>
        <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1, marginRight: 8 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#EBF4DD', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="bar-chart-outline" color={colors.green} size={20} />
          </View>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Label>QUALITY STRATIFICATION</Label>
            <Text numberOfLines={1} style={[s.title, { fontSize: 18 }]}>Score Distribution</Text>
          </View>
        </View>
        <View style={{ backgroundColor: '#F0F3E9', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, flexShrink: 0 }}>
          <Text style={{ fontSize: 11, fontWeight: '600', color: colors.ink }}>
            {dist.stabilityIndex} Stability
          </Text>
        </View>
      </View>

      <Body>
        Stratified by nutritional density rating per 100g:
      </Body>

      <View style={{ gap: 12 }}>
        {dist.tiers.map(tier => (
          <View key={tier.label} style={{ gap: 5 }}>
            <View style={[s.between, { alignItems: 'center' }]}>
              <View style={[s.row, { gap: 8, flex: 1, flexShrink: 1, marginRight: 8 }]}>
                <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: tier.color, flexShrink: 0 }} />
                <Text numberOfLines={1} style={{ fontSize: 13.5, fontWeight: '600', color: colors.ink, flexShrink: 1 }}>
                  {tier.label} <Text style={{ color: colors.muted, fontWeight: '400', fontSize: 12 }}>({tier.scoreRange})</Text>
                </Text>
              </View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.ink, flexShrink: 0 }}>
                {tier.count} items <Text style={{ color: colors.muted, fontWeight: '400' }}>· {tier.percentage}%</Text>
              </Text>
            </View>
            <View style={{ height: 7, borderRadius: 4, backgroundColor: colors.line, overflow: 'hidden' }}>
              <View style={{ height: '100%', width: `${tier.percentage}%`, backgroundColor: tier.color }} />
            </View>
          </View>
        ))}
      </View>

      {dist.peakDate && (
        <View style={[s.between, { backgroundColor: '#FAFCF7', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.line }]}>
          <View style={[s.row, { gap: 8, flex: 1, flexShrink: 1 }]}>
            <Icon name="trending-up-outline" color={colors.green} size={18} />
            <Text numberOfLines={1} style={{ fontSize: 13, color: colors.ink, fontWeight: '600' }}>
              Peak Score Day: {dist.peakDate.date}
            </Text>
          </View>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.green, flexShrink: 0 }}>
            {dist.peakDate.score}/100
          </Text>
        </View>
      )}
    </Card>
  );
}

export function GoalAlignmentCard({ alignment }: { alignment: GoalAlignment }) {
  return (
    <Card>
      <View style={[s.between, { alignItems: 'center' }]}>
        <View style={[s.row, { gap: 10, flex: 1, flexShrink: 1, marginRight: 8 }]}>
          <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: '#EBF4DD', justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="shield-checkmark-outline" color={colors.green} size={20} />
          </View>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Label>PERSONALIZED HEALTH GOAL</Label>
            <Text numberOfLines={1} style={[s.title, { fontSize: 17 }]}>{alignment.goalLabel}</Text>
          </View>
        </View>
        <View style={{ backgroundColor: colors.lime, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 8, flexShrink: 0 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.ink }}>
            {alignment.complianceScore}% Match
          </Text>
        </View>
      </View>

      <View style={{ gap: 8 }}>
        {alignment.keyObservations.map((obs, idx) => (
          <View key={idx} style={[s.row, { alignItems: 'flex-start', gap: 10 }]}>
            <Icon name="checkmark-circle-outline" color={colors.green} size={18} />
            <Text style={{ flex: 1, fontSize: 13.5, color: colors.ink, lineHeight: 19 }}>
              {obs}
            </Text>
          </View>
        ))}
      </View>

      <View style={{ backgroundColor: '#F0F5E8', padding: 14, borderRadius: 14, gap: 4 }}>
        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.green, letterSpacing: 0.7 }}>
          RECOMMENDATION FOR NEXT SHOP
        </Text>
        <Text style={{ fontSize: 13.5, color: colors.ink, lineHeight: 19 }}>
          {alignment.recommendation}
        </Text>
      </View>
    </Card>
  );
}

export function ReportSummaryShare({ textToCopy }: { textToCopy: string }) {
  const [copied, setCopied] = useState(false);

  async function copyToClipboard() {
    await Clipboard.setStringAsync(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Copy report summary"
      onPress={copyToClipboard}
      style={({ pressed }) => ({
        borderRadius: 16,
        backgroundColor: copied ? '#E4F2D7' : '#F0F3E9',
        borderWidth: 1,
        borderColor: copied ? colors.green : colors.line,
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        minHeight: 52,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Icon name={copied ? 'checkmark-circle-outline' : 'copy-outline'} color={colors.ink} size={18} />
      <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 14 }}>
        {copied ? 'Report Summary Copied to Clipboard!' : 'Copy Period Analytics Summary'}
      </Text>
    </Pressable>
  );
}
