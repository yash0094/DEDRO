import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { Course, Prog } from '../academy';
import { Header } from '../../src/components/Header';
import { Progress } from '../../src/components/kit';
import { Button, Card, Empty, ErrorText, ListRow, Notice, PageTitle, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { useLoad } from '../../src/lib/useLoad';
import { c, sp } from '../../src/theme';

/** One course: lessons in order. Marking a lesson done saves your progress; the database caps it at the lesson count. */
export default function CoursePage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid } = useAuth();
  const [err, setErr] = useState<string | null>(null);
  const d = useLoad(async () => {
    const [co, p] = await Promise.all([supabase.from('courses').select('*').eq('id', id).maybeSingle(), supabase.from('course_progress').select('*').eq('course_id', id).eq('user_id', uid).maybeSingle()]);
    return { co: co.data as Course | null, p: p.data as Prog | null };
  }, [id, uid]);
  if (!d.data) return <Screen header={<Header variant="inner" />} withNav={false}><ErrorText text={d.err} /><Shimmer width="100%" height={200} radius={12} /></Screen>;
  const { co, p } = d.data;
  if (!co) return <Screen header={<Header variant="inner" />} withNav={false}><Empty title="Course not found" body="Pick one from the Academy." /></Screen>;
  const done = p?.done_lessons ?? 0;
  const save = async (row: Partial<Prog>) => { const { error } = await supabase.from('course_progress').upsert({ course_id: id, done_lessons: done, saved: p?.saved ?? false, ...row }, { onConflict: 'user_id,course_id' }); if (error) setErr(errorText(error)); else d.reload(); };
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title={co.title} badge={co.level} subtitle={`${co.lessons} lessons · ${co.minutes} min · ${co.summary}`}>
        <Button title={p?.saved ? 'Saved' : 'Save'} size="sm" kind="secondary" onPress={() => save({ saved: !p?.saved })} />
      </PageTitle>
      <Progress value={done / co.lessons} label="Progress" right={`${done} of ${co.lessons}`} tone={p?.completed_at ? 'gain' : 'blue'} />
      <ErrorText text={err} />
      <Card style={{ gap: 0, paddingVertical: sp.sm }}>
        {co.outline.map((t, i) => (
          <ListRow key={t} first={i === 0} lead={String(i + 1)} title={t} subtitle={i < done ? 'Done' : i === done ? 'Up next' : undefined}
            right={i < done ? <Text style={{ color: c.gain, fontWeight: '800' }}>✓</Text> : i === done ? <Button title="Mark done" size="sm" onPress={() => save({ done_lessons: i + 1 })} /> : undefined} />
        ))}
      </Card>
      {p?.completed_at ? (
        <View style={{ gap: sp.sm }}>
          <Notice text="Course complete. Your certificate is ready." />
          <Button title="View certificate" onPress={() => router.push('/certificates')} />
        </View>
      ) : null}
      {done > 0 ? <Button title="Reset progress" kind="secondary" size="sm" onPress={() => save({ done_lessons: 0 })} /> : null}
    </Screen>
  );
}
