import { router } from 'expo-router';
import { useState } from 'react';
import { Header } from '../src/components/Header';
import { PostCard, POST_SELECT, type FeedPost } from '../src/components/PostCard';
import { Card, Empty, ErrorText, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

/** Everything you saved: posts, roles, courses. */
export default function Saved() {
  const { uid } = useAuth();
  const [tab, setTab] = useState<'posts' | 'jobs' | 'courses'>('posts');
  const d = useLoad(async () => {
    const bm = rows(await supabase.from('bookmarks').select('post_id').eq('user_id', uid)).map((x) => x.post_id as string);
    const [ps, sj, sc] = await Promise.all([
      bm.length ? supabase.from('posts').select(POST_SELECT).in('id', bm) : Promise.resolve({ data: [], error: null }),
      supabase.from('saved_jobs').select('job:jobs(id,title,work_mode,company:companies(name))').eq('user_id', uid),
      supabase.from('course_progress').select('course:courses(id,title,level)').eq('user_id', uid).eq('saved', true),
    ]);
    return { posts: rows(ps) as unknown as FeedPost[], jobs: (rows(sj) as unknown as { job: { id: string; title: string; work_mode: string; company: { name: string } | null } | null }[]).map((x) => x.job).filter(Boolean),
      courses: (rows(sc) as unknown as { course: { id: string; title: string; level: string } | null }[]).map((x) => x.course).filter(Boolean) };
  }, [uid]);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Saved" />
      <Segmented value={tab} onChange={setTab} options={[['posts', `Posts ${d.data?.posts.length ?? 0}`], ['jobs', `Roles ${d.data?.jobs.length ?? 0}`], ['courses', `Courses ${d.data?.courses.length ?? 0}`]]} />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : tab === 'posts' ? (d.data.posts.length ? d.data.posts.map((p) => <PostCard key={p.id} post={p} bookmarked onChanged={d.reload} onHide={d.reload} />) : <Empty title="No saved posts" body="Tap Save on any post." />)
        : tab === 'jobs' ? (d.data.jobs.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.jobs.map((j, i) => <ListRow key={j!.id} first={i === 0} title={j!.title} subtitle={`${j!.company?.name} · ${j!.work_mode}`} onPress={() => router.push(`/job/${j!.id}`)} />)}</Card> : <Empty title="No saved roles" body="Save roles from Careers." />)
        : d.data.courses.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.courses.map((x, i) => <ListRow key={x!.id} first={i === 0} title={x!.title} subtitle={x!.level} onPress={() => router.push(`/course/${x!.id}`)} />)}</Card> : <Empty title="No saved courses" body="Save courses in the Academy." />}
    </Screen>
  );
}
