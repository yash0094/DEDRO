import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills } from '../src/components/kit';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { useLoad } from '../src/lib/useLoad';
import { REQUESTABLE, roleLabel, selectCompany, useCompanies } from '../src/lib/venture';
import { c, sp } from '../src/theme';

type Way = 'create' | 'join' | 'connect';
type Hit = { id: string; name: string; city: string; verified: boolean; mine?: boolean; industry?: string };
type Inv = { company_id: string; name: string; role: string; title: string; status: string; invited_by_name: string | null };
const clean = (s: string) => s.replace(/[%_\\]/g, ' ').trim();

/** Add a business: create a new one, ask to join one that exists, or (later) connect another system. */
export default function AddBusiness() {
  const { uid, isGuest } = useAuth();
  const mine = useCompanies();
  const [way, setWay] = useState<Way>('create');
  const [name, setName] = useState('');
  const [similar, setSimilar] = useState<Hit[] | null>(null);
  const [term, setTerm] = useState('');
  const [found, setFound] = useState<Hit[] | null>(null);
  const [pick, setPick] = useState<Hit | null>(null);
  const [role, setRole] = useState<string>('employee');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const inv = useLoad(async () => {
    if (!uid) return [] as Inv[];
    const { data, error } = await supabase.rpc('my_invitations');
    return error || !Array.isArray(data) ? ([] as Inv[]) : (data as Inv[]);
  }, [uid]);

  async function check() {
    setErr(null); setOk(null); setSimilar(null);
    const n = name.trim();
    if (n.length < 2) return setErr('Enter the company name');
    setBusy(true);
    const { data, error } = await supabase.rpc('find_similar_companies', { p_name: n });
    setBusy(false);
    // if the check is not available yet, carry on: the database still blocks a second company with the same name from you
    const hits = error ? [] : ((data ?? []) as Hit[]);
    if (hits.length === 0) return router.push(`/company/new?name=${encodeURIComponent(n)}`);
    setSimilar(hits);
  }
  async function search() {
    setErr(null); setOk(null); setPick(null);
    const t = clean(term);
    if (t.length < 2) return setErr('Type at least 2 letters');
    setBusy(true);
    const { data, error } = await supabase.from('companies').select('id,name,city,verified,industry').eq('status', 'approved').is('archived_at', null).ilike('name', `%${t}%`).order('verified', { ascending: false }).limit(10);
    setBusy(false);
    if (error) {
      // before the group update is installed there is no archived_at column: search without it
      const again = await supabase.from('companies').select('id,name,city,verified,industry').eq('status', 'approved').ilike('name', `%${t}%`).limit(10);
      if (again.error) return setErr(errorText(again.error));
      return setFound(again.data as Hit[]);
    }
    setFound(data as Hit[]);
  }
  async function ask(h: Hit) {
    setBusy(true); setErr(null); setOk(null);
    const { data, error } = await supabase.rpc('request_company_access', { p_company: h.id, p_role: role, p_title: title.trim() });
    setBusy(false);
    if (error) return setErr(errorText(error));
    if (data !== 'ok') return setErr(String(data));
    setOk(`Request sent to ${h.name}. The owner or an admin decides. You will get a notification.`);
    setPick(null); setTitle(''); inv.reload();
  }
  async function answer(i: Inv, yes: boolean) {
    setErr(null); setOk(null);
    const { data, error } = await supabase.rpc('accept_company_invite', { p_company: i.company_id, p_accept: yes });
    if (error) return setErr(errorText(error));
    if (data !== 'ok') return setErr(String(data));
    inv.reload(); mine.reload();
    if (yes) { selectCompany(i.company_id); setOk(`You joined ${i.name}.`); }
  }
  const have = new Set((mine.data ?? []).map((x) => x.id));

  if (isGuest) return <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Add business" /><Notice text="Create an account to add or join a business." /></Screen>;
  const waiting = (inv.data ?? []).filter((x) => x.status === 'invited');
  const asked = (inv.data ?? []).filter((x) => x.status === 'requested');

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Add business" icon="building" subtitle="Run several companies from one account. Each keeps its own money, people and records." />
      <ErrorText text={err} />
      {ok ? <Notice text={ok} /> : null}

      {waiting.length ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Invitations for you" />
          {waiting.map((i) => (
            <View key={i.company_id} style={{ gap: sp.sm, paddingVertical: sp.xs }}>
              <Text style={{ color: c.ink, fontWeight: '800' }}>{i.name}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{i.invited_by_name ? `${i.invited_by_name} invited you` : 'You were invited'} as {roleLabel(i.role)}{i.title ? ` (${i.title})` : ''}.</Text>
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                <Button title="Accept" size="sm" onPress={() => answer(i, true)} />
                <Button title="Decline" kind="secondary" size="sm" onPress={() => answer(i, false)} />
              </View>
            </View>
          ))}
        </Card>
      ) : null}
      {asked.length ? (
        <Card style={{ gap: sp.xs }}>
          <SectionHeader title="Waiting for a decision" />
          {asked.map((i, k) => <ListRow key={i.company_id} first={k === 0} icon="info" title={i.name} subtitle={`You asked to join as ${roleLabel(i.role)}`} right={<Badge label="Waiting" tone="caution" />} />)}
        </Card>
      ) : null}

      <Segmented value={way} onChange={(w) => { setWay(w); setErr(null); setOk(null); }} options={[['create', 'Create new'], ['join', 'Join existing'], ['connect', 'Connect']]} />

      {way === 'create' ? (
        <Card style={{ gap: sp.md }}>
          <Text style={{ color: c.muted, fontSize: 13 }}>Start with the name. DEDRO first checks whether a company like it already exists, so you can join the team instead of making a copy.</Text>
          <Field label="Company name" value={name} onChangeText={(v) => { setName(v); setSimilar(null); }} maxLength={80} />
          {similar ? (
            <View style={{ gap: sp.sm }}>
              <Text style={{ color: c.caution, fontWeight: '800', fontSize: 13 }}>A company like this already exists</Text>
              {similar.map((h) => (
                <ListRow key={h.id} icon="building" title={h.name} subtitle={h.city || 'No city'}
                  right={h.mine || have.has(h.id) ? <Badge label="Yours" tone="gain" /> : <Button title="Ask to join" kind="secondary" size="sm" onPress={() => { setWay('join'); setTerm(h.name); setFound([h]); setPick(h); setSimilar(null); }} />} />
              ))}
              <Button title="This is a different company: create it" kind="secondary" onPress={() => router.push(`/company/new?name=${encodeURIComponent(name.trim())}`)} />
            </View>
          ) : <Button title="Continue" busy={busy} disabled={name.trim().length < 2} onPress={check} />}
        </Card>
      ) : null}

      {way === 'join' ? (
        <Card style={{ gap: sp.md }}>
          <Text style={{ color: c.muted, fontSize: 13 }}>Find the company you work with. The owner or an admin approves your request and picks what you can see.</Text>
          <Field label="Company name" value={term} onChangeText={setTerm} maxLength={80} returnKeyType="search" onSubmitEditing={search} />
          <Button title="Search" busy={busy && !pick} disabled={clean(term).length < 2} onPress={search} />
          {found && found.length === 0 ? <Text style={{ color: c.muted }}>No approved company with that name. Check the spelling, or create it.</Text> : null}
          {(found ?? []).map((h) => (
            <View key={h.id} style={{ gap: sp.sm }}>
              <ListRow icon="building" title={h.name} subtitle={[h.industry, h.city].filter(Boolean).join(' · ') || undefined}
                right={have.has(h.id) ? <Badge label="Yours" tone="gain" /> : h.verified ? <Badge label="Verified" tone="gain" /> : undefined}
                onPress={have.has(h.id) ? undefined : () => setPick(pick?.id === h.id ? null : h)} />
              {pick?.id === h.id ? (
                <View style={{ gap: sp.sm, padding: sp.md, borderRadius: 12, backgroundColor: c.surface2 }}>
                  <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '600' }}>Your role</Text>
                  <Pills value={role} onChange={setRole} options={REQUESTABLE.map((k) => [k, roleLabel(k)] as [string, string])} />
                  <Field label="Your job title (optional)" value={title} onChangeText={setTitle} maxLength={60} />
                  <Button title="Send request" busy={busy} onPress={() => ask(h)} />
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {way === 'connect' ? (
        <Card style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }}>Connecting other systems is not available yet</Text>
          <Text style={{ color: c.muted, fontSize: 13 }}>No accounting, payroll or bank system is connected to DEDRO today, and nothing here pretends otherwise. You can create the company now and enter its records by hand. Connections will be added later, one at a time, each with its own permission screen.</Text>
          <Button title="Create the company instead" kind="secondary" onPress={() => setWay('create')} />
        </Card>
      ) : null}
    </Screen>
  );
}
