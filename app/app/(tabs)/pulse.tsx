import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CompanySwitcher } from '../../src/components/CompanySwitcher';
import { Header } from '../../src/components/Header';
import { OpsAttention } from '../../src/components/OpsAttention';
import { Glyph } from '../../src/components/icons';
import { Avatar } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented, Shimmer, StatTile } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { inrShort } from '../../src/lib/format';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';
import { alertsFor, canDo, groupTotals, loadSummary, roleLabel, selectCompany, useCompanies, useSelection, type Area, type MyCo, type Summary } from '../../src/lib/venture';
import { c, r, sp } from '../../src/theme';

type Range = 'month' | '90d' | 'year' | 'all';
const RANGES: [Range, string][] = [['month', 'This month'], ['90d', '90 days'], ['year', 'This year'], ['all', 'All time']];
const iso = (d: Date) => d.toISOString().slice(0, 10);
function rangeDates(k: Range): [string | undefined, string | undefined] {
  const n = new Date();
  if (k === 'month') return [iso(new Date(n.getFullYear(), n.getMonth(), 1)), undefined];
  if (k === '90d') return [iso(new Date(n.getTime() - 90 * 864e5)), undefined];
  if (k === 'year') return [iso(new Date(n.getFullYear(), 0, 1)), undefined];
  return [undefined, undefined];
}
const money = (v: number | null) => (v == null ? '—' : inrShort(v));

/** PULSE (founder): one command centre for every company you run, or one company at a time. Figures come from your own records only. */
export default function Pulse() {
  const { uid } = useAuth();
  const q = useCompanies();
  const sel = useSelection();
  const [range, setRange] = useState<Range>('month');
  const list = useMemo(() => (q.data ?? []).filter((x) => !x.archived_at), [q.data]);
  const current = list.find((x) => x.id === sel.selected) ?? list[0] ?? null;
  const all = sel.consolidated && list.length > 1;
  const num = useLoad(async () => {
    if (!uid) return null;
    const [from, to] = rangeDates(range);
    const [s, inv] = await Promise.all([loadSummary(from, to), supabase.rpc('my_invitations')]);
    return { s, invites: inv.error || !Array.isArray(inv.data) ? 0 : (inv.data as { status: string }[]).filter((x) => x.status === 'invited').length };
  }, [uid, range]);

  const by = new Map((num.data?.s ?? []).map((x) => [x.company_id, x]));
  const scope: MyCo[] = all ? list : current ? [current] : [];
  const sums = scope.map((x) => by.get(x.id)).filter((x): x is Summary => !!x);
  const t = groupTotals(sums);
  const ready = !!num.data && !!q.data;
  const hide = (k: 'finance' | 'sales' | 'projects') => ready && sums.length > 0 && t.hidden[k] === sums.length;
  const note = (k: 'finance' | 'sales' | 'projects') => (t.hidden[k] && t.hidden[k] < sums.length ? `Not counting ${t.hidden[k]} you cannot open` : hide(k) ? 'Not in your role' : undefined);
  const alerts = scope.flatMap((co) => alertsFor(co, by.get(co.id)).map((a) => ({ co, a })));
  const open = (co: MyCo, href: string) => { selectCompany(co.id); router.push(href as never); };
  const can = (area: Area, lvl: 'r' | 'rw' = 'rw') => !!current && canDo(current, area, lvl);

  return (
    <Screen header={<Header />}>
      <PageTitle title="PULSE" icon="spark" subtitle="Your companies at a glance. Numbers come from the records you and your team enter." />
      <ErrorText text={q.err ?? num.err} />
      {q.data && list.length === 0 ? (
        <Empty title="Add your first business" body="Create a company, join one you work in, or accept an invitation. Everything on PULSE is built from your companies." icon="building"
          action={<Button title="Add business" onPress={() => router.push('/add-business')} />} />
      ) : (
        <>
          {num.data && num.data.invites > 0 ? (
            <Pressable onPress={() => router.push('/add-business')} accessibilityRole="button" accessibilityLabel="Open your invitations"
              style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: r.md, backgroundColor: c.active }}>
              <Glyph name="mail" size={20} color={c.amethystBright} />
              <Text style={{ color: c.ink, fontWeight: '700', flex: 1 }}>You have {num.data.invites} team invitation{num.data.invites > 1 ? 's' : ''}</Text>
              <Glyph name="next" size={16} color={c.faint} />
            </Pressable>
          ) : null}
          <CompanySwitcher allowAll />
          <Segmented value={range} onChange={setRange} options={RANGES} />
          {current && !all ? <OpsAttention companyId={current.id} /> : null}
          {!ready ? <Shimmer width="100%" height={200} radius={12} /> : (
            <>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
                <StatTile label="Revenue" value={hide('finance') ? '—' : money(t.income)} sub={note('finance')} />
                <StatTile label="Expenses" value={hide('finance') ? '—' : money(t.expense)} sub={note('finance')} />
                <StatTile label="Profit" value={hide('finance') ? '—' : money(t.profit)} tone={!hide('finance') && t.profit < 0 ? 'loss' : 'gain'} sub={hide('finance') ? undefined : t.profit < 0 ? 'Spending is above income' : 'Income minus spending'} />
                <StatTile label="Invoices waiting" value={hide('finance') ? '—' : money(t.receivable)} sub="Sent, not yet paid" />
                <StatTile label="Sales pipeline" value={hide('sales') ? '—' : money(t.pipeline)} sub={note('sales') ?? 'Open leads and proposals'} />
                <StatTile label="Active projects" value={hide('projects') ? '—' : String(t.projects)} sub={hide('projects') ? 'Not in your role' : `${t.tasksOpen} open task${t.tasksOpen === 1 ? '' : 's'}`} />
                <StatTile label="Overdue tasks" value={hide('projects') ? '—' : String(t.overdue)} tone={t.overdue ? 'loss' : undefined} sub={t.overdue ? 'Need attention' : 'On track'} />
                <StatTile label="Team" value={String(t.team)} sub="Active members" />
              </View>
              <Text style={{ color: c.faint, fontSize: 11.5 }}>Amounts are in rupees and simulated. A dash means your role does not include that area.</Text>

              {all ? (
                <Card style={{ gap: sp.xs }}>
                  <SectionHeader title="By company" caption="Every figure keeps its source company" />
                  {list.map((co, i) => {
                    const s = by.get(co.id);
                    return (
                      <ListRow key={co.id} first={i === 0} title={co.name} icon="building"
                        subtitle={s ? `${roleLabel(co.role)} · Revenue ${money(s.income)} · Spending ${money(s.expense)} · ${s.team} team` : roleLabel(co.role)}
                        value={s?.income != null ? money(s.income - (s.expense ?? 0)) : undefined} tone={s?.income != null && s.income - (s.expense ?? 0) < 0 ? 'loss' : 'gain'}
                        onPress={() => open(co, '/execute')} />
                    );
                  })}
                </Card>
              ) : null}

              <Card style={{ gap: sp.xs }}>
                <SectionHeader title="Needs attention" />
                {alerts.length === 0 ? <Text style={{ color: c.muted, paddingVertical: sp.sm }}>Nothing needs attention right now.</Text> : alerts.map(({ co, a }, i) => (
                  <ListRow key={co.id + a} first={i === 0} icon="info" title={a} subtitle={co.name}
                    onPress={() => open(co, a.includes('task') ? '/work' : a.includes('Invoices') ? '/books' : `/company/manage/${co.id}`)} />
                ))}
              </Card>
            </>
          )}

          {current && !all ? (
            <Card style={{ gap: sp.sm }}>
              <SectionHeader title={`Quick actions · ${current.name}`} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
                {([['Add transaction', '/books', 'finance', 'wallet'], ['Customers', '/crm', 'sales', 'handshake'], ['Tasks', '/work', 'projects', 'list'], ['Team and access', '/team', 'members', 'users']] as [string, string, Area, string][]).map(([l, h, area, ic]) => {
                  const ok = canDo(current, area, area === 'members' ? 'r' : 'rw');
                  return (
                    <Pressable key={l} disabled={!ok} onPress={() => router.push(h as never)} accessibilityRole="button" accessibilityLabel={ok ? l : `${l}. Not in your role`}
                      style={({ pressed }) => ({ flexBasis: 140, flexGrow: 1, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: sp.sm, padding: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface2, opacity: ok ? 1 : 0.45 })}>
                      <Glyph name={ok ? ic : 'lock'} size={18} color={c.amethystBright} />
                      <Text style={{ color: c.ink, fontWeight: '700', fontSize: 13.5 }} numberOfLines={1}>{l}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          ) : null}

          <Card style={{ gap: sp.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name="spark" size={18} color={c.amethystBright} /></View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }}>AI business assistant</Text>
                <Text style={{ color: c.faint, fontSize: 12 }}>Drafts plans, pitches and summaries from what you paste. It never approves payroll, makes payments or changes your records.</Text>
              </View>
            </View>
            <Button title="Open assistant" kind="secondary" onPress={() => router.push('/ai?ws=business')} />
          </Card>
          {!can('finance', 'r') && current ? <Notice text={`You are signed in to ${current.name} as ${roleLabel(current.role)}. Some areas are hidden for your role.`} /> : null}
        </>
      )}
    </Screen>
  );
}
