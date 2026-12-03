export type Period = 'weekly' | 'monthly';
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00`);
  return !Number.isNaN(parsed.getTime()) && localDate(parsed) === value;
}
export function shiftPeriod(value: string, period: Period, direction: number): string {
  const date = new Date(`${value}T12:00:00`);
  if (period === 'monthly') { date.setDate(1); date.setMonth(date.getMonth() + direction); }
  else date.setDate(date.getDate() + direction * 7);
  return localDate(date);
}
export function periodLabel(value: string, period: Period): string {
  const date = new Date(`${value}T12:00:00`);
  if (period === 'monthly') return date.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  const end = new Date(date); end.setDate(end.getDate() + 6);
  const options = { day: 'numeric', month: 'short', year: 'numeric' } as const;
  return `${date.toLocaleDateString('en-IN', options)} – ${end.toLocaleDateString('en-IN', options)}`;
}
