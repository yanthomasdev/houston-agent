/** Chooses a random value from a non-empty array. */
export function randomItem<const T extends readonly [unknown, ...unknown[]]>(items: T): T[number] {
  return items[Math.floor(Math.random() * items.length)] ?? items[0];
}

/** Chooses a random integer between a `min` and `max`, inclusive. */
export function randomBetween(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
