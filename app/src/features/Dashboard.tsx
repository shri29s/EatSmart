import { CoverageChart, SpendingComparison, PurchaseChart, SwapSuggestions } from './BasketVisuals';
import { View, Text, Pressable, ScrollView } from 'react-native';
import {
  useReceipts,
  useReport,
  useRecommendations,
  useMe,
  type ReceiptOut,
  type Report,
  type Spending,
  type Profile,
} from '@/api/hooks';
import {
  Body,
  Button,
  Card,
  Empty,
  Heading,
  Icon,
  Label,
  Loading,
  Notice,
  Score,
  colors,
  money,
  s,
} from '@/ui/primitives';
import { errorMessage } from '@/services/api';
import { sampleReceipts, sampleReport } from './sample';
import { useState, type ReactNode, type ComponentProps } from 'react';
import { localDate, shiftPeriod, periodLabel, type Period } from './reportPeriod';
import {
  filterReceiptsForPeriod,
  computeExecutiveKPIs,
  computeCategoryBreakdown,
  computeStoreBenchmarks,
  computeHabitAnalytics,
  computeScoreDistribution,
  computeGoalAlignment,
  formatPeriodSummary,
} from './advancedAnalytics';
import {
  ExecutiveKpiGrid,
  CategoryBreakdownView,
  StoreBenchmarksView,
  HabitAnalyticsView,
  ScoreDistributionView,
  GoalAlignmentCard,
  ReportSummaryShare,
} from './AdvancedAnalyticsViews';

function PeriodPicker({ period, start, change, dark = false }: { period: Period; start: string; change: (value: string) => void; dark?: boolean }) {
  const current = periodLabel(start, period) === periodLabel(localDate(), period);
  const foreground = dark ? '#E4EEDB' : colors.ink;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: 14, backgroundColor: dark ? '#2F4B3A' : '#F0F3E9', paddingHorizontal: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Previous ${period === 'monthly' ? 'month' : 'week'}`} onPress={() => change(shiftPeriod(start, period, -1))} style={({ pressed }) => ({ minWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
        <Icon name="chevron-back" size={18} color={foreground} />
      </Pressable>
      <Text numberOfLines={1} adjustsFontSizeToFit accessibilityLiveRegion="polite" style={{ flex: 1, textAlign: 'center', color: foreground, fontSize: 13, fontWeight: '600', paddingVertical: 10, paddingHorizontal: 6 }}>
        {periodLabel(start, period)}
      </Text>
      {!current && (
        <Pressable accessibilityRole="button" accessibilityLabel={period === 'monthly' ? 'Return to this month' : 'Return to this week'} onPress={() => change(localDate())} style={({ pressed }) => ({ minWidth: 38, minHeight: 42, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
          <Icon name="today-outline" size={17} color={foreground} />
        </Pressable>
      )}
      <Pressable accessibilityRole="button" accessibilityLabel={`Next ${period === 'monthly' ? 'month' : 'week'}`} onPress={() => change(shiftPeriod(start, period, 1))} style={({ pressed }) => ({ minWidth: 42, minHeight: 42, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
        <Icon name="chevron-forward" size={18} color={foreground} />
      </Pressable>
    </View>
  );
}

export function SpendSplit({ spending }: { spending: Spending }) {
  return (
    <View style={{ gap: 16 }}>
      <View accessibilityLabel="Spending by food score category" style={{ height: 12, borderRadius: 6, overflow: 'hidden', flexDirection: 'row', backgroundColor: colors.line }}>
        {Object.entries(spending.buckets).map(([key, value]) => value > 0 && <View key={key} style={{ flex: value, backgroundColor: colors[key as 'healthy'] }} />)}
      </View>
      {Object.entries(spending.buckets).map(([key, value]) => (
        <View key={key} style={s.between}>
          <View style={[s.row, { gap: 10 }]}>
            <View style={{ width: 9, height: 9, borderRadius: 3, backgroundColor: colors[key as 'healthy'] }} />
            <Text style={{ color: colors.ink, fontSize: 14, textTransform: 'capitalize' }}>{key}</Text>
          </View>
          <Text style={{ color: colors.ink, fontSize: 14, fontWeight: '600' }}>
            {money(value)} <Text style={{ color: colors.muted, fontWeight: '400', fontSize: 13 }}> · {spending.percentages[key]}%</Text>
          </Text>
        </View>
      ))}
      {spending.unpriced_items > 0 && <Notice text={`${spending.unpriced_items} item(s) without prices are excluded from spending.`} />}
    </View>
  );
}

export function ReceiptRow({ receipt, open }: { receipt: ReceiptOut; open: (r: ReceiptOut) => void }) {
  const total = receipt.items?.reduce((sum, item) => sum + (item.price || 0), 0) || 0;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${receipt.store_name}`} onPress={() => open(receipt)} style={{ paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: colors.line, gap: 12 }}>
      <View style={s.between}>
        <View style={[s.row, { flex: 1, marginRight: 8 }]}>
          <View style={{ width: 44, height: 48, backgroundColor: '#F0F3E7', borderRadius: 14, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Icon name="receipt-outline" size={22} />
          </View>
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '600', fontSize: 15 }}>{receipt.store_name}</Text>
            <Body>{new Date(receipt.purchased_at + 'T12:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} · {receipt.items?.length || 0} items</Body>
          </View>
        </View>
        <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 15, flexShrink: 0 }}>{money(total)}</Text>
      </View>
      <View style={s.between}>
        <Score value={receipt.score} />
        <Text style={{ fontSize: 12, color: colors.muted }}>{receipt.status.replace('_', ' ')} →</Text>
      </View>
    </Pressable>
  );
}

export function Home({ demo, scan, open, report: showReport }: { demo: boolean; scan: () => void; open: (r: ReceiptOut) => void; report: () => void }) {
  return demo ? (
    <HomeContent report={sampleReport} receipts={sampleReceipts} scan={scan} open={open} showReport={showReport} />
  ) : (
    <LiveHome scan={scan} open={open} showReport={showReport} />
  );
}

function LiveHome(props: { scan: () => void; open: (r: ReceiptOut) => void; showReport: () => void }) {
  const [start, setStart] = useState(localDate);
  const receipts = useReceipts();
  const report = useReport('monthly', start);

  return (
    <View style={{ gap: 20 }}>
      {receipts.isPending || report.isPending ? (
        <Loading />
      ) : receipts.error || report.error ? (
        <>
          <Notice error text={errorMessage(receipts.error || report.error)} />
          <Button title="Try again" onPress={() => { receipts.refetch(); report.refetch(); }} />
        </>
      ) : (
        <HomeContent
          receipts={receipts.data || []}
          report={report.data!}
          periodControl={<PeriodPicker period="monthly" start={start} change={setStart} dark />}
          emptyPeriod={!report.data?.receipt_count && !!receipts.data?.length ? (
            <View style={{ gap: 8 }}>
              <Body>No receipts this month. Spending follows the purchase date.</Body>
              <Pressable accessibilityRole="button" onPress={() => setStart(receipts.data![0].purchased_at || localDate())} style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={{ color: colors.green, fontSize: 14, fontWeight: '600' }}>View latest receipt’s month →</Text>
              </Pressable>
            </View>
          ) : null}
          {...props}
        />
      )}
    </View>
  );
}

function HomeContent({ receipts, report, scan, open, showReport, periodControl, emptyPeriod }: { receipts: ReceiptOut[]; report: Report; scan: () => void; open: (r: ReceiptOut) => void; showReport: () => void; periodControl?: ReactNode; emptyPeriod?: ReactNode }) {
  const [showAll, setShowAll] = useState(false);
  return (
    <View style={{ gap: 24 }}>
      <View style={{ gap: 8 }}>
        <Label>YOUR BASKET, A LITTLE BETTER</Label>
        <Heading>{'Good choices.\nOne shop at a time.'}</Heading>
        <Body>A little awareness goes a long way.</Body>
      </View>

      {/* Hero month card with generous spacious layout */}
      <View style={{ backgroundColor: colors.ink, padding: 24, borderRadius: 26, gap: 22, overflow: 'hidden' }}>
        <View style={s.between}>
          <Text style={{ color: '#D7E5CA', fontSize: 12, letterSpacing: 1.1 }}>MONTH IN BALANCE</Text>
          <Icon name="leaf-outline" color={colors.lime} size={22} />
        </View>
        {periodControl}
        <View style={[s.between, { alignItems: 'center' }]}>
          <View style={{ flex: 1, gap: 6, minWidth: 140, marginRight: 8 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={{ color: '#FFF', fontSize: 38, fontWeight: '600', letterSpacing: -1.5 }}>
              {money(report.spending.total)}
            </Text>
            <Text style={{ color: '#BFD0BF', fontSize: 13 }}>across {report.receipt_count} receipts</Text>
          </View>
          <View style={{ width: 86, height: 86, borderRadius: 43, borderWidth: 6, borderColor: colors.lime, justifyContent: 'center', alignItems: 'center', flexShrink: 0 }}>
            <Text style={{ color: '#FFF', fontSize: 27, fontWeight: '600' }}>
              {report.average_score == null ? '—' : Math.round(report.average_score)}
            </Text>
            <Text style={{ color: '#CBD9BE', fontSize: 10 }}>AVG SCORE</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={showReport} style={{ borderTopWidth: 1, borderColor: '#3F5B49', paddingTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text numberOfLines={1} style={{ color: colors.lime, fontSize: 13, flex: 1, marginRight: 8 }}>
            {report.spending.total ? `${report.spending.percentages.healthy}% spent on healthier choices` : 'Your first receipt starts the story'}
          </Text>
          <Icon name="arrow-forward" color={colors.lime} size={18} />
        </Pressable>
      </View>

      {emptyPeriod}

      <Pressable accessibilityRole="button" accessibilityLabel="Scan a receipt" onPress={scan} style={{ backgroundColor: colors.lime, borderRadius: 24, padding: 20, flexDirection: 'row', gap: 16, alignItems: 'center' }}>
        <View style={{ backgroundColor: '#EAF5C9', padding: 14, borderRadius: 16, flexShrink: 0 }}>
          <Icon name="scan-outline" size={26} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.title, { fontSize: 18 }]}>Scan a receipt</Text>
          <Text style={{ color: '#4D6540', fontSize: 13 }}>A quick scan. A fresh perspective.</Text>
        </View>
        <Icon name="arrow-forward" size={20} />
      </Pressable>

      {(report.unknown_items ?? 0) > 0 && <Notice text={`${report.unknown_items} items lack a nutrition score. Their recorded prices still count toward spending.`} />}
      <View style={s.between}>
        <Text style={s.title}>Where your money goes</Text>
        <Icon name="pie-chart-outline" size={20} />
      </View>
      <Card>
        <SpendSplit spending={report.spending} />
      </Card>

      <CoverageChart report={report} />
      <SwapSuggestions report={report} receipts={receipts} />

      <View style={s.between}>
        <Text style={s.title}>Recent receipts</Text>
        <Text style={s.label}>{receipts.length} SAVED</Text>
      </View>
      {receipts.length ? (
        <Card>
          {(showAll ? receipts : receipts.slice(0, 8)).map(r => <ReceiptRow key={r.id} receipt={r} open={open} />)}
          {receipts.length > 8 && <Button secondary title={showAll ? 'Show recent receipts' : 'View all receipts'} onPress={() => setShowAll(!showAll)} />}
        </Card>
      ) : (
        <Empty title="A fresh start" detail="Scan your first grocery receipt. Review the items, then discover what’s in your basket." />
      )}

      <View style={{ padding: 20, borderRadius: 22, backgroundColor: '#EDEFE2', flexDirection: 'row', gap: 14, alignItems: 'center' }}>
        <Icon name="sparkles-outline" size={22} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[s.title, { fontSize: 17 }]}>Small swaps add up.</Text>
          <Body>Start by noticing one purchase you’d like to change. Progress is a habit, not a perfect score.</Body>
        </View>
      </View>
    </View>
  );
}

export function Reports({ demo }: { demo: boolean }) {
  const [period, setPeriod] = useState<'weekly' | 'monthly'>('monthly');
  const [start, setStart] = useState(localDate);

  return (
    <View style={{ gap: 22 }}>
      <View style={{ gap: 8 }}>
        <Label>ADVANCED ANALYTICS & INTELLIGENCE</Label>
        <Heading>Shopping Intelligence</Heading>
        <Body>Comprehensive nutritional breakdown, merchant benchmarks, and behavioral metrics.</Body>
      </View>

      <View style={{ backgroundColor: '#E9EDDF', padding: 5, borderRadius: 16, flexDirection: 'row' }}>
        {(['weekly', 'monthly'] as const).map(p => (
          <Pressable
            key={p}
            accessibilityRole="tab"
            accessibilityState={{ selected: p === period }}
            onPress={() => setPeriod(p)}
            style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: p === period ? '#FFF' : 'transparent' }}
          >
            <Text style={{ textAlign: 'center', textTransform: 'capitalize', fontWeight: '600', fontSize: 14, color: colors.ink }}>
              {p}
            </Text>
          </Pressable>
        ))}
      </View>

      {demo ? (
        <ReportContent
          report={{ ...sampleReport, period }}
          receipts={sampleReceipts}
          profile={{ age: 28, sex: 'female', goal: 'balanced' }}
          tips={[
            'Advanced insight: Shifting 15% of your snack budget to raw seeds & nuts significantly boosts heart-protective fatty acids.',
            'Demo mode: Explore categories, merchant benchmarking, and behavioral timing tabs below.',
          ]}
        />
      ) : (
        <LiveReport period={period} start={start} change={setStart} />
      )}
    </View>
  );
}

function LiveReport({ period, start, change }: { period: 'weekly' | 'monthly'; start: string; change: (value: string) => void }) {
  const report = useReport(period, start);
  const receipts = useReceipts();
  const tips = useRecommendations();
  const me = useMe();

  if (report.isPending || receipts.isPending) return <Loading />;
  if (report.error) {
    return (
      <>
        <Notice error text={errorMessage(report.error)} />
        <Button title="Retry report" onPress={() => report.refetch()} />
      </>
    );
  }

  return (
    <>
      <ReportContent
        report={report.data!}
        receipts={receipts.data || []}
        profile={me.data?.profile}
        periodControl={<PeriodPicker period={period} start={start} change={change} />}
        tips={start.slice(0, 7) === localDate().slice(0, 7) ? tips.data?.items || [] : []}
      />
      {tips.error && <Notice error text="Recommendations could not load. Try again later." />}
    </>
  );
}

type AnalyticsTab = 'overview' | 'categories' | 'stores' | 'habits' | 'swaps';

const ANALYTICS_TABS: { id: AnalyticsTab; label: string; icon: ComponentProps<typeof Icon>['name'] }[] = [
  { id: 'overview', label: 'Overview', icon: 'grid-outline' },
  { id: 'categories', label: 'Food Groups', icon: 'nutrition-outline' },
  { id: 'stores', label: 'Stores', icon: 'storefront-outline' },
  { id: 'habits', label: 'Habits', icon: 'calendar-outline' },
  { id: 'swaps', label: 'Swaps', icon: 'swap-horizontal-outline' },
];

function ReportContent({
  report,
  receipts = [],
  profile,
  tips = [],
  periodControl,
}: {
  report: Report;
  receipts?: ReceiptOut[];
  profile?: Profile | null;
  tips?: string[];
  periodControl?: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');

  const periodReceipts = filterReceiptsForPeriod(receipts, report.period, report.start);
  const kpis = computeExecutiveKPIs(report, periodReceipts);
  const categories = computeCategoryBreakdown(report, periodReceipts);
  const storeBenchmarks = computeStoreBenchmarks(periodReceipts);
  const habits = computeHabitAnalytics(periodReceipts, report);
  const distribution = computeScoreDistribution(report, periodReceipts);
  const goalAlignment = computeGoalAlignment(profile?.goal, report, periodReceipts);
  const summaryText = formatPeriodSummary(report, kpis, profile?.goal);

  return (
    <View style={{ gap: 20 }}>
      {/* Spend & Period Header Card */}
      <Card>
        <View style={[s.between, { alignItems: 'center' }]}>
          <Label>TOTAL SPEND & VOLUME</Label>
          <View style={{ backgroundColor: '#EDF5E5', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7 }}>
            <Text style={{ fontSize: 11.5, fontWeight: '700', color: colors.green }}>
              {report.period === 'monthly' ? 'Monthly' : 'Weekly'}
            </Text>
          </View>
        </View>

        {periodControl}

        <View style={[s.between, { alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }]}>
          <View style={{ flex: 1, minWidth: 150, gap: 4 }}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[s.heading, { fontSize: 36 }]}>
              {money(report.spending.total)}
            </Text>
            <Body>
              {report.receipt_count} receipts ·{' '}
              {report.spending.change_percent == null
                ? 'No previous period'
                : `${Math.abs(report.spending.change_percent)}% ${
                    report.spending.change_percent > 0 ? 'more' : 'less'
                  } vs previous`}
            </Body>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
            <Score value={report.average_score} />
            <Text style={{ fontSize: 10.5, color: colors.muted, fontWeight: '600' }}>PERIOD AVG</Text>
          </View>
        </View>
      </Card>

      {/* Executive Health & Budget KPI Grid */}
      <ExecutiveKpiGrid kpis={kpis} />

      {/* Analytics Dimension Navigation Tabs with Smooth Horizontal Scrolling */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 10, paddingVertical: 3, paddingHorizontal: 2 }}
      >
        {ANALYTICS_TABS.map(tab => {
          const selected = activeTab === tab.id;
          return (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => setActiveTab(tab.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                paddingVertical: 9,
                paddingHorizontal: 16,
                borderRadius: 22,
                backgroundColor: selected ? colors.lime : '#E8ECE0',
              }}
            >
              <Icon
                name={tab.icon}
                size={16}
                color={colors.ink}
              />
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: selected ? '700' : '500',
                  color: colors.ink,
                }}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Tab 1: Overview */}
      {activeTab === 'overview' && (
        <View style={{ gap: 20 }}>
          <GoalAlignmentCard alignment={goalAlignment} />
          <SpendingComparison report={report} />

          {/* Score Trajectory Trend */}
          <Card>
            <View style={s.between}>
              <View>
                <Label>TRAJECTORY TIMELINE</Label>
                <Text style={s.title}>Basket Score History</Text>
              </View>
              <Score value={report.average_score} />
            </View>

            {report.trend.length ? (
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, minHeight: 140, paddingTop: 12 }}>
                {report.trend.map(t => (
                  <View key={t.date} accessibilityLabel={`${t.date}: ${t.score} out of 100`} style={{ flex: 1, alignItems: 'center', gap: 7 }}>
                    <Text style={{ color: colors.ink, fontWeight: '600', fontSize: 11 }}>{t.score}</Text>
                    <View
                      style={{
                        width: '80%',
                        maxWidth: 38,
                        height: Math.max(8, t.score * 1.1),
                        borderTopLeftRadius: 7,
                        borderTopRightRadius: 7,
                        backgroundColor: t.score >= 70 ? colors.green : t.score >= 50 ? colors.moderate : colors.unhealthy,
                      }}
                    />
                    <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 10 }}>{t.date.slice(5)}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <Body>Scan receipts across multiple days to reveal your score trajectory.</Body>
            )}

            <Body>
              Daily average across scored items. Reflects unrefined food density per trip.
            </Body>
          </Card>

          <ScoreDistributionView dist={distribution} />
        </View>
      )}

      {/* Tab 2: Food Groups & Dietary Diversity */}
      {activeTab === 'categories' && (
        <View style={{ gap: 20 }}>
          <CategoryBreakdownView categories={categories} />

          {/* Lower Scoring vs Healthier Purchases */}
          <Card>
            <Label>AREAS FOR OPTIMIZATION</Label>
            <Text style={s.title}>Lower-Scoring Purchases</Text>
            {report.top_unhealthy.length ? (
              <PurchaseChart items={report.top_unhealthy} />
            ) : (
              <Body>No lower-scoring purchases recorded in this period.</Body>
            )}
          </Card>

          <Card>
            <Label>ANCHOR CHOICES</Label>
            <Text style={s.title}>Top Healthier Purchases</Text>
            {report.top_healthy.length ? (
              report.top_healthy.map(i => (
                <View style={s.between} key={i.name}>
                  <Text numberOfLines={1} style={{ color: colors.ink, flex: 1, fontSize: 14, marginRight: 8 }}>{i.name}</Text>
                  <Text style={{ color: colors.green, fontWeight: '600', fontSize: 14, flexShrink: 0 }}>{money(i.spend)}</Text>
                </View>
              ))
            ) : (
              <Body>Your top whole-food purchases will appear here.</Body>
            )}
          </Card>
        </View>
      )}

      {/* Tab 3: Store & Merchant Benchmarking */}
      {activeTab === 'stores' && (
        <View style={{ gap: 20 }}>
          <StoreBenchmarksView stores={storeBenchmarks} />
        </View>
      )}

      {/* Tab 4: Habits & Timing */}
      {activeTab === 'habits' && (
        <View style={{ gap: 20 }}>
          <HabitAnalyticsView habits={habits} />
        </View>
      )}

      {/* Tab 5: Smart Swaps & Impact Simulator */}
      {activeTab === 'swaps' && (
        <View style={{ gap: 20 }}>
          <SwapSuggestions report={report} receipts={periodReceipts} />
        </View>
      )}

      {/* Recommendations & Tips */}
      {tips.length > 0 && (
        <View style={{ gap: 10 }}>
          {tips.map((t, idx) => (
            <Notice key={idx} text={t} />
          ))}
        </View>
      )}

      {/* Export / Share Summary Button */}
      <ReportSummaryShare textToCopy={summaryText} />

      <View style={{ alignItems: 'center' }}>
        <Body>
          Nutritional evaluations are comparative food benchmarks per 100g, designed for awareness and not as individual medical advice.
        </Body>
      </View>
    </View>
  );
}
