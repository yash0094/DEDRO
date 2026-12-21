import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { openDoc, pickAndUpload, type Picked } from '../src/lib/docs';
import { errorText, supabase } from '../src/lib/supabase';
import { useMyCompanies } from '../src/lib/useCompany';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

type Kind = 'financial' | 'legal' | 'pitch' | 'other';
type D = { id: string; title: string; kind: Kind; path: string; size_bytes: number; shared: boolean };
const KINDS: [Kind, string][] = [['financial', 'Financial'], ['legal', 'Legal'], ['pitch', 'Pitch'], ['other', 'Other']];
const mb = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');

/** Founder document centre: private files, shared per file with investors who registered interest. */
export default function Documents() {
  const { uid } = useAuth();
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'owner');
  const co = mine.current;
  const [sheet, setSheet] = useState(false);
  const [sel, setSel] = useState<D | null>(null);
  const [file, setFile] = useState<Picked | null>(null);
  const [f, setF] = useState({ title: '', kind: 'other' as Kind, shared: false });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const d = useLoad(async () => co ? rows(await supabase.from('documents').select('id,title,kind,path,size_bytes,shared').eq('company_id', co.id).order('created_at', { ascending: false }).limit(200)) as D[] : null, [co?.id]);

  const add = () => { setErr(null); setSel(null); setFile(null); setF({ title: '', kind: 'other', shared: false }); setSheet(true); };
  const edit = (x: D) => { setErr(null); setSel(x); setFile(null); setF({ title: x.title, kind: x.kind, shared: x.shared }); setSheet(true); };
  const choose = async () => {
    if (!uid) return; setBusy(true); setErr(null);
    try { const p = await pickAndUpload(uid); if (p) { setFile(p); setF((o) => ({ ...o, title: o.title || p.name.replace(/\.[^.]+$/, '').slice(0, 120) })); } } catch (e) { setErr(errorText(e)); }
    setBusy(false);
  };
  const save = async () => {
    if (!co) return;
    if (!f.title.trim()) return setErr('Enter a title.');
    if (sel) {
      const { error } = await supabase.from('documents').update({ title: f.title.trim(), kind: f.kind, shared: f.shared }).eq('id', sel.id);
      if (error) return setErr(errorText(error));
    } else {
      if (!file) return setErr('Choose a file first.');
      const { error } = await supabase.from('documents').insert({ company_id: co.id, title: f.title.trim(), kind: f.kind, path: file.path, size_bytes: file.size, shared: f.shared });
      if (error) { await supabase.storage.from('private-docs').remove([file.path]); return setErr(errorText(error)); }
    }
    setSheet(false); d.reload();
  };
  const remove = async () => {
    if (!sel) return;
    const { error } = await supabase.from('documents').delete().eq('id', sel.id);
    if (error) return setErr(errorText(error));
    await supabase.storage.from('private-docs').remove([sel.path]);
    setSheet(false); d.reload();
  };
  const view = async () => { if (!sel) return; try { await Linking.openURL(await openDoc(sel.path)); } catch (e) { setErr(errorText(e)); } };

  if (mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Documents" />
      <Empty title={mine.hidden ? 'Owner only' : 'No company yet'} body={mine.hidden ? 'Documents are private to the company owner. Your role does not include them.' : "Register a company to keep its documents here."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const items = d.data ?? [];
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Documents" subtitle={co?.name} />
      <Notice text="Files are private to you. Tick Share on a file to let investors who showed interest in your fundraising open it. Links expire in a minute. Max 10 MB." />
      {mine.list && mine.list.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => mine.setPick(x.id)} />)}</View> : null}
      <ErrorText text={!sheet ? (err ?? d.err ?? mine.err) : null} />
      <Button title="Add a document" onPress={add} />
      {!d.data && !d.err ? <Shimmer width="100%" height={100} radius={12} /> : items.length === 0 ? <Empty title="No documents" body="Add your pitch deck, financials and agreements in one safe place." /> : (
        <Card>{items.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${KINDS.find(([k]) => k === x.kind)![1]} · ${mb(x.size_bytes)}`}
          right={<Badge label={x.shared ? 'Shared' : 'Private'} tone={x.shared ? 'caution' : 'neutral'} />} onPress={() => edit(x)} />)}</Card>)}
      <Sheet open={sheet} onClose={() => setSheet(false)} title={sel ? 'Document' : 'New document'}>
        {!sel ? <Button title={busy ? 'Uploading…' : file ? `Chosen: ${file.name}` : 'Choose a file'} kind="secondary" onPress={choose} disabled={busy} /> : null}
        <Field label="Title" value={f.title} onChangeText={(x) => setF({ ...f, title: x })} maxLength={120} />
        <Pills value={f.kind} onChange={(k) => setF({ ...f, kind: k })} options={KINDS} />
        <Chip label={f.shared ? 'Shared with interested investors' : 'Private (only you)'} active={f.shared} onPress={() => setF({ ...f, shared: !f.shared })} />
        <ErrorText text={err} /><Button title="Save" onPress={save} />
        {sel ? <Button title="Open file" kind="secondary" onPress={view} /> : null}
        {sel ? <Button title="Delete" kind="danger" onPress={remove} /> : null}
      </Sheet>
    </Screen>
  );
}
