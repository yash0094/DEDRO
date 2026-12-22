/** Small pure rules for the Investor screens added on top of the existing ones. Tested in investorExtras.test.ts. */

/** The six steps shown above the deal stages. The stage names themselves are unchanged. */
export const DEAL_STEPS = ['Discover', 'Review', 'Due diligence', 'Discussion', 'Commitment', 'Completion'] as const;
const STEP_OF: Record<string, number> = { sourced: 0, screening: 1, reviewing: 1, diligence: 2, offer: 3, decision: 4, invested: 5 };
/** The step a stage belongs to, or -1 for rejected and archived deals. */
export const stepOf = (stage: string) => STEP_OF[stage] ?? -1;
export const stepCounts = (deals: { stage: string }[]) => DEAL_STEPS.map((_, i) => deals.filter((d) => stepOf(d.stage) === i).length);

type Flow = { investment_id: string; kind: string; amount: number; cost_rupees?: number | null };
/**
 * Splits the total gain into realised (money already received, less what the sold part had cost) and unrealised.
 * Returns null when a sale has no cost written down, or there is no sale at all: the split is then not guessed.
 */
export function realisedSplit(valueNow: number, moneyIn: number, flows: Flow[]): { realised: number; unrealised: number } | null {
  const sales = flows.filter((f) => f.kind === 'proceeds');
  if (!sales.length || sales.some((f) => f.cost_rupees == null)) return null;
  const sum = (l: number[]) => l.reduce((s, x) => s + x, 0);
  const cost = sum(sales.map((f) => Number(f.cost_rupees)));
  const income = sum(flows.filter((f) => ['dividend', 'interest', 'distribution'].includes(f.kind)).map((f) => f.amount));
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return { realised: r2(sum(sales.map((f) => f.amount)) - cost + income), unrealised: r2(valueNow - (moneyIn - cost)) };
}

export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
