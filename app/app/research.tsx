import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet, day } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { download } from '../src/lib/download';
import { NEEDS_UPDATE } from '../src/lib/missing';
import { fileName, filterNotes, folderNames, kindLabel, KINDS, noteText, TEMPLATES, type NoteKind } from '../src/lib/notes';
import { useWorkspaceReady } from '../src/lib/ready';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type Note = { id: string; title: string; body: string; kind: NoteKind; folder: string; company_id: string | null; symbol: string | null; pinned: boolean; updated_at: string; company: { name: string } | null };
const EMPTY = { title: '', body: '', kind: 'note' as NoteKind, folder: '', symbol: '', pinned: false, company_id: null as string | null, company_name: '' };

/** Research Centre: private notes, investment theses, reports and a journal. Link a note to a company or a symbol. Only you can see them. */
export default function Research() {
  const { uid } = useAuth();
  const ready = useWorkspaceReady();
  const params = useLocalSearchParams<{ company?: string; name?: string; symbol?: string; new?: string }>();
  const [kind, setKind] = useState<NoteKind | 'all'>('all');
  const [folder, setFolder] = useState('');
  const [text, setText] = useState('');
  const [sel, setSel] = useState<Note | null>(null);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [err, setErr] = useState<string | null>(null);

  const d = useLoad(async () => {
    if (ready !== true) return [] as Note[];
    return rows(await supabase.from('research_notes').select('id,title,body,kind,folder,company_id,symbol,pinned,updated_at,company:companies(name)').eq('user_id', uid)
      .order('pinned', { ascending: false }).order('updated_at', { ascending: false }).limit(500)) as unknown as Note[];
  }, [uid, ready]);

  const start = (k: NoteKind, link?: { company_id?: string; company_name?: string; symbol?: string }) => {
    setErr(null); setSel(null);
    setF({ ...EMPTY, kind: k, body: TEMPLATES[k], company_id: link?.company_id ?? null, company_name: link?.company_name ?? '', symbol: link?.symbol ?? '' });
    setOpen(true);
  };
  useEffect(() => {
    if (params.new && ready) start('note', { company_id: params.company, company_name: params.name, symbol: params.symbol });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.new, ready]);
  const edit = (n: Note) => { setErr(null); setSel(n); setF({ title: n.title, body: n.body, kind: n.kind, folder: n.folder, symbol: n.symbol ?? '', pinned: n.pinned, company_id: n.company_id, company_name: n.company?.name ?? '' }); setOpen(true); };

  async function save() {
    const title = f.title.trim(), symbol = f.symbol.trim().toUpperCase();
    if (title.length < 2) return setErr('Give the note a title of at least 2 letters.');
    if (symbol && !/^[A-Z0-9]{2,12}$/.test(symbol)) return setErr('A symbol uses 2 to 12 capital letters or digits, such as ORBT.');
    const row = { title, body: f.body, kind: f.kind, folder: f.folder.trim(), symbol: symbol || null, pinned: f.pinned, company_id: f.company_id };
    const res = sel ? await supabase.from('research_notes').update(row).eq('id', sel.id) : await supabase.from('research_notes').insert(row);
    if (res.error) return setErr(errorText(res.error));
    setOpen(false); d.reload();
  }
  async function remove() {
    if (!sel) return;
    const { error } = await supabase.from('research_notes').delete().eq('id', sel.id);
    if (error) return setErr(errorText(error));
    setOpen(false); d.reload();
  }

  const all = d.data ?? [];
  const shown = useMemo(() => filterNotes(all, { kind, folder, text }), [all, kind, folder, text]);
  const folders = folderNames(all);

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Research Centre" icon="doc" subtitle="Your private notes, theses, reports and journal.">
        {ready ? <Button title="New note" size="sm" onPress={() => start('note')} /> : null}
        <Button title="Draft with AI" size="sm" kind="secondary" onPress={() => router.push('/ai?ws=research')} />
      </PageTitle>
      <Notice text="Only you can see these notes. AI drafts are labelled and only suggest wording. Check every fact before relying on it." />
      {ready === false ? <Notice tone="caution" text={NEEDS_UPDATE} /> : null}
      <ErrorText text={err && !open ? err : d.err} />

      {ready ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            <Chip label="All" active={kind === 'all'} onPress={() => setKind('all')} />
            {KINDS.map(([k, l]) => <Chip key={k} label={`${l}s`} active={kind === k} onPress={() => setKind(k)} />)}
          </View>
          {folders.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
              <Chip label="Every folder" active={!folder} onPress={() => setFolder('')} />
              {folders.map((x) => <Chip key={x} label={x} active={folder === x} onPress={() => setFolder(folder === x ? '' : x)} />)}
            </View>
          ) : null}
          <Field label="Search notes" value={text} onChangeText={setText} placeholder="Title, text or symbol" maxLength={60} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {(['thesis', 'report', 'journal'] as const).map((k) => <Button key={k} title={`New ${kindLabel(k).toLowerCase()}`} size="sm" kind="secondary" onPress={() => start(k)} />)}
          </View>
          {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : all.length === 0 ? (
            <Empty title="No notes yet" body="Write down why you like a company, what could go wrong, and what you decided. Your thinking is easier to trust when it is written." />
          ) : shown.length === 0 ? <Empty title="Nothing matches" body="Try another word, kind or folder." /> : (
            <Card style={{ gap: 0, paddingVertical: sp.sm }}>
              {shown.map((n, i) => (
                <ListRow key={n.id} first={i === 0} lead={n.title} title={`${n.pinned ? '★ ' : ''}${n.title}`}
                  subtitle={[kindLabel(n.kind), n.folder, n.symbol, n.company?.name, day(n.updated_at)].filter(Boolean).join(' · ')} onPress={() => edit(n)} />
              ))}
            </Card>
          )}
        </>
      ) : ready === null ? <Shimmer width="100%" height={120} radius={12} /> : null}

      <Sheet open={open} onClose={() => setOpen(false)} title={sel ? 'Edit note' : 'New note'}>
        <Field label="Title" value={f.title} onChangeText={(x) => setF({ ...f, title: x })} maxLength={120} />
        <Text style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>Kind</Text>
        <Pills value={f.kind} onChange={(k) => setF({ ...f, kind: k, body: sel || f.body.trim() ? f.body : TEMPLATES[k] })} options={KINDS} />
        <Field label="Folder (optional)" value={f.folder} onChangeText={(x) => setF({ ...f, folder: x })} maxLength={40} placeholder="e.g. Energy" />
        <Field label="Symbol (optional)" value={f.symbol} onChangeText={(x) => setF({ ...f, symbol: x.toUpperCase() })} maxLength={12} autoCapitalize="characters" placeholder="e.g. ORBT" />
        {f.company_id ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
            <Badge label={`Linked to ${f.company_name || 'a company'}`} tone="blue" />
            <Button title="Unlink" size="sm" kind="secondary" onPress={() => setF({ ...f, company_id: null, company_name: '' })} />
          </View>
        ) : <Text style={{ color: c.faint, fontSize: 12 }}>To link a note to a company, open the company in Company intelligence and tap New note.</Text>}
        <Field label="Note" value={f.body} onChangeText={(x) => setF({ ...f, body: x })} multiline maxLength={20000} />
        <Button title={f.pinned ? '★ Pinned to the top' : 'Pin to the top'} kind="secondary" onPress={() => setF({ ...f, pinned: !f.pinned })} />
        <ErrorText text={err} />
        <Button title="Save" onPress={save} />
        {sel ? (
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            <Button title="Download" kind="secondary" style={{ flex: 1 }} onPress={() => download(fileName(sel.title), noteText({ ...sel, ...f, symbol: f.symbol || null }))} />
            <Button title="Delete" kind="danger" style={{ flex: 1 }} onPress={remove} />
          </View>
        ) : null}
      </Sheet>
    </Screen>
  );
}
