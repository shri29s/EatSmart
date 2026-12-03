import type { ReceiptOut, Report } from '@/api/hooks';

const now = new Date();
const dateOffset = (daysAgo: number) => {
  const d = new Date(now);
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
};

const today = dateOffset(0);

export const sampleReceipts: ReceiptOut[] = [
  {
    id: 'sample-1',
    raw_ocr_text: 'Nature\'s Basket - Fresh Groceries',
    store_name: "Nature's Basket",
    currency: 'INR',
    purchased_at: dateOffset(2),
    status: 'scored',
    score: 84,
    items: [
      { id: '1-1', name: 'Fresh organic spinach', quantity: 1, price: 45, score: 89, bucket: 'healthy' },
      { id: '1-2', name: 'Greek yogurt unsweetened', quantity: 1, price: 120, score: 82, bucket: 'healthy' },
      { id: '1-3', name: 'Rolled oats', quantity: 1, price: 160, score: 85, bucket: 'healthy' },
      { id: '1-4', name: 'Raw almonds', quantity: 1, price: 240, score: 80, bucket: 'healthy' },
      { id: '1-5', name: 'Fresh Shimla apples', quantity: 1, price: 180, score: 91, bucket: 'healthy' },
    ],
  },
  {
    id: 'sample-2',
    raw_ocr_text: 'The neighborhood market - Daily Staples',
    store_name: 'The neighborhood market',
    currency: 'INR',
    purchased_at: dateOffset(5),
    status: 'scored',
    score: 72,
    items: [
      { id: '2-1', name: 'Whole wheat bread', quantity: 1, price: 60, score: 62, bucket: 'moderate' },
      { id: '2-2', name: 'Fresh ripe bananas', quantity: 1, price: 55, score: 88, bucket: 'healthy' },
      { id: '2-3', name: 'Fresh paneer', quantity: 1, price: 110, score: 72, bucket: 'healthy' },
      { id: '2-4', name: 'Toned cow milk', quantity: 1, price: 65, score: 75, bucket: 'healthy' },
      { id: '2-5', name: 'Organic green tea', quantity: 1, price: 150, score: 85, bucket: 'healthy' },
    ],
  },
  {
    id: 'sample-3',
    raw_ocr_text: 'QuickMart Convenience Express',
    store_name: 'QuickMart Convenience',
    currency: 'INR',
    purchased_at: dateOffset(9),
    status: 'scored',
    score: 48,
    items: [
      { id: '3-1', name: 'Coca-Cola 500ml', quantity: 1, price: 40, score: 26, bucket: 'unhealthy' },
      { id: '3-2', name: 'Lays Potato Chips', quantity: 1, price: 35, score: 32, bucket: 'unhealthy' },
      { id: '3-3', name: 'Oreo Biscuits', quantity: 1, price: 45, score: 38, bucket: 'unhealthy' },
      { id: '3-4', name: 'Sparkling mineral water', quantity: 1, price: 50, score: 85, bucket: 'healthy' },
    ],
  },
  {
    id: 'sample-4',
    raw_ocr_text: 'Reliance Fresh Supermarket',
    store_name: 'Reliance Fresh',
    currency: 'INR',
    purchased_at: dateOffset(14),
    status: 'scored',
    score: 78,
    items: [
      { id: '4-1', name: 'Farm fresh brown eggs 6pk', quantity: 1, price: 90, score: 82, bucket: 'healthy' },
      { id: '4-2', name: 'Cold-pressed mustard oil 1L', quantity: 1, price: 190, score: 76, bucket: 'healthy' },
      { id: '4-3', name: 'Whole wheat chakki atta 5kg', quantity: 1, price: 260, score: 78, bucket: 'healthy' },
      { id: '4-4', name: 'Dark chocolate 75%', quantity: 1, price: 120, score: 68, bucket: 'moderate' },
      { id: '4-5', name: 'Marie light biscuits', quantity: 1, price: 40, score: 54, bucket: 'moderate' },
    ],
  },
];

export const sampleReport: Report = {
  period: 'monthly',
  start: today,
  end: today,
  receipt_count: 12,
  total_items: 36,
  scored_items: 36,
  unknown_items: 0,
  average_score: 76,
  spending: {
    total: 4280,
    buckets: { healthy: 2740, moderate: 1040, unhealthy: 500, unknown: 0 },
    percentages: { healthy: 64, moderate: 24.3, unhealthy: 11.7, unknown: 0 },
    unpriced_items: 0,
    change_percent: -8.2,
  },
  trend: [
    { date: dateOffset(14), score: 68 },
    { date: dateOffset(9), score: 58 },
    { date: dateOffset(5), score: 72 },
    { date: dateOffset(2), score: 84 },
    { date: today, score: 76 },
  ],
  top_unhealthy: [
    { name: 'Coca-Cola 500ml', spend: 280 },
    { name: 'Lays Potato Chips', spend: 220 },
  ],
  top_healthy: [
    { name: 'Fresh organic vegetables', spend: 860 },
    { name: 'Greek yogurt & nuts', spend: 640 },
    { name: 'Whole grains & oats', spend: 580 },
  ],
};
