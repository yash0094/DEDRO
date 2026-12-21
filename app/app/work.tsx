import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { errorText, supabase } from '../src/lib/supabase';
import { parseDate, useMyCompanies } from '../src/lib/useCompany';
import { ReadOnly } from '../src/components/ReadOnly';
import { canDo } from '../src/lib/venture';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

type TStatus = 'todo' | 'doing' | 'done';
type Task = { id: string; title: string; status: TStatus; priority: 'low' | 'normal' | 'high'; due_on: string | null; project_id: string | null };
type Project = { id: string; name: string; status: 'active' | 'paused' | 'done'; due_on: string | null };
const COLS: [TStatus, string][] = [['todo', 'To do'], ['doing', 'Doing'], ['done', 'Done']];
const NEXT: Record<TStatus, TStatus | null> = { todo: 'doing', doing: 'done', done: null };
const PREV: Record<TStatus, TStatus | null> = { todo: null, doing: 'todo', done: 'doing' };
const today = () => new Date().toISOString().slice(0, 10);

/** Founder work: projects and a three-column task board for each of your companies. */
export default function Work() {
  const { company } = useLocalSearchParams<{ company?: string }>();
  const mine = useMyCompanies(company, 'projects');
  const co = mine.current;
  const rw = canDo(co, 'projects', 'rw');
  const [tab, setTab] = useState<'board' | 'projects'>('board');
  const [proj, setProj] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'task' | 'project' | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [t, setT] = useState({ title: '', priority: 'normal' as Task['priority'], due: '', project: '' });
  const [p, setP] = useState({ name: '', due: '' });

  const d = useLoad(async () => {
    if (!co) return null;
    const [tk, pj] = await Promise.all([
      supabase.from('tasks').select('id,title,status,priority,due_on,project_id').eq('company_id', co.id).order('created_at', { ascending: false }).limit(300),
      supabase.from('projects').select('id,name,status,due_on').eq('company_id', co.id).order('created_at', { ascending: false }).limit(100),
    ]);
    return { tasks: rows(tk) as Task[], projects: rows(pj) as Project[] };
  }, [co?.id]);
  const run = async (q: PromiseLike<{ error: unknown }>) => { const { error } = await q; if (error) { setErr(errorText(error)); return false; } setErr(null); setSheet(null); d.reload(); return true; };

  const addTask = async () => {
    if (!co) return; const title = t.title.trim(); const due = t.due.trim() ? parseDate(t.due.trim()) : null;
    if (!title) return setErr('Enter a task.'); if (t.due.trim() && !due) return setErr('Due date must look like 2026-12-31.');
    if (await run(supabase.from('tasks').insert({ company_id: co.id, title, priority: t.priority, due_on: due, project_id: t.project || proj || null }))) setT({ title: '', priority: 'normal', due: '', project: '' });
  };
  const addProject = async () => {
    if (!co) return; const name = p.name.trim(); const due = p.due.trim() ? parseDate(p.due.trim()) : null;
    if (!name) return setErr('Enter a name.'); if (p.due.trim() && !due) return setErr('Due date must look like 2026-12-31.');
    if (await run(supabase.from('projects').insert({ company_id: co.id, name, due_on: due }))) setP({ name: '', due: '' });
  };

  if (mine.list && mine.list.length === 0) return (
    <Screen header={<Header variant="inner" />} withNav={false}><PageTitle title="Projects" />
      <Empty title={mine.hidden ? 'Not in your role' : 'No company yet'} body={mine.hidden ? 'Your role in your companies does not include this area. Ask the owner or an administrator.' : "Register a company to plan its work."} action={mine.hidden ? undefined : <Button title="Register a company" size="sm" onPress={() => router.push('/company/new')} />} /></Screen>);
  const tasks = (d.data?.tasks ?? []).filter((x) => !proj || x.project_id === proj);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Projects and tasks" subtitle={co?.name} />
      <ReadOnly co={co} area="projects" />
      {mine.list && mine.list.length > 1 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{mine.list.map((x) => <Chip key={x.id} label={x.name} active={x.id === co?.id} onPress={() => { mine.setPick(x.id); setProj(null); }} />)}</View> : null}
      <Segmented value={tab} onChange={setTab} options={[['board', 'Task board'], ['projects', 'Projects']]} />
      <ErrorText text={err ?? d.err ?? mine.err} />
      {!d.data ? <Shimmer width="100%" height={120} radius={12} /> : null}

      {d.data && tab === 'board' ? (
        <>
          {d.data.projects.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            <Chip label="All" active={!proj} onPress={() => setProj(null)} />
            {d.data.projects.map((x) => <Chip key={x.id} label={x.name} active={proj === x.id} onPress={() => setProj(x.id)} />)}</View> : null}
          {rw ? <Button title="Add task" onPress={() => { setErr(null); setSheet('task'); }} /> : null}
          {COLS.map(([k, l]) => {
            const list = tasks.filter((x) => x.status === k);
            return (
              <Card key={k} style={{ gap: 0 }}>
                <Text style={{ color: c.ink, fontWeight: '800', marginBottom: sp.sm }}>{l} <Text style={{ color: c.faint, fontWeight: '600' }}>{list.length}</Text></Text>
                {list.length === 0 ? <Text style={{ color: c.faint, fontSize: 13 }}>Nothing here.</Text> : list.map((x, i) => (
                  <ListRow key={x.id} first={i === 0} title={x.title}
                    subtitle={[x.priority !== 'normal' ? `${x.priority} priority` : '', x.due_on ? `due ${x.due_on}` : '', d.data!.projects.find((q) => q.id === x.project_id)?.name ?? ''].filter(Boolean).join(' · ') || undefined}
                    right={<View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                      {k !== 'done' && x.due_on && x.due_on < today() ? <Badge label="Late" tone="caution" /> : null}
                      {rw && PREV[k] ? <Button title="←" size="sm" kind="secondary" onPress={() => run(supabase.from('tasks').update({ status: PREV[k] }).eq('id', x.id))} /> : null}
                      {!rw ? null : NEXT[k] ? <Button title="→" size="sm" onPress={() => run(supabase.from('tasks').update({ status: NEXT[k] }).eq('id', x.id))} /> : <Button title="Remove" size="sm" kind="secondary" onPress={() => run(supabase.from('tasks').delete().eq('id', x.id))} />}
                    </View>} />))}
              </Card>);
          })}
        </>
      ) : null}

      {d.data && tab === 'projects' ? (
        <>
          {rw ? <Button title="New project" onPress={() => { setErr(null); setSheet('project'); }} /> : null}
          {d.data.projects.length === 0 ? <Empty title="No projects" body="Group tasks into projects like Launch or Fundraise." /> : (
            <Card>{d.data.projects.map((x, i) => {
              const n = d.data!.tasks.filter((q) => q.project_id === x.id); const done = n.filter((q) => q.status === 'done').length;
              return <ListRow key={x.id} first={i === 0} title={x.name} subtitle={`${done} of ${n.length} tasks done${x.due_on ? ` · due ${x.due_on}` : ''}`}
                right={!rw ? undefined : <View style={{ flexDirection: 'row', gap: 6 }}>
                  <Button title={x.status === 'done' ? 'Reopen' : 'Finish'} size="sm" kind="secondary" onPress={() => run(supabase.from('projects').update({ status: x.status === 'done' ? 'active' : 'done' }).eq('id', x.id))} />
                  <Button title="Delete" size="sm" kind="danger" onPress={() => run(supabase.from('projects').delete().eq('id', x.id))} /></View>} />;
            })}</Card>)}
          <Text style={{ color: c.faint, fontSize: 12 }}>Deleting a project also deletes its tasks.</Text>
        </>
      ) : null}

      <Sheet open={sheet === 'task'} onClose={() => setSheet(null)} title="New task">
        <Field label="Task" value={t.title} onChangeText={(x) => setT({ ...t, title: x })} maxLength={200} />
        <Pills value={t.priority} onChange={(k) => setT({ ...t, priority: k })} options={[['low', 'Low'], ['normal', 'Normal'], ['high', 'High']]} />
        <Field label="Due (optional)" hint="YYYY-MM-DD" value={t.due} onChangeText={(x) => setT({ ...t, due: x })} autoCapitalize="none" />
        {d.data?.projects.length ? <Pills value={t.project || proj} onChange={(k) => setT({ ...t, project: t.project === k ? '' : k })} options={d.data.projects.map((x) => [x.id, x.name] as [string, string])} /> : null}
        <ErrorText text={err} /><Button title="Add task" onPress={addTask} />
      </Sheet>
      <Sheet open={sheet === 'project'} onClose={() => setSheet(null)} title="New project">
        <Field label="Name" value={p.name} onChangeText={(x) => setP({ ...p, name: x })} maxLength={120} />
        <Field label="Due (optional)" hint="YYYY-MM-DD" value={p.due} onChangeText={(x) => setP({ ...p, due: x })} autoCapitalize="none" />
        <ErrorText text={err} /><Button title="Create project" onPress={addProject} />
      </Sheet>
    </Screen>
  );
}
