import { Platform } from 'react-native';
import { Header } from '../src/components/Header';
import { ErrorText, Button, Card, ListRow, Notice, PageTitle, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { csv, currentValue, totals } from '../src/lib/calc';
import { download } from '../src/lib/download';
import { escapeHtml } from '../src/lib/format';
import { loadEntries, loadInvestments } from '../src/lib/finance';
import { useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

/** Downloadable reports built from your own data: CSV everywhere, printable HTML (save as PDF) on the website. */
export default function Reports() {
  const { uid, profile } = useAuth();
  const d = useLoad(async () => ({ inv: await loadInvestments(uid), entries: await loadEntries(uid) }), [uid]);
  const today = new Date().toISOString().slice(0, 10);
  const inv = d.data?.inv ?? [], entries = d.data?.entries ?? [];
  const portfolio = () => csv([['Name', 'Category', 'Sector', 'Stage', 'Risk', 'Invested on', 'Invested (INR)', 'Current value (INR)'], ...inv.map((x) => [x.name, x.category, x.sector, x.stage, x.risk, x.invested_on, x.amount, currentValue(x)])]);
  const txns = (month?: string) => csv([['Date', 'Type', 'Counterparty', 'Note', 'Amount (INR)', 'Balance after (INR)'], ...entries.filter((e) => !month || e.created_at.startsWith(month)).map((e) => [e.created_at, e.kind, e.counterparty, e.note, e.amount_paise / 100, e.balance_after / 100])]);
  function pdf() {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const t = totals(inv);
    const w = window.open('', '_blank'); if (!w) return;
    const rowsHtml = inv.map((x) => `<tr><td>${escapeHtml(x.name)}</td><td>${escapeHtml(x.category)}</td><td style="text-align:right">₹${x.amount.toLocaleString('en-IN')}</td><td style="text-align:right">₹${currentValue(x).toLocaleString('en-IN')}</td></tr>`).join('');
    w.document.write(`<html><head><title>DEDRO financial summary ${today}</title><style>body{font-family:Arial;padding:32px;color:#111}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #ddd;padding:8px;font-size:13px}th{text-align:left}</style></head><body>
      <h2>DEDRO financial summary</h2><p>${escapeHtml(profile?.full_name ?? '')} · ${today} · Demo data, not investment advice.</p>
      <p>Invested ₹${t.invested.toLocaleString('en-IN')} · Current ₹${t.current.toLocaleString('en-IN')} · Return ${t.pct}%</p>
      <table><tr><th>Holding</th><th>Category</th><th style="text-align:right">Invested</th><th style="text-align:right">Value</th></tr>${rowsHtml}</table>
      </body></html>`);
    w.document.close();
    w.focus(); w.print(); // printed from here: the live site's security policy blocks scripts written into a page
  }
  const months = [...new Set(entries.map((e) => e.created_at.slice(0, 7)))].sort().reverse().slice(0, 6);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <ErrorText text={d.err} />
      <PageTitle title="Reports" subtitle="Built from your own records, on your device." />
      <Card style={{ gap: 0 }}>
        <ListRow first title="Financial summary" subtitle={Platform.OS === 'web' ? 'Printable page; choose Save as PDF' : 'Available on the website'} right={<Button title="PDF" size="sm" kind="secondary" disabled={Platform.OS !== 'web' || !inv.length} onPress={pdf} />} />
        <ListRow title="Portfolio report" subtitle={`${inv.length} holdings`} right={<Button title="CSV" size="sm" kind="secondary" disabled={!inv.length} onPress={() => download(`dedro-portfolio-${today}.csv`, portfolio(), 'text/csv')} />} />
        <ListRow title="Transaction report" subtitle={`${entries.length} wallet movements`} right={<Button title="CSV" size="sm" kind="secondary" disabled={!entries.length} onPress={() => download(`dedro-transactions-${today}.csv`, txns(), 'text/csv')} />} />
      </Card>
      <Card style={{ gap: 0 }}>
        {months.length === 0 ? <ListRow first title="Monthly statements" subtitle="Appear after your first wallet activity" /> : months.map((m, i) => (
          <ListRow key={m} first={i === 0} title={`Statement ${m}`} subtitle="Wallet movements that month" right={<Button title="CSV" size="sm" kind="secondary" onPress={() => download(`dedro-statement-${m}.csv`, txns(m), 'text/csv')} />} />
        ))}
      </Card>
      <Notice text="Reports contain demo data only and are not tax or legal documents." />
    </Screen>
  );
}
