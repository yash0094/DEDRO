/** Months of cash left. Null when income covers costs (no burn). */
export function runwayMonths(cash: number, monthlyCosts: number, monthlyRevenue: number): number | null {
  const burn = monthlyCosts - monthlyRevenue;
  if (!(burn > 0)) return null;
  return Math.max(0, Math.round((cash / burn) * 10) / 10);
}
/** Money to have before launch: one-time costs plus a buffer of months of running costs. */
export function startupNeed(oneTime: number, monthlyCosts: number, bufferMonths: number): number {
  return oneTime + monthlyCosts * bufferMonths;
}
/** A rough range from yearly revenue and a low and high multiple. An illustration, not a valuation. */
export function revenueRange(yearlyRevenue: number, low = 2, high = 6): [number, number] {
  return [yearlyRevenue * low, yearlyRevenue * high];
}
export const FORMATION: [string, string][] = [
  ['idea', 'Write the idea in one sentence and name the customer'],
  ['talk', 'Speak to 10 possible customers'],
  ['name', 'Pick a name and check it is free'],
  ['structure', 'Choose a structure (for example private limited or LLP) with a professional'],
  ['register', 'Register the company'],
  ['pan', 'Get the company PAN and TAN'],
  ['bank', 'Open a business bank account'],
  ['gst', 'Check whether you need GST registration'],
  ['agreement', 'Sign a founders agreement'],
  ['books', 'Start keeping books from day one'],
];
