type Choice = { id: number; name: string; nutrients: Record<string, number>; confidence: number };
export function uniqueFoodChoices<T extends Choice>(foods: T[], selected?: number | null): T[] {
  const byName = new Map<string, T>();
  for (const food of foods) {
    const key = food.name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const previous = byName.get(key);
    if (!previous || food.id === selected || (previous.id !== selected &&
      (Object.keys(food.nutrients).length > Object.keys(previous.nutrients).length ||
        (Object.keys(food.nutrients).length === Object.keys(previous.nutrients).length && food.confidence > previous.confidence)))) {
      byName.set(key, food);
    }
  }
  return [...byName.values()];
}
