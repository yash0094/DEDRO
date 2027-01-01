import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { CompanySwitcher } from '../../src/components/CompanySwitcher';
import { EcosystemStart } from '../../src/components/EcosystemStart';
import { Header } from '../../src/components/Header';
import { HubGrid } from '../../src/components/Hub';
import { opsGroups } from '../../src/components/OpsTools';
import { Glyph } from '../../src/components/icons';
import { Avatar, Pills, Sheet } from '../../src/components/kit';
import { Badge, Button, Card, Empty, ErrorText, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { useMode } from '../../src/lib/mode';
import { errorText, supabase } from '../../src/lib/supabase';
import { useMyCompanies } from '../../src/lib/useCompany';
import { useLoad } from '../../src/lib/useLoad';
import { alertsFor, buildTree, loadSummary, RELATIONS, relationLabel, roleLabel, selectCompany, touchCompany, useCompanies, type MyCo } from '../../src/lib/venture';
import { c, r, sp } from '../../src/theme';

/** VENTURE (founder): every company you run or work in, the group structure between them, and the way into each workspace. */
export default function Venture() {
  const { uid } = useAuth();
  const founder = useMode() === 'founder';
  const here = useMyCompanies().current;
  const q = useCompanies();
  const sums = useLoad(async () => (uid ? await loadSummary().catch(() => []) : []), [uid]);
  const inv = useLoad(async () => {
    const { data, error } = await supabase.rpc('my_invitations');
    return error || !Array.isArray(data) ? [] : (data as { company_id: string; name: string; role: string; status: string; invited_by_name: string | null }[]);
  }, [uid]);
  const [show, setShow] = useState(false);
  const [sure, setSure] = useState<string | null>(null);
  const [group, setGroup] = useState<MyCo | null>(null);
  const [parent, setParent] = useState<string | null>(null);
  const [rel, setRel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const by = new Map((sums.data ?? []).map((x) => [x.company_id, x]));
  const live = useMemo(() => buildTree((q.data ?? []).filter((x) => !x.archived_at)), [q.data]);
  const archived = (q.data ?? []).filter((x) => x.archived_at);
  const nameOf = (id: string | null) => (q.data ?? []).find((x) => x.id === id)?.name;
  const mine = (q.data ?? []).filter((x) => x.is_owner);

  const openSpace = (co: MyCo, href = '/execute') => { selectCompany(co.id); if (uid) touchCompany(uid, co.id).catch(() => {}); router.push(href as never); };
  const archive = async (co: MyCo, on: boolean) => {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('companies').update({ archived_at: on ? new Date().toISOString() : null }).eq('id', co.id);
    setBusy(false); setSure(null);
    if (error) return setErr(errorText(error));
    q.reload();
  };
  const saveGroup = async (clear: boolean) => {
    if (!group) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.from('companies').update(clear ? { parent_company_id: null, relation: null } : { parent_company_id: parent, relation: rel }).eq('id', group.id);
    setBusy(false);
    if (error) return setErr(errorText(error));
    setGroup(null); q.reload();
  };
  const respond = async (id: string, yes: boolean) => {
    setErr(null);
    const { data, error } = await supabase.rpc('accept_company_invite', { p_company: id, p_accept: yes });
    if (error || data !== 'ok') return setErr(errorText(error ?? new Error(String(data))));
    inv.reload(); q.reload();
  };

  const card = (co: MyCo & { depth: number }) => {
    const s = by.get(co.id);
    const alerts = alertsFor(co, s);
    return (
      <View key={co.id} style={{ marginLeft: Math.min(co.depth, 3) * 14 }}>
        <Card style={{ gap: sp.sm }}>
          <View style={{ flexDirection: 'row', gap: sp.md, alignItems: 'center' }}>
            <Avatar name={co.name} path={co.logo_path} size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }} numberOfLines={1}>{co.name}</Text>
              <Text style={{ color: c.faint, fontSize: 12 }} numberOfLines={1}>{[co.industry, co.city].filter(Boolean).join(' · ') || 'No details yet'}</Text>
              {co.parent_company_id ? <Text style={{ color: c.muted, fontSize: 12 }} numberOfLines={1}>{relationLabel(co.relation)} of {nameOf(co.parent_company_id) ?? 'a company you cannot open'}</Text> : null}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            <Badge label={`${roleLabel(co.role)}${co.title ? ` · ${co.title}` : ''}`} tone="blue" />
            <Badge label={co.status === 'approved' ? 'Approved' : co.status === 'pending' ? 'Pending approval' : 'Not approved'} tone={co.status === 'approved' ? 'gain' : 'caution'} />
            <Badge label={co.verified ? 'Verified' : 'Not verified'} tone={co.verified ? 'gain' : 'neutral'} />
            {co.ownership_pct != null ? <Badge label={`${co.ownership_pct}% ownership`} /> : null}
          </View>
          {alerts.map((a) => <Text key={a} style={{ color: c.caution, fontSize: 12.5 }}>● {a}</Text>)}
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            <Button title="Open workspace" size="sm" onPress={() => openSpace(co)} style={{ flexGrow: 1 }} />
            <Button title="Team" kind="secondary" size="sm" onPress={() => openSpace(co, '/team')} />
            {co.is_owner ? <Button title="Edit" kind="secondary" size="sm" onPress={() => router.push(`/company/new?id=${co.id}`)} /> : null}
            {co.is_owner ? <Button title="Group" kind="secondary" size="sm" onPress={() => { setGroup(co); setParent(co.parent_company_id); setRel(co.relation); setErr(null); }} /> : null}
          </View>
          {co.is_owner ? (sure === co.id ? (
            <View style={{ gap: sp.sm, padding: sp.md, borderRadius: r.md, backgroundColor: c.surface2 }}>
              <Text style={{ color: c.muted, fontSize: 12.5 }}>Archive {co.name}? It leaves the switcher and the totals. Nothing is deleted and you can restore it.</Text>
              <View style={{ flexDirection: 'row', gap: sp.sm }}>
                <Button title="Archive" kind="danger" size="sm" busy={busy} onPress={() => archive(co, true)} />
                <Button title="Cancel" kind="secondary" size="sm" onPress={() => setSure(null)} />
              </View>
            </View>
          ) : <Text onPress={() => setSure(co.id)} accessibilityRole="button" style={{ color: c.faint, fontSize: 12.5, fontWeight: '700' }}>Archive this company</Text>) : null}
        </Card>
      </View>
    );
  };

  return (
    <Screen header={<Header />}>
      <EcosystemStart role="founder" />
      <PageTitle title="VENTURE" icon="building" subtitle="Your companies, how they connect, and the way into each workspace.">
        <Button title="Add business" onPress={() => router.push('/add-business')} />
      </PageTitle>
      <ErrorText text={err ?? q.err} />
      {(inv.data ?? []).filter((x) => x.status === 'invited').map((x) => (
        <Card key={x.company_id} style={{ gap: sp.sm }}>
          <Text style={{ color: c.ink, fontWeight: '800' }}>Invitation: {x.name}</Text>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.invited_by_name ? `${x.invited_by_name} invited you` : 'You were invited'} as {roleLabel(x.role)}.</Text>
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Accept" size="sm" onPress={() => respond(x.company_id, true)} />
            <Button title="Decline" kind="secondary" size="sm" onPress={() => respond(x.company_id, false)} />
          </View>
        </Card>
      ))}
      {!q.data ? <Shimmer width="100%" height={180} radius={12} /> : live.length === 0 ? (
        <Empty title="No companies yet" body="Create your first company, or ask to join one you work in." icon="building" action={<Button title="Add business" onPress={() => router.push('/add-business')} />} />
      ) : live.map(card)}
      {archived.length ? (
        <View style={{ gap: sp.sm }}>
          <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" aria-expanded={show} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 }}>
            <Glyph name="chevron" size={14} color={c.faint} />
            <Text style={{ color: c.faint, fontWeight: '800', fontSize: 12, letterSpacing: 1.4 }}>ARCHIVED ({archived.length})</Text>
          </Pressable>
          {show ? archived.map((co) => (
            <Card key={co.id} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
              <Avatar name={co.name} path={co.logo_path} size={36} />
              <Text style={{ color: c.muted, fontWeight: '700', flex: 1 }} numberOfLines={1}>{co.name}</Text>
              {co.is_owner ? <Button title="Restore" kind="secondary" size="sm" busy={busy} onPress={() => archive(co, false)} /> : null}
            </Card>
          )) : null}
        </View>
      ) : null}
      {founder && here ? (
        <>
          <CompanySwitcher />
          <HubGrid groups={opsGroups(here, ['Strategy and records'])} />
        </>
      ) : null}
      <Notice text="Ownership shows only on verified companies. DEDRO never asks for ID numbers here." />

      <Sheet open={!!group} onClose={() => setGroup(null)} title="Group structure" subtitle={group ? `Where ${group.name} sits in your group` : undefined}>
        <Text style={{ color: c.muted, fontSize: 12.5 }}>Choose a parent company you own. A company cannot sit under itself or under one of its own subsidiaries.</Text>
        <Pills value={parent} onChange={setParent} options={mine.filter((x) => x.id !== group?.id).map((x) => [x.id, x.name] as [string, string])} />
        <Pills value={rel} onChange={setRel} options={RELATIONS} />
        <ErrorText text={err} />
        <Button title="Save" busy={busy} disabled={!parent || !rel} onPress={() => saveGroup(false)} />
        {group?.parent_company_id ? <Button title="Take out of the group" kind="secondary" busy={busy} onPress={() => saveGroup(true)} /> : null}
      </Sheet>
    </Screen>
  );
}
