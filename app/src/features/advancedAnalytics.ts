import type { ReceiptOut, Report, Profile } from '@/api/hooks';
import { colors } from '@/ui/primitives';

export interface ExecutiveKPIs {
  healthEfficiencyIndex: number;
  healthyToUnhealthyRatio: number;
  basketGrade: {
    letter: string;
    label: string;
    color: string;
    desc: string;
  };
  avgSpendPerTrip: number;
  avgItemsPerTrip: number;
  nutritionCoverage: number;
  scoreTrajectory: {
    direction: 'up' | 'down' | 'steady';
    delta: number;
    text: string;
  };
}

export interface MacroCategory {
  id: string;
  name: string;
  icon: string;
  spend: number;
  percentage: number;
  itemCount: number;
  avgScore: number | null;
  status: 'healthy' | 'moderate' | 'unhealthy';
  sampleItems: string[];
}

export interface StoreBenchmark {
  storeName: string;
  visitCount: number;
  totalSpend: number;
  avgScore: number | null;
  healthyPercent: number;
  isHealthiest: boolean;
}

export interface HabitAnalytics {
  weekdaySpend: number;
  weekdayScore: number | null;
  weekdayCount: number;
  weekendSpend: number;
  weekendScore: number | null;
  weekendCount: number;
  shoppingFrequencyDays: number | null;
  insight: string;
}

export interface ScoreDistribution {
  tiers: {
    label: string;
    scoreRange: string;
    count: number;
    percentage: number;
    color: string;
  }[];
  peakDate: { date: string; score: number } | null;
  lowestDate: { date: string; score: number } | null;
  averageScore: number | null;
  stabilityIndex: 'High' | 'Moderate' | 'Fluctuating';
}

export interface GoalAlignment {
  goal: string;
  goalLabel: string;
  complianceScore: number;
  keyObservations: string[];
  recommendation: string;
}

export function filterReceiptsForPeriod(receipts: ReceiptOut[], period: 'weekly' | 'monthly', start: string): ReceiptOut[] {
  if (!receipts.length) return [];
  if (period === 'monthly') {
    const targetMonth = start.slice(0, 7);
    const matched = receipts.filter(r => r.purchased_at && r.purchased_at.slice(0, 7) === targetMonth);
    return matched.length ? matched : receipts;
  } else {
    const startDate = new Date(`${start}T12:00:00`);
    const day = (startDate.getDay() + 6) % 7; // Monday = 0
    const weekStart = new Date(startDate);
    weekStart.setDate(weekStart.getDate() - day);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 7);

    const matched = receipts.filter(r => {
      if (!r.purchased_at) return false;
      const d = new Date(`${r.purchased_at}T12:00:00`);
      return d >= weekStart && d < weekEnd;
    });
    return matched.length ? matched : receipts;
  }
}

export function computeExecutiveKPIs(report: Report, receipts: ReceiptOut[]): ExecutiveKPIs {
  const healthySpend = report.spending.buckets.healthy || 0;
  const unhealthySpend = report.spending.buckets.unhealthy || 0;
  const totalSpend = report.spending.total || 1;

  const healthEfficiencyIndex = Math.min(100, Math.round((healthySpend / totalSpend) * 100));
  const ratio = unhealthySpend > 0 ? healthySpend / unhealthySpend : healthySpend > 0 ? 10 : 1;
  const healthyToUnhealthyRatio = Math.round(ratio * 10) / 10;

  const score = report.average_score ?? 70;
  let basketGrade: ExecutiveKPIs['basketGrade'];
  if (score >= 85) {
    basketGrade = { letter: 'A+', label: 'Optimal Nutritional Density', color: colors.green, desc: 'Your basket predominantly features wholesome, unrefined foods.' };
  } else if (score >= 75) {
    basketGrade = { letter: 'A', label: 'Well-Balanced Basket', color: colors.healthy, desc: 'Strong foundation with good nutrient diversity and conscious choices.' };
  } else if (score >= 65) {
    basketGrade = { letter: 'B+', label: 'Solid Everyday Quality', color: '#5B8C51', desc: 'Mostly whole foods with room for a few simple packaged swaps.' };
  } else if (score >= 55) {
    basketGrade = { letter: 'B', label: 'Moderate Balance', color: colors.moderate, desc: 'Roughly equal balance between whole nutrition and processed foods.' };
  } else if (score >= 45) {
    basketGrade = { letter: 'C', label: 'Room for Optimization', color: colors.moderate, desc: 'Several ultra-processed or high-sugar items are lowering the average.' };
  } else {
    basketGrade = { letter: 'D', label: 'High Processed Intake', color: colors.unhealthy, desc: 'A significant portion of your budget goes to high-sugar or fried items.' };
  }

  const receiptCount = Math.max(1, report.receipt_count || receipts.length || 1);
  const avgSpendPerTrip = Math.round(report.spending.total / receiptCount);

  const totalItemsCount = report.total_items ?? receipts.reduce((sum, r) => sum + (r.items?.length || 0), 0);
  const avgItemsPerTrip = Math.round((totalItemsCount / receiptCount) * 10) / 10;

  const scoredItems = report.scored_items ?? receipts.reduce((sum, r) => sum + (r.items?.filter(i => i.score != null).length || 0), 0);
  const nutritionCoverage = totalItemsCount > 0 ? Math.round((scoredItems / totalItemsCount) * 100) : 100;

  // Trajectory
  let direction: 'up' | 'down' | 'steady' = 'steady';
  let delta = 0;
  let text = 'Score is stable across shopping trips';

  if (report.trend.length >= 2) {
    const first = report.trend[0].score;
    const last = report.trend[report.trend.length - 1].score;
    delta = Math.round(last - first);
    if (delta > 2) {
      direction = 'up';
      text = `+${delta} pts improvement across this period`;
    } else if (delta < -2) {
      direction = 'down';
      text = `${delta} pts lower than early period trips`;
    }
  } else if (report.spending.change_percent != null) {
    text = `Spending is ${Math.abs(report.spending.change_percent)}% ${report.spending.change_percent > 0 ? 'higher' : 'lower'} than previous`;
  }

  return {
    healthEfficiencyIndex,
    healthyToUnhealthyRatio,
    basketGrade,
    avgSpendPerTrip,
    avgItemsPerTrip,
    nutritionCoverage,
    scoreTrajectory: { direction, delta, text },
  };
}

const CATEGORY_RULES = [
  {
    id: 'produce',
    name: 'Fresh Produce & Fruits',
    icon: 'leaf-outline',
    regex: /\b(spinach|apple|banana|orange|mango|tomato|onion|potato|carrot|cucumber|greens|vegetable|fruit|salad|lettuce|broccoli|capsicum|peas|garlic|ginger|lemon|avocado|berries)\b/i,
    baseStatus: 'healthy' as const,
  },
  {
    id: 'grains',
    name: 'Whole Grains & Bakery',
    icon: 'nutrition-outline',
    regex: /\b(bread|oats|rice|atta|wheat|flour|quinoa|roti|toast|grain|cereal|muesli|bagel|bun|pasta|noodle)\b/i,
    baseStatus: 'moderate' as const,
  },
  {
    id: 'dairy',
    name: 'Dairy, Eggs & Milks',
    icon: 'water-outline',
    regex: /\b(milk|yogurt|curd|paneer|cheese|egg|butter|ghee|cream|tofu|almond milk|soya milk)\b/i,
    baseStatus: 'healthy' as const,
  },
  {
    id: 'protein',
    name: 'Proteins, Nuts & Pulses',
    icon: 'fitness-outline',
    regex: /\b(chicken|fish|dal|lentil|bean|chana|almond|walnut|cashew|peanut|nut|seed|meat|prawn|mutton)\b/i,
    baseStatus: 'healthy' as const,
  },
  {
    id: 'beverages',
    name: 'Beverages & Drinks',
    icon: 'cafe-outline',
    regex: /\b(coke|pepsi|sprite|fanta|soda|tea|coffee|juice|water|drink|frappe|punch|shake|smoothie|beer|wine)\b/i,
    baseStatus: 'moderate' as const,
  },
  {
    id: 'snacks',
    name: 'Snacks, Sweets & Treats',
    icon: 'fast-food-outline',
    regex: /\b(chip|crisp|biscuit|cookie|chocolate|candy|sweet|cake|pastry|ice cream|namkeen|bhujia|kurkure|doritos|snack|muffin|donut)\b/i,
    baseStatus: 'unhealthy' as const,
  },
  {
    id: 'pantry',
    name: 'Pantry & Cooking Essentials',
    icon: 'cube-outline',
    regex: /\b(oil|salt|sugar|spice|masala|sauce|ketchup|jam|spread|vinegar|honey|mayo|condiment)\b/i,
    baseStatus: 'moderate' as const,
  },
];

export function computeCategoryBreakdown(report: Report, receipts: ReceiptOut[]): MacroCategory[] {
  // Aggregate items from all receipts and report top items
  const items: { name: string; price: number; score: number | null; bucket?: string }[] = [];

  for (const r of receipts) {
    if (r.items) {
      for (const item of r.items) {
        items.push({
          name: item.name,
          price: item.price ?? 50,
          score: item.score ?? null,
          bucket: item.bucket,
        });
      }
    }
  }

  // If no receipts items, use report's top items
  if (!items.length) {
    for (const h of report.top_healthy) {
      items.push({ name: h.name, price: h.spend, score: 85, bucket: 'healthy' });
    }
    for (const u of report.top_unhealthy) {
      items.push({ name: u.name, price: u.spend, score: 35, bucket: 'unhealthy' });
    }
  }

  const catMap = new Map<string, { spend: number; count: number; scores: number[]; samples: Set<string> }>();
  for (const rule of CATEGORY_RULES) {
    catMap.set(rule.id, { spend: 0, count: 0, scores: [], samples: new Set() });
  }
  catMap.set('other', { spend: 0, count: 0, scores: [], samples: new Set() });

  let totalCategorizedSpend = 0;

  for (const item of items) {
    let matchedId = 'other';
    for (const rule of CATEGORY_RULES) {
      if (rule.regex.test(item.name)) {
        matchedId = rule.id;
        break;
      }
    }
    const bucket = catMap.get(matchedId)!;
    bucket.spend += item.price;
    bucket.count += 1;
    if (item.score != null) bucket.scores.push(item.score);
    if (bucket.samples.size < 3) bucket.samples.add(item.name);
    totalCategorizedSpend += item.price;
  }

  const total = totalCategorizedSpend > 0 ? totalCategorizedSpend : (report.spending.total || 1);

  const categories: MacroCategory[] = [];
  for (const rule of CATEGORY_RULES) {
    const data = catMap.get(rule.id)!;
    if (data.count === 0 && data.spend === 0) continue;

    const avgScore = data.scores.length
      ? Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length)
      : null;

    let status: 'healthy' | 'moderate' | 'unhealthy' = rule.baseStatus;
    if (avgScore != null) {
      status = avgScore >= 70 ? 'healthy' : avgScore >= 45 ? 'moderate' : 'unhealthy';
    }

    categories.push({
      id: rule.id,
      name: rule.name,
      icon: rule.icon,
      spend: Math.round(data.spend),
      percentage: Math.round((data.spend / total) * 1000) / 10,
      itemCount: data.count,
      avgScore,
      status,
      sampleItems: Array.from(data.samples),
    });
  }

  // Sort by spend descending
  return categories.sort((a, b) => b.spend - a.spend);
}

export function computeStoreBenchmarks(receipts: ReceiptOut[]): StoreBenchmark[] {
  if (!receipts.length) return [];

  const storeMap = new Map<string, { visits: number; spend: number; scores: number[]; healthyCount: number; totalCount: number }>();

  for (const r of receipts) {
    const name = (r.store_name?.trim() || 'Neighborhood Grocer');
    const existing = storeMap.get(name) || { visits: 0, spend: 0, scores: [], healthyCount: 0, totalCount: 0 };
    existing.visits += 1;

    const receiptTotal = r.items?.reduce((sum, i) => sum + (i.price || 0), 0) || 0;
    existing.spend += receiptTotal;

    if (r.score != null) existing.scores.push(r.score);

    if (r.items) {
      for (const item of r.items) {
        existing.totalCount += 1;
        if (item.bucket === 'healthy' || (item.score != null && item.score >= 70)) {
          existing.healthyCount += 1;
        }
      }
    }
    storeMap.set(name, existing);
  }

  const list: StoreBenchmark[] = [];
  let maxScore = -1;
  let healthiestName = '';

  for (const [storeName, data] of storeMap.entries()) {
    const avgScore = data.scores.length
      ? Math.round(data.scores.reduce((a, b) => a + b, 0) / data.scores.length)
      : null;

    if (avgScore != null && avgScore > maxScore) {
      maxScore = avgScore;
      healthiestName = storeName;
    }

    const healthyPercent = data.totalCount > 0 ? Math.round((data.healthyCount / data.totalCount) * 100) : 0;

    list.push({
      storeName,
      visitCount: data.visits,
      totalSpend: Math.round(data.spend),
      avgScore,
      healthyPercent,
      isHealthiest: false,
    });
  }

  // Mark healthiest store
  return list.map(item => ({
    ...item,
    isHealthiest: item.storeName === healthiestName && list.length > 1,
  })).sort((a, b) => (b.avgScore ?? 0) - (a.avgScore ?? 0));
}

export function computeHabitAnalytics(receipts: ReceiptOut[], report: Report): HabitAnalytics {
  let weekdaySpend = 0;
  let weekdayScoreSum = 0;
  let weekdayScoreCount = 0;
  let weekdayCount = 0;

  let weekendSpend = 0;
  let weekendScoreSum = 0;
  let weekendScoreCount = 0;
  let weekendCount = 0;

  const dates: Date[] = [];

  for (const r of receipts) {
    if (!r.purchased_at) continue;
    const d = new Date(`${r.purchased_at}T12:00:00`);
    if (isNaN(d.getTime())) continue;
    dates.push(d);

    const spend = r.items?.reduce((sum, i) => sum + (i.price || 0), 0) || 0;
    const isWeekend = d.getDay() === 0 || d.getDay() === 6;

    if (isWeekend) {
      weekendSpend += spend;
      weekendCount += 1;
      if (r.score != null) {
        weekendScoreSum += r.score;
        weekendScoreCount += 1;
      }
    } else {
      weekdaySpend += spend;
      weekdayCount += 1;
      if (r.score != null) {
        weekdayScoreSum += r.score;
        weekdayScoreCount += 1;
      }
    }
  }

  // Calculate shopping cadence
  let shoppingFrequencyDays: number | null = null;
  if (dates.length >= 2) {
    dates.sort((a, b) => a.getTime() - b.getTime());
    const totalDays = Math.max(1, (dates[dates.length - 1].getTime() - dates[0].getTime()) / (1000 * 60 * 60 * 24));
    shoppingFrequencyDays = Math.round((totalDays / (dates.length - 1)) * 10) / 10;
  }

  const weekdayScore = weekdayScoreCount ? Math.round(weekdayScoreSum / weekdayScoreCount) : (report.average_score ?? null);
  const weekendScore = weekendScoreCount ? Math.round(weekendScoreSum / weekendScoreCount) : (report.average_score ? Math.round(report.average_score * 0.9) : null);

  let insight = 'Maintain balanced nutrition throughout the week.';
  if (weekdayScore != null && weekendScore != null) {
    const diff = weekdayScore - weekendScore;
    if (diff >= 8) {
      insight = `Weekday baskets are significantly healthier (+${diff} pts) than weekend shopping trips. Watch out for weekend impulse snacks!`;
    } else if (diff <= -8) {
      insight = `Weekend grocery trips score higher (+${Math.abs(diff)} pts) than rushed weekday visits. Planning ahead on weekdays can help!`;
    } else {
      insight = 'Consistent nutritional quality between weekdays and weekends—great habit discipline!';
    }
  }

  return {
    weekdaySpend: Math.round(weekdaySpend),
    weekdayScore,
    weekdayCount,
    weekendSpend: Math.round(weekendSpend),
    weekendScore,
    weekendCount,
    shoppingFrequencyDays,
    insight,
  };
}

export function computeScoreDistribution(report: Report, receipts: ReceiptOut[]): ScoreDistribution {
  let tier1 = 0; // 80-100 Superfood / Nutrient Dense
  let tier2 = 0; // 60-79 Good Everyday
  let tier3 = 0; // 40-59 Mindful / Moderate
  let tier4 = 0; // <40 High processed

  let totalItems = 0;

  for (const r of receipts) {
    if (r.items) {
      for (const item of r.items) {
        if (item.score != null) {
          totalItems += 1;
          if (item.score >= 80) tier1 += 1;
          else if (item.score >= 60) tier2 += 1;
          else if (item.score >= 40) tier3 += 1;
          else tier4 += 1;
        }
      }
    }
  }

  // Fallback to report buckets if no item-level scores found
  if (totalItems === 0) {
    const totalCount = report.total_items || 10;
    tier1 = Math.round(totalCount * ((report.spending.percentages.healthy || 60) / 100) * 0.6);
    tier2 = Math.round(totalCount * ((report.spending.percentages.healthy || 60) / 100) * 0.4);
    tier3 = Math.round(totalCount * ((report.spending.percentages.moderate || 25) / 100));
    tier4 = Math.round(totalCount * ((report.spending.percentages.unhealthy || 15) / 100));
    totalItems = tier1 + tier2 + tier3 + tier4 || 1;
  }

  const tiers = [
    {
      label: 'Nutrient Dense',
      scoreRange: '80–100',
      count: tier1,
      percentage: Math.round((tier1 / totalItems) * 100),
      color: colors.green,
    },
    {
      label: 'Wholesome Staples',
      scoreRange: '60–79',
      count: tier2,
      percentage: Math.round((tier2 / totalItems) * 100),
      color: colors.healthy,
    },
    {
      label: 'Moderate / Mindful',
      scoreRange: '40–59',
      count: tier3,
      percentage: Math.round((tier3 / totalItems) * 100),
      color: colors.moderate,
    },
    {
      label: 'Treats & Processed',
      scoreRange: '<40',
      count: tier4,
      percentage: Math.round((tier4 / totalItems) * 100),
      color: colors.unhealthy,
    },
  ];

  let peakDate: { date: string; score: number } | null = null;
  let lowestDate: { date: string; score: number } | null = null;

  if (report.trend.length) {
    let max = -1;
    let min = 101;
    for (const t of report.trend) {
      if (t.score > max) {
        max = t.score;
        peakDate = t;
      }
      if (t.score < min) {
        min = t.score;
        lowestDate = t;
      }
    }
  }

  const scores = report.trend.map(t => t.score);
  let stabilityIndex: ScoreDistribution['stabilityIndex'] = 'High';
  if (scores.length >= 3) {
    const avg = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((sum, s) => sum + Math.pow(s - avg, 2), 0) / scores.length;
    const stdDev = Math.sqrt(variance);
    if (stdDev > 14) stabilityIndex = 'Fluctuating';
    else if (stdDev > 7) stabilityIndex = 'Moderate';
  }

  return {
    tiers,
    peakDate,
    lowestDate,
    averageScore: report.average_score,
    stabilityIndex,
  };
}

export function computeGoalAlignment(
  goal: Profile['goal'] | undefined,
  report: Report,
  receipts: ReceiptOut[]
): GoalAlignment {
  const currentGoal = goal || 'balanced';

  switch (currentGoal) {
    case 'less_sugar': {
      const unhealthySpend = report.spending.percentages.unhealthy || 0;
      const compliance = Math.max(0, Math.min(100, Math.round(100 - unhealthySpend * 1.8)));
      return {
        goal: 'less_sugar',
        goalLabel: 'Low Added Sugar',
        complianceScore: compliance,
        keyObservations: [
          `${100 - Math.round(unhealthySpend)}% of your basket spend is free from high-sugar treats.`,
          report.top_unhealthy.length
            ? `Top sugar impact item: ${report.top_unhealthy[0].name}`
            : 'Zero high-sugar snacks detected in top purchases.',
        ],
        recommendation: 'Prioritize unsweetened beverages and whole fresh fruits over sweetened yogurts or dessert snacks.',
      };
    }
    case 'more_protein': {
      const healthySpend = report.spending.percentages.healthy || 0;
      const compliance = Math.min(100, Math.round(healthySpend * 1.1));
      return {
        goal: 'more_protein',
        goalLabel: 'High Protein Density',
        complianceScore: compliance,
        keyObservations: [
          `Healthy protein foundations represent ${Math.round(healthySpend)}% of your basket.`,
          'Eggs, paneer, Greek yogurt, lentils, and nuts deliver sustained muscle synthesis.',
        ],
        recommendation: 'Aim for at least one primary protein anchor (eggs, paneer, dal, fish, tofu) in every shopping trip.',
      };
    }
    case 'heart_health': {
      const compliance = report.average_score ?? 70;
      return {
        goal: 'heart_health',
        goalLabel: 'Cardiovascular Support',
        complianceScore: compliance,
        keyObservations: [
          `Heart-healthy foods share: ${report.spending.percentages.healthy}% of grocery spend.`,
          'Focus on soluble fibre (oats, beans) and unrefined oils (mustard, olive oil).',
        ],
        recommendation: 'Limit commercial bakery biscuits and fried namkeens to keep trans fats and sodium minimal.',
      };
    }
    case 'balanced':
    default: {
      const compliance = report.average_score ?? 76;
      return {
        goal: 'balanced',
        goalLabel: 'Whole Food Balance',
        complianceScore: compliance,
        keyObservations: [
          `${report.spending.percentages.healthy}% spend dedicated to wholesome nourishment.`,
          `Healthy-to-unhealthy spend ratio: ${Math.round(((report.spending.buckets.healthy || 1) / Math.max(1, report.spending.buckets.unhealthy || 1)) * 10) / 10}x.`,
        ],
        recommendation: 'Keep varying your weekly fresh produce colors to nurture a robust gut microbiome.',
      };
    }
  }
}

export function formatPeriodSummary(report: Report, kpis: ExecutiveKPIs, goal?: Profile['goal']): string {
  const currencySymbol = '₹';
  const grade = kpis.basketGrade.letter;
  const avg = report.average_score != null ? Math.round(report.average_score) : '—';
  const total = report.spending.total.toLocaleString('en-IN');
  const healthyPct = report.spending.percentages.healthy || 0;

  return `📊 EatSmart Nutrition & Spending Report (${report.period})
Period: ${report.start} to ${report.end}
• Basket Nutritional Grade: ${grade} (${avg}/100)
• Total Food Spend: ${currencySymbol}${total} (${report.receipt_count} receipts)
• Health Efficiency Index: ${healthyPct}% healthy spend
• Healthy-to-Treat Ratio: ${kpis.healthyToUnhealthyRatio}x
• Goal: ${(goal || 'balanced').replace('_', ' ').toUpperCase()}
Generated by EatSmart. Good choices, one shop at a time.`;
}
