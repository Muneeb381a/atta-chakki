const karachi = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' });

/** The shop's date, `offset` days from today, as YYYY-MM-DD. */
export const shopDay = (offset = 0) => karachi.format(new Date(Date.now() + offset * 24 * 60 * 60 * 1000));

export type Range = 'thisMonth' | 'lastMonth' | 'all';

export function monthRange(range: Range): { from: string; to: string } {
  if (range === 'all') return { from: '', to: '' };
  const today = shopDay();
  if (range === 'thisMonth') return { from: `${today.slice(0, 8)}01`, to: today };
  const lastDay = new Date(Date.parse(`${today.slice(0, 8)}01T00:00:00Z`) - 1).toISOString().slice(0, 10);
  return { from: `${lastDay.slice(0, 8)}01`, to: lastDay };
}
