/** Pasted signs, decimals, and exponent notation must never become a different count. */
export function parseTreeCount(raw: string): number | undefined {
  const text = raw.trim();
  if (!/^\d+$/.test(text)) return undefined;
  const count = Number(text);
  return Number.isSafeInteger(count) && count > 0 && count <= 999_999_999 ? count : undefined;
}
