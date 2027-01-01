import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Pills } from '../../src/components/kit';
import { Button, Chip, ErrorText, Field, Notice, PageTitle, Screen } from '../../src/components/ui';
import { CATEGORIES, checkIdea, NEEDS } from '../../src/lib/ideas';
import { errorText, supabase } from '../../src/lib/supabase';
import { c, sp } from '../../src/theme';

/** Pitch (or edit) an idea. Only name, problem and solution are required; the rest is taps. */
export default function NewIdea() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [f, setF] = useState({ title: '', problem: '', solution: '', details: '', category: 'Other', needs: [] as string[] });
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    supabase.from('ideas').select('title,problem,solution,details,category,needs').eq('id', id).maybeSingle().then(({ data }) => { if (data) { setF(data as typeof f); setMore(!!data.details); } });
  }, [id]);
  const save = async () => {
    const bad = checkIdea(f); if (bad) return setErr(bad);
    setBusy(true); setErr(null);
    const row = { title: f.title.trim(), problem: f.problem.trim(), solution: f.solution.trim(), details: f.details.trim(), category: f.category, needs: f.needs };
    const res = id ? await supabase.from('ideas').update(row).eq('id', id).select('id').single() : await supabase.from('ideas').insert(row).select('id').single();
    setBusy(false);
    if (res.error) return setErr(errorText(res.error));
    router.replace(res.data?.id ? `/idea/${res.data.id}` : '/ideas');
  };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={id ? 'Edit your idea' : 'Pitch your idea'} icon="bulb" subtitle="Plain words are best. You can edit it later." />
      <Field label="Idea name" value={f.title} onChangeText={(x) => setF({ ...f, title: x })} maxLength={120} placeholder="Quiet-cafe finder for remote workers" />
      <Field label="What problem does it solve?" value={f.problem} onChangeText={(x) => setF({ ...f, problem: x })} multiline maxLength={1500} placeholder="Who has the problem, and why it hurts" />
      <Field label="Your solution" value={f.solution} onChangeText={(x) => setF({ ...f, solution: x })} multiline maxLength={1500} placeholder="What you would build or do" />
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' }}>Category</Text>
      <Pills value={f.category} onChange={(x) => setF({ ...f, category: x })} options={CATEGORIES.map((x) => [x, x] as [string, string])} />
      <Text style={{ color: c.muted, fontSize: 14, lineHeight: 20, fontWeight: '600' }}>What help do you need? (optional)</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
        {NEEDS.map((x) => <Chip key={x} label={x} active={f.needs.includes(x)} onPress={() => setF({ ...f, needs: f.needs.includes(x) ? f.needs.filter((y) => y !== x) : [...f.needs, x] })} />)}
      </View>
      {more ? <Field label="Anything else (optional)" value={f.details} onChangeText={(x) => setF({ ...f, details: x })} multiline maxLength={2000} placeholder="Who you are, progress so far, links" />
        : <Text onPress={() => setMore(true)} style={{ color: c.amethystBright, fontWeight: '700', fontSize: 15 }}>+ Add more details</Text>}
      <Notice text="Your idea is visible to everyone signed in to DEDRO. Do not share secrets you would not post publicly." />
      <ErrorText text={err} />
      <Button title={id ? 'Save changes' : 'Pitch it'} onPress={save} busy={busy} />
    </Screen>
  );
}
