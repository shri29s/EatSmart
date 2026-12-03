// General swap ideas, based on NHS healthier food swaps and clinical nutrition guidelines.
// No product-level claims. Provides educational, whole-food alternatives.
export const SWAP_SOURCE = 'https://www.nhs.uk/healthier-families/food-facts/healthier-food-swaps/';

export type SwapItem = {
  from: string;
  to: string;
  category: string;
  reason: string;
  impact: string;
  tip: string;
  savingsEstimate?: string;
  estimatedScoreDelta?: number;
};

interface Rule {
  match: RegExp;
  skip?: RegExp;
  to: string;
  category: string;
  reason: string;
  impact: string;
  tip: string;
  savingsEstimate: string;
  estimatedScoreDelta: number;
}

const rules: Rule[] = [
  {
    match: /\b(coke|coca[- ]?cola|pepsi|sprite|fanta|thums[- ]?up|limca|mountain[- ]?dew|7[- ]?up|mirinda|frooti|maaza|slice|soda|soft[- ]?drinks?|fizzy[- ]?drinks?|sweetened[- ]?drinks?|sugary[- ]?drinks?|cold[- ]?coffee|frappuccino|frappe|fruit[- ]?punch|energy[- ]?drinks?|red[- ]?bull|monster[- ]?energy|sting|iced[- ]?tea|lemonade|cordial|milkshakes?|syrups?)\b/i,
    skip: /\b(diet|zero|sugar[- ]?free|unsweetened|no added sugar|black coffee|water|plain)\b/i,
    to: 'Fresh tender coconut water or sparkling water with fresh lemon & mint',
    category: 'Beverages',
    reason: 'Liquid sugars are absorbed quickly, leading to rapid blood sugar and insulin spikes.',
    impact: '−25g Sugar · Zero Additives',
    tip: 'Keep chilled sparkling water with a slice of fresh lime for that crisp carbonated fizz without sugar.',
    savingsEstimate: 'Saves ~₹40/bottle',
    estimatedScoreDelta: 8,
  },
  {
    match: /\b(chips|crisps|potato[- ]?chips|lays|pringles|doritos|cheetos|kurkure|nachos|bhujia|aloo[- ]?bhujia|namkeen|sev|chivda|salted[- ]?snacks?|pretzels|salted[- ]?peanuts|corn[- ]?puffs|fryums|french[- ]?fries)\b/i,
    skip: /\b(baked|air[- ]?popped|unsalted|low[- ]?salt|reduced[- ]?salt|roasted chana|makhana)\b/i,
    to: 'Spiced roasted makhana (fox nuts), roasted chana, or baked veggie crisps',
    category: 'Snacks',
    reason: 'Commercial fried snacks are high in refined palm oil, trans fats, and excess sodium.',
    impact: '−65% Sodium · 3x Dietary Fibre',
    tip: 'Toss fox nuts (makhana) in a pan with 1 tsp cold-pressed oil and chaat masala for instant satisfying crunch.',
    savingsEstimate: 'Saves ~₹30/pack',
    estimatedScoreDelta: 6,
  },
  {
    match: /\b(white[- ]?bread|milk[- ]?bread|sandwich[- ]?bread|toast[- ]?bread|burger[- ]?buns?|hot[- ]?dog[- ]?buns?|pav|refined[- ]?flour[- ]?bread|maida[- ]?bread|baguettes?|brioche|croissants?|white[- ]?rolls?)\b/i,
    skip: /\b(wholegrain|wholemeal|multigrain|100% whole wheat|whole wheat|rye|sourdough|sprouted)\b/i,
    to: '100% whole wheat bread, multigrain sourdough, or traditional whole-wheat rotis',
    category: 'Bakery',
    reason: 'Refined flour lacks dietary fibre and B vitamins, causing faster hunger return.',
    impact: '+4g Fibre · Sustained Energy',
    tip: 'Check that "100% whole wheat" is the very first ingredient on the nutritional label, not enriched maida.',
    savingsEstimate: 'Similar price · 2x Fullness',
    estimatedScoreDelta: 5,
  },
  {
    match: /\b(sugary[- ]?cereal|sweetened[- ]?cereal|frosted[- ]?flakes|chocolate[- ]?cereal|chocos|froot[- ]?loops|cocoa[- ]?puffs|sweetened[- ]?muesli|sugary[- ]?granola|corn[- ]?flakes)\b/i,
    skip: /\b(plain oats|rolled oats|steel[- ]?cut oats|unsweetened|zero sugar|sugar[- ]?free|no added sugar|high protein|pure oats)\b/i,
    to: 'Rolled oats with sliced fresh banana, chia seeds, and a dash of cinnamon',
    category: 'Breakfast',
    reason: 'Ultra-processed cereals can contain over 30% added sugar by weight.',
    impact: '−18g Sugar · Heart-Healthy Beta-Glucan',
    tip: 'Cook oats with milk or water, then naturally sweeten with mashed ripe banana or a drizzle of pure honey.',
    savingsEstimate: 'Saves ~₹50/pack',
    estimatedScoreDelta: 7,
  },
  {
    match: /\b(biscuits?|cookies?|oreo|bourbon|good[- ]?day|parle[- ]?g|hide[- ]?&[- ]?seek|marie|cakes?|cupcakes?|pastries|pastry|brownies?|donuts?|doughnuts?|waffles?|sweet[- ]?bakery|sweet[- ]?puff)\b/i,
    skip: /\b(unsweetened|sugar[- ]?free|digestive no sugar|oat biscuits unsweetened)\b/i,
    to: 'Handful of raw walnuts & Medjool dates, or homemade 3-ingredient banana-oat bites',
    category: 'Sweets & Treats',
    reason: 'Packaged bakery goods combine hydrogenated vegetable shortening with refined cane sugar.',
    impact: '−16g Sugar · Heart-Protective Fats',
    tip: 'Keep whole seasonal fruits and raw unsalted nuts in sight on your kitchen counter for mindful snacking.',
    savingsEstimate: 'Saves ~₹35/pack',
    estimatedScoreDelta: 6,
  },
  {
    match: /\b(chocolates?|chocolate[- ]?bars?|dairy[- ]?milk|kitkat|snickers|5[- ]?star|cadbury|toffee|candies|candy|gummies|marshmallows?|lollipops?|mithai|halwa|gulab[- ]?jamun)\b/i,
    skip: /\b(dark chocolate 7\d%|dark chocolate 8\d%|dark chocolate 9\d%|unsweetened cocoa|sugar[- ]?free|no added sugar|cereal)\b/i,
    to: '70%+ Dark chocolate square or raw almonds lightly dusted with pure cocoa',
    category: 'Sweets & Treats',
    reason: 'Dark chocolate (70%+) provides rich flavanol antioxidants with 60% less sugar than milk bars.',
    impact: '−14g Sugar · Rich in Flavanols',
    tip: 'Savor one single square of 70% dark chocolate slowly with warm tea—it delivers deep satiety.',
    savingsEstimate: 'Better value per serving',
    estimatedScoreDelta: 5,
  },
  {
    match: /\b(instant[- ]?noodles?|maggi|top[- ]?ramen|cup[- ]?noodles?|hakka[- ]?noodles|ramen|frozen[- ]?nuggets|nuggets|frozen[- ]?pizza|processed[- ]?pizza)\b/i,
    skip: /\b(whole[- ]?wheat|millet|air[- ]?fried|homemade|brown rice noodles)\b/i,
    to: 'Whole-wheat or millet vegetable noodles, or homemade vegetable broth with tofu/paneer',
    category: 'Convenience Meals',
    reason: 'Instant fried noodle cakes and spice sachets pack excessive sodium and artificial flavor enhancers.',
    impact: '−50% Sodium · Clean Ingredients',
    tip: 'Toss millet noodles with fresh sautéed bell peppers, carrots, garlic, and a splash of low-sodium tamari.',
    savingsEstimate: 'Higher nutritional density',
    estimatedScoreDelta: 7,
  },
  {
    match: /\b(sausages?|salami|bacon|pepperoni|hot[- ]?dogs?|processed[- ]?ham|bologna|frankfurter)\b/i,
    skip: /\b(fresh chicken|fresh breast|fish|lean|organic|tofu|paneer)\b/i,
    to: 'Fresh grilled chicken breast, boiled organic eggs, grilled paneer/tofu, or spiced lentils',
    category: 'Proteins',
    reason: 'Processed deli meats are classified as group 1 carcinogens due to sodium nitrites and curing agents.',
    impact: '−70% Saturated Fat · Nitrite Free',
    tip: 'Marinate fresh chicken breast or paneer in yogurt, garlic, lemon, and turmeric for delicious smokiness.',
    savingsEstimate: 'More protein per rupee',
    estimatedScoreDelta: 8,
  },
  {
    match: /\b(nutella|chocolate[- ]?spread|jams?|marmalade|sweetened[- ]?condensed[- ]?milk|mayonnaise|mayo|salad[- ]?cream|high[- ]?sugar[- ]?ketchup)\b/i,
    skip: /\b(100% peanut butter|unsweetened|pure fruit|greek yogurt|mustard|hummus)\b/i,
    to: '100% single-ingredient peanut/almond butter, mashed ripe avocado, or homemade hummus',
    category: 'Pantry',
    reason: 'Commercial spreads are emulsified with refined palm oils, high-fructose corn syrups, and thickeners.',
    impact: 'Zero Palm Oil · Clean Monounsaturated Fats',
    tip: 'Mash avocado with lemon juice, pinch of sea salt, and black pepper for a creamy spread.',
    savingsEstimate: 'Dense lasting nutrition',
    estimatedScoreDelta: 6,
  },
  {
    match: /\b(ice[- ]?cream|kulfi|gelato|popsicles?|cornetto|sundae|frozen[- ]?desserts?)\b/i,
    skip: /\b(greek yogurt|sugar[- ]?free|sorbet no sugar)\b/i,
    to: 'Blended frozen banana "nice cream" with berries, or chilled Greek yogurt with a drizzle of honey',
    category: 'Desserts',
    reason: 'Standard ice creams combine saturated butterfat and heavy refined sucrose syrup.',
    impact: '−22g Sugar · Natural Probiotics',
    tip: 'Freeze sliced overripe bananas and blend in a food processor with 1 spoonful of peanut butter for instant soft-serve.',
    savingsEstimate: 'Saves ~₹60/tub',
    estimatedScoreDelta: 6,
  },
  {
    match: /\b(vanaspati|dalda|hydrogenated[- ]?oil|refined[- ]?palm[- ]?oil|margarine|shortening)\b/i,
    skip: /\b(cold[- ]?pressed|kachi[- ]?ghani|extra[- ]?virgin|olive[- ]?oil|a2 ghee)\b/i,
    to: 'Cold-pressed mustard or sesame oil, extra virgin olive oil, or moderate grass-fed A2 ghee',
    category: 'Pantry',
    reason: 'Industrial hydrogenation creates harmful trans fatty acids that elevate LDL and inflammation.',
    impact: 'Zero Trans Fats · Heart Friendly',
    tip: 'Switch to cold-pressed kachi-ghani oils for Indian cooking and extra virgin olive oil for cold drizzles.',
    savingsEstimate: 'Protects cardiovascular health',
    estimatedScoreDelta: 7,
  },
  {
    match: /\b(white[- ]?sugar|refined[- ]?sugar|caster[- ]?sugar|powdered[- ]?sugar|corn[- ]?syrup|glucose[- ]?syrup)\b/i,
    skip: /\b(jaggery|raw honey|stevia|monk fruit|date paste)\b/i,
    to: 'Organic unrefined jaggery (gud), raw unfiltered honey, or whole date paste in moderation',
    category: 'Pantry',
    reason: 'Refined sugar undergoes sulfur bleaching and stripping, leaving empty calories with zero micronutrients.',
    impact: 'Unrefined · Retains Iron & Magnesium',
    tip: 'Blend soaked pitted dates with a little warm water to make an all-natural sweetener for desserts.',
    savingsEstimate: 'Better micronutrient balance',
    estimatedScoreDelta: 5,
  },
];

export const proactivePantrySwaps: SwapItem[] = [
  {
    from: 'Polished white rice / refined grains',
    to: 'Brown basmati, red rice, or foxtail millet',
    category: 'Grains & Staples',
    reason: 'Whole millets and unpolished grains deliver 4x more dietary fibre and prevent insulin spikes.',
    impact: '+4g Fibre · Low Glycemic Index',
    tip: 'Start by mixing 50% brown rice with 50% white rice to easily adapt to the nuttier texture.',
    savingsEstimate: 'Better satiety per meal',
    estimatedScoreDelta: 6,
  },
  {
    from: 'Standard refined table salt',
    to: 'Sendha namak (Himalayan rock salt)',
    category: 'Pantry Essentials',
    reason: 'Rock salt is naturally harvested without artificial anti-caking agents and contains trace minerals.',
    impact: 'Trace Minerals · Less Processed',
    tip: 'Use sendha namak in daily cooking—its flavor is subtle and pleasant.',
    savingsEstimate: 'Pure mineral staple',
    estimatedScoreDelta: 4,
  },
  {
    from: 'Flavored commercial fruit yogurt',
    to: 'Unsweetened Greek yogurt with fresh berries',
    category: 'Dairy & Milks',
    reason: 'Flavored yogurts often hide up to 16g of added sugar in a tiny cup.',
    impact: '2x Protein · Zero Added Sugar',
    tip: 'Fold diced fresh mango, strawberries, or pomegranate seeds into thick plain curd.',
    savingsEstimate: 'Saves ~₹30/cup',
    estimatedScoreDelta: 5,
  },
  {
    from: 'Sweetened milk tea or 3-in-1 instant coffee',
    to: 'Freshly brewed green tea, peppermint tea, or black coffee',
    category: 'Beverages',
    reason: 'Multiple cups of sweetened tea or premix coffee silently add 20–40g of refined sugar daily.',
    impact: '−20g Sugar Daily · Rich in Polyphenols',
    tip: 'Infuse whole green tea leaves with crushed cardamom and ginger for authentic aroma without sugar.',
    savingsEstimate: 'Saves ~₹25/cup',
    estimatedScoreDelta: 6,
  },
  {
    from: 'Refined sunflower or palm cooking oil',
    to: 'Cold-pressed mustard oil or extra-virgin olive oil',
    category: 'Pantry Essentials',
    reason: 'Cold-pressed extraction preserves natural antioxidants, polyphenols, and healthy fatty acid profiles.',
    impact: 'Heart-Healthy Fats · Chemical Free',
    tip: 'A small quantity of aromatic cold-pressed oil goes a long way in traditional tadkas and curries.',
    savingsEstimate: 'Heart protective',
    estimatedScoreDelta: 5,
  },
];

export function foodSwaps(items: { name: string; spend?: number; score?: number | null }[]): SwapItem[] {
  const seenTargets = new Set<string>();
  const seenSources = new Set<string>();

  // Prioritize lower-scoring items, then higher spend
  const sorted = [...items].sort((a, b) => {
    const scoreA = a.score ?? 50;
    const scoreB = b.score ?? 50;
    if (scoreA !== scoreB) return scoreA - scoreB;
    return (b.spend ?? 0) - (a.spend ?? 0);
  });

  const results: SwapItem[] = [];

  for (const item of sorted) {
    const cleanName = item.name.trim();
    if (!cleanName || seenSources.has(cleanName.toLowerCase())) continue;

    for (const rule of rules) {
      if (rule.match.test(cleanName) && (!rule.skip || !rule.skip.test(cleanName))) {
        if (!seenTargets.has(rule.to.toLowerCase())) {
          seenTargets.add(rule.to.toLowerCase());
          seenSources.add(cleanName.toLowerCase());
          results.push({
            from: cleanName,
            to: rule.to,
            category: rule.category,
            reason: rule.reason,
            impact: rule.impact,
            tip: rule.tip,
            savingsEstimate: rule.savingsEstimate,
            estimatedScoreDelta: rule.estimatedScoreDelta,
          });
          break;
        }
      }
    }
    if (results.length >= 4) break;
  }

  return results;
}

export function proactiveSwaps(): SwapItem[] {
  return proactivePantrySwaps;
}

export function calculateSwapImpact(
  currentScore: number | null | undefined,
  swaps: SwapItem[]
): { projectedScore: number; scoreDelta: number; estimatedMonthlySavings: number } {
  const base = currentScore ?? 70;
  if (!swaps.length) {
    return { projectedScore: Math.round(base), scoreDelta: 0, estimatedMonthlySavings: 0 };
  }
  const points = Math.min(18, Math.round(swaps.reduce((sum, s) => sum + (s.estimatedScoreDelta || 5), 0) / swaps.length * 1.4));
  const projected = Math.min(100, Math.round(base + points));
  const savings = swaps.length * 125; // estimated monthly ₹ savings
  return {
    projectedScore: projected,
    scoreDelta: projected - Math.round(base),
    estimatedMonthlySavings: savings,
  };
}

export function previousSpend(total: number, change: number | null | undefined): number | null {
  if (!Number.isFinite(total) || total < 0 || change == null || !Number.isFinite(change) || change <= -100) return null;
  const previous = total / (1 + change / 100);
  return Number.isFinite(previous) ? previous : null;
}
