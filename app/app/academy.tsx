import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Progress } from '../src/components/kit';
import { Badge, Button, Card, Chip, ErrorText, PageTitle, Screen, Shimmer, StatTile } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

export type Course = { id: string; title: string; level: string; lessons: number; minutes: number; summary: string; outline: string[] };
export type Prog = { course_id: string; done_lessons: number; saved: boolean; completed_at: string | null };

/** Courses with progress you keep across devices. Save, continue, complete. */
export default function Academy() {
  const { uid } = useAuth();
  const [f, setF] = useState<'all' | 'mine' | 'saved'>('all');
  const d = useLoad(async () => {
    const [cs, ps] = await Promise.all([supabase.from('courses').select('*').order('level'), supabase.from('course_progress').select('*').eq('user_id', uid)]);
    return { courses: rows(cs) as Course[], prog: Object.fromEntries((rows(ps) as Prog[]).map((p) => [p.course_id, p])) as Record<string, Prog> };
  }, [uid]);
  const list = (d.data?.courses ?? []).filter((x) => f === 'all' || (f === 'saved' ? d.data!.prog[x.id]?.saved : !!d.data!.prog[x.id]));
  const done = Object.values(d.data?.prog ?? {}).filter((p) => p.completed_at).length;
  const lessons = Object.values(d.data?.prog ?? {}).reduce((s, p) => s + p.done_lessons, 0);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Academy" subtitle="Short courses on startup finance and careers."><Button title="Certificates" size="sm" kind="secondary" onPress={() => router.push('/certificates')} /></PageTitle>
      <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
        <StatTile label="Lessons done" value={String(lessons)} /><StatTile label="Courses completed" value={String(done)} /><StatTile label="In progress" value={String(Object.values(d.data?.prog ?? {}).filter((p) => p.done_lessons && !p.completed_at).length)} />
      </View>
      <View style={{ flexDirection: 'row', gap: sp.sm }}>{([['all', 'All courses'], ['mine', 'My courses'], ['saved', 'Saved']] as const).map(([k, l]) => <Chip key={k} label={l} active={f === k} onPress={() => setF(k)} />)}</View>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : list.map((x) => {
        const p = d.data!.prog[x.id];
        return (
          <Card key={x.id} style={{ gap: sp.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, flex: 1 }} onPress={() => router.push(`/course/${x.id}`)}>{x.title}</Text>
              <Badge label={x.level} tone="blue" />
            </View>
            <Text style={{ color: c.muted }}>{x.summary}</Text>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.lessons} lessons · {x.minutes} min{p?.completed_at ? ' · completed' : ''}</Text>
            {p ? <Progress value={p.done_lessons / x.lessons} right={`${p.done_lessons}/${x.lessons}`} tone={p.completed_at ? 'gain' : 'blue'} /> : null}
            <Button title={p?.completed_at ? 'Review' : p?.done_lessons ? 'Continue' : 'Start'} size="sm" onPress={() => router.push(`/course/${x.id}`)} />
          </Card>
        );
      })}
    </Screen>
  );
}
