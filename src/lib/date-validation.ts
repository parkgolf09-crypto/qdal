/** 実在する年月日か（2月30日・4月31日などを弾く）。未来日は出生日にあり得ないため弾く。
 *  タイムゾーン差で「今日」がUTC基準とずれるため1日分の猶予を持たせる。 */
export function isValidYmd(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12) return false;
  const days = new Date(year, month, 0).getDate();
  if (day < 1 || day > days) return false;
  const now = new Date();
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const inputUtc = Date.UTC(year, month - 1, day);
  return inputUtc <= todayUtc + 86400000;
}

export function isValidHour(hour: number | null): boolean {
  return hour === null || (Number.isInteger(hour) && hour >= 0 && hour <= 23);
}
