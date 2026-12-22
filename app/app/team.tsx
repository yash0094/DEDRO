import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { CompanySwitcher } from '../src/components/CompanySwitcher';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { useMyCompanies } from '../src/lib/useCompany';
import { useLoad } from '../src/lib/useLoad';
import { AREAS, OPS_AREAS, auditLabel, canDo, GRANTABLE, ROLES, roleLabel, type Area } from '../src/lib/venture';
import { useUpdate19 } from '../src/lib/ready';
import { c, r, sp } from '../src/theme';

type Member = { user_id: string; full_name: string; username: string; role: string; title: string; areas: string[]; status: string; ownership_pct: number | null };
type Level = '' | 'r' | 'rw';
const LEVELS: [Level, string][] = [['', 'None'], ['r', 'View'], ['rw', 'Change']];
const ALL_AREAS = [...AREAS, ...OPS_AREAS];   // saving keeps every area a person already has
const toLevels = (areas: string[]) => Object.fromEntries(ALL_AREAS.map(([a]) => [a, (areas.includes(`${a}:rw`) ? 'rw' : areas.includes(`${a}:r`) ? 'r' : '') as Level]));
const fromLevels = (l: Record<string, Level>) => ALL_AREAS.flatMap(([a]) => (l[a] ? [`${a}:${l[a]}`] : []));
const nameOf = (m: { full_name: string; username: string }) => m.full_name || (m.username ? `@${m.username}` : 'Someone');

/** What a custom role can see or change, one area at a time. */
function AreaPicker({ value, onChange }: { value: Record<string, Level>; onChange: (v: Record<string, Level>) => void }) {
  const areas = useUpdate19() ? ALL_AREAS : AREAS;
  return (
    <View style={{ gap: sp.sm }}>
      {areas.map(([a, label]) => (
        <View key={a} style={{ gap: 4 }}>
          <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>{label}</Text>
          <Pills value={value[a] ?? ''} onChange={(v) => onChange({ ...value, [a]: v })} options={LEVELS} />
        </View>
      ))}
    </View>
  );
}

/** Team and access for the open company: who is on the team, what each role can do, requests, invitations and the activity log. */
export default function Team() {
  const { uid, isGuest } = useAuth();
  const areas = useUpdate19() ? ALL_AREAS : AREAS;
  const mine = useMyCompanies();
  const co = mine.current;
  const manage = canDo(co, 'members', 'rw');
  const see = canDo(co, 'members', 'r');
  const isOwner = !!co?.is_owner;
  const roles = ROLES.filter((x) => x[0] !== 'owner' && (isOwner || (x[0] !== 'director' && x[0] !== 'admin')));

  const team = useLoad(async () => {
    if (!co || !see) return [] as Member[];
    const { data, error } = await supabase.rpc('company_team', { p_company: co.id });
    if (error) throw error;
    return (Array.isArray(data) ? data : []) as Member[];
  }, [co?.id, see]);
  const log = useLoad(async () => {
    if (!co || !see) return [];
    const { data, error } = await supabase.from('company_audit').select('id,actor,action,subject,created_at').eq('company_id', co.id).order('created_at', { ascending: false }).limit(30);
    if (error) throw error;
    return data as { id: number; actor: string | null; action: string; subject: string; created_at: string }[];
  }, [co?.id, see]);

  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  // invite
  const [uname, setUname] = useState('');
  const [role, setRole] = useState<string>('employee');
  const [title, setTitle] = useState('');
  const [lv, setLv] = useState<Record<string, Level>>(toLevels([]));
  // edit one member
  const [who, setWho] = useState<Member | null>(null);
  const [wRole, setWRole] = useState('employee');
  const [wTitle, setWTitle] = useState('');
  const [wLv, setWLv] = useState<Record<string, Level>>(toLevels([]));
  const [sure, setSure] = useState(false);
  // my own details
  const [myTitle, setMyTitle] = useState<string | null>(null);
  const [myPct, setMyPct] = useState<string | null>(null);
  const [leave, setLeave] = useState(false);

  const run = async (fn: () => PromiseLike<{ data: unknown; error: unknown }>, done: string, after?: () => void) => {
    setBusy(true); setErr(null); setOk(null);
    const res = await fn();
    setBusy(false);
    if (res.error) { setErr(errorText(res.error)); return false; }
    if (res.data !== 'ok') { setErr(String(res.data)); return false; }
    setOk(done); team.reload(); log.reload(); mine.reload(); after?.();
    return true;
  };

  async function invite() {
    if (!co) return;
    const u = uname.trim().replace(/^@/, '').toLowerCase();
    if (u.length < 3) return setErr('Type their DEDRO username');
    setBusy(true); setErr(null); setOk(null);
    const { data: p, error } = await supabase.from('profiles').select('id,full_name,username').eq('username', u).maybeSingle();
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (!p) return setErr('No DEDRO user with that username');
    if (role === 'custom' && fromLevels(lv).length === 0) return setErr('Pick at least one area for a custom role');
    await run(() => supabase.rpc('invite_company_member', { p_company: co.id, p_user: p.id, p_role: role, p_areas: role === 'custom' ? fromLevels(lv) : [], p_title: title.trim() }),
      `Invitation sent to ${p.full_name || '@' + p.username}. They accept it from Add business.`, () => { setUname(''); setTitle(''); });
  }
  const answer = (m: Member, yes: boolean) => co && run(() => supabase.rpc('respond_company_access', { p_company: co.id, p_user: m.user_id, p_accept: yes }), yes ? `${nameOf(m)} joined the team.` : 'Request declined.');
  const open = (m: Member) => { setWho(m); setWRole(m.role); setWTitle(m.title); setWLv(toLevels(m.areas)); setSure(false); setErr(null); };
  const saveMember = () => co && who && run(() => supabase.rpc('set_company_member', { p_company: co.id, p_user: who.user_id, p_role: wRole, p_areas: wRole === 'custom' ? fromLevels(wLv) : [], p_title: wTitle.trim() }), 'Saved.', () => setWho(null));
  const removeMember = () => co && who && run(() => supabase.rpc('set_company_member', { p_company: co.id, p_user: who.user_id, p_remove: true }), `${nameOf(who)} was removed.`, () => setWho(null));
  const saveMine = () => {
    if (!co) return;
    const pct = (myPct ?? '').trim() === '' ? null : Number(myPct);
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 100)) return setErr('Ownership must be a number from 0 to 100');
    return run(() => supabase.rpc('set_my_company_profile', { p_company: co.id, p_title: myTitle ?? co.title, p_pct: pct }), 'Saved.');
  };
  const leaveNow = () => co && uid && run(() => supabase.rpc('set_company_member', { p_company: co.id, p_user: uid, p_remove: true }), 'You left the team.', () => { setLeave(false); router.replace('/venture'); });

  const names = new Map((team.data ?? []).map((m) => [m.user_id, nameOf(m)]));
  const pending = (team.data ?? []).filter((m) => m.status === 'requested');
  const invited = (team.data ?? []).filter((m) => m.status === 'invited');
  const active = (team.data ?? []).filter((m) => m.status === 'active');

  if (isGuest) return <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Team and access" /><Notice text="Create an account to manage a team." /></Screen>;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Team and access" icon="shield" subtitle="Who can open this company, and what each person can see or change." />
      <ErrorText text={err ?? mine.err ?? team.err} />
      {ok ? <Notice text={ok} /> : null}
      {!mine.list ? <Shimmer width="100%" height={160} radius={12} /> : !co ? (
        <Empty title="No company yet" body="Add a business first." icon="building" action={<Button title="Add business" onPress={() => router.push('/add-business')} />} />
      ) : (
        <>
          <CompanySwitcher />

          <Card style={{ gap: sp.sm }}>
            <SectionHeader title="Your access" caption={`${roleLabel(co.role)} in ${co.name}`} />
            {areas.map(([a, label], i) => {
              const lvl = canDo(co, a as Area, 'rw') ? 'Can change' : canDo(co, a as Area, 'r') ? 'Can view' : 'No access';
              return <ListRow key={a} first={i === 0} title={label} right={<Badge label={lvl} tone={lvl === 'Can change' ? 'gain' : lvl === 'Can view' ? 'blue' : 'neutral'} />} />;
            })}
            <Text style={{ color: c.faint, fontSize: 11.5 }}>Documents, hiring, partnerships and the public page stay with the owner.</Text>
            <Field label="Your job title" value={myTitle ?? co.title} onChangeText={setMyTitle} maxLength={60} />
            <Field label="Your ownership %" value={myPct ?? (co.ownership_pct != null ? String(co.ownership_pct) : '')} onChangeText={setMyPct} keyboardType="decimal-pad" hint="Others see this only after DEDRO verifies the company." />
            <Button title="Save my details" kind="secondary" busy={busy} disabled={myTitle === null && myPct === null} onPress={saveMine} />
            {!co.is_owner ? (leave ? (
              <View style={{ gap: sp.sm, padding: sp.md, borderRadius: r.md, backgroundColor: c.surface2 }}>
                <Text style={{ color: c.muted, fontSize: 12.5 }}>Leave {co.name}? You lose access to its records. The owner can invite you again.</Text>
                <View style={{ flexDirection: 'row', gap: sp.sm }}>
                  <Button title="Leave" kind="danger" size="sm" busy={busy} onPress={leaveNow} />
                  <Button title="Cancel" kind="secondary" size="sm" onPress={() => setLeave(false)} />
                </View>
              </View>
            ) : <Text onPress={() => setLeave(true)} accessibilityRole="button" style={{ color: c.faint, fontSize: 12.5, fontWeight: '700' }}>Leave this company</Text>) : null}
          </Card>

          {see ? (
            <>
              {pending.length ? (
                <Card style={{ gap: sp.sm }}>
                  <SectionHeader title="Requests to join" />
                  {pending.map((m) => (
                    <View key={m.user_id} style={{ gap: sp.sm }}>
                      <Text style={{ color: c.ink, fontWeight: '800' }}>{nameOf(m)}</Text>
                      <Text style={{ color: c.faint, fontSize: 12.5 }}>Asked to join as {roleLabel(m.role)}{m.title ? ` (${m.title})` : ''}.</Text>
                      {manage ? (
                        <View style={{ flexDirection: 'row', gap: sp.sm }}>
                          <Button title="Approve" size="sm" busy={busy} onPress={() => answer(m, true)} />
                          <Button title="Decline" kind="secondary" size="sm" busy={busy} onPress={() => answer(m, false)} />
                        </View>
                      ) : null}
                    </View>
                  ))}
                </Card>
              ) : null}

              <Card style={{ gap: sp.xs }}>
                <SectionHeader title={`Team (${active.length})`} />
                {team.data === null ? <Shimmer width="100%" height={80} radius={10} /> : active.map((m, i) => (
                  <ListRow key={m.user_id} first={i === 0} icon="user" title={nameOf(m)} subtitle={`${roleLabel(m.role)}${m.title ? ` · ${m.title}` : ''}${m.ownership_pct != null ? ` · ${m.ownership_pct}%` : ''}`}
                    onPress={manage && m.role !== 'owner' && (isOwner || (m.role !== 'director' && m.role !== 'admin')) ? () => open(m) : undefined} />
                ))}
                {invited.length ? <Text style={{ color: c.faint, fontSize: 12, paddingTop: sp.sm }}>Invited, not yet accepted: {invited.map(nameOf).join(', ')}</Text> : null}
              </Card>

              {manage ? (
                <Card style={{ gap: sp.md }}>
                  <SectionHeader title="Invite someone" caption="They must already have a DEDRO account" />
                  <Field label="Their username" value={uname} onChangeText={setUname} autoCapitalize="none" autoCorrect={false} maxLength={30} placeholder="e.g. priya.s" />
                  <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Role</Text>
                  <Pills value={role} onChange={setRole} options={roles.map((x) => [x[0], x[1]] as [string, string])} />
                  <Text style={{ color: c.faint, fontSize: 12 }}>{ROLES.find((x) => x[0] === role)?.[2]}</Text>
                  {role === 'custom' ? <AreaPicker value={lv} onChange={setLv} /> : null}
                  <Field label="Job title (optional)" value={title} onChangeText={setTitle} maxLength={60} />
                  <Button title="Send invitation" busy={busy} disabled={uname.trim().length < 3} onPress={invite} />
                </Card>
              ) : <Notice text="Only the owner and administrators can invite or change people." />}

              <Card style={{ gap: sp.xs }}>
                <SectionHeader title="Activity log" caption="Who changed what. Nobody can edit or delete these lines." />
                {log.data === null ? <Shimmer width="100%" height={80} radius={10} /> : log.data.length === 0 ? <Text style={{ color: c.muted, paddingVertical: sp.sm }}>No activity yet.</Text> : log.data.map((l, i) => (
                  <ListRow key={l.id} first={i === 0} icon="list" title={auditLabel(l.action, l.subject)} subtitle={`${l.actor ? names.get(l.actor) ?? 'A team member' : 'System'} · ${new Date(l.created_at).toLocaleString()}`} />
                ))}
                <ErrorText text={log.err} />
              </Card>
            </>
          ) : <Notice text="Your role does not include the team list. You can still see your own access above." />}

          <Sheet open={!!who} onClose={() => setWho(null)} title={who ? nameOf(who) : ''} subtitle="Change role or remove from the team">
            <Pills value={wRole} onChange={setWRole} options={roles.map((x) => [x[0], x[1]] as [string, string])} />
            <Text style={{ color: c.faint, fontSize: 12 }}>{ROLES.find((x) => x[0] === wRole)?.[2]}</Text>
            {wRole === 'custom' ? <AreaPicker value={wLv} onChange={setWLv} /> : null}
            <Field label="Job title" value={wTitle} onChangeText={setWTitle} maxLength={60} />
            <ErrorText text={err} />
            <Button title="Save" busy={busy} onPress={saveMember} />
            {sure ? (
              <View style={{ gap: sp.sm }}>
                <Text style={{ color: c.muted, fontSize: 12.5 }}>Remove {who ? nameOf(who) : ''}? They lose access at once. The activity log keeps the record.</Text>
                <Button title="Remove from team" kind="danger" busy={busy} onPress={removeMember} />
              </View>
            ) : <Button title="Remove from team" kind="secondary" onPress={() => setSure(true)} />}
          </Sheet>
        </>
      )}
    </Screen>
  );
}
