import { router } from 'expo-router';
import { useState } from 'react';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/kit';
import { PostCard, POST_SELECT, type FeedPost } from '../src/components/PostCard';
import { Button, Card, Empty, ErrorText, ListRow, PageTitle, Screen, Segmented, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { clearRecent, recent } from '../src/lib/recent';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { sp } from '../src/theme';

/** Everything you saved: posts, companies you follow, roles, courses, and what you opened last. */
export default function Saved() {
  const { uid } = useAuth();
  const [tab, setTab] = useState<'posts' | 'companies' | 'jobs' | 'courses' | 'recent'>('posts');
  const d = useLoad(async () => {
    const bm = rows(await supabase.from('bookmarks').select('post_id').eq('user_id', uid)).map((x) => x.post_id as string);
    const [ps, sj, sc, fo, seen] = await Promise.all([
      bm.length ? supabase.from('posts').select(POST_SELECT).in('id', bm) : Promise.resolve({ data: [], error: null }),
      supabase.from('saved_jobs').select('job:jobs(id,title,work_mode,company:companies(name))').eq('user_id', uid),
      supabase.from('course_progress').select('course:courses(id,title,level)').eq('user_id', uid).eq('saved', true),
      supabase.from('follows').select('company:companies(id,name,tagline,industry,city)').eq('user_id', uid), recent(uid),
    ]);
    return { seen, companies: (rows(fo) as unknown as { company: { id: string; name: string; tagline: string; industry: string; city: string } | null }[]).map((x) => x.company).filter(Boolean), posts: rows(ps) as unknown as FeedPost[], jobs: (rows(sj) as unknown as { job: { id: string; title: string; work_mode: string; company: { name: string } | null } | null }[]).map((x) => x.job).filter(Boolean),
      courses: (rows(sc) as unknown as { course: { id: string; title: string; level: string } | null }[]).map((x) => x.course).filter(Boolean) };
  }, [uid]);
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Saved" />
      <Segmented value={tab} onChange={setTab} options={[['posts', `Posts ${d.data?.posts.length ?? 0}`], ['companies', `Companies ${d.data?.companies.length ?? 0}`], ['jobs', `Roles ${d.data?.jobs.length ?? 0}`], ['courses', `Courses ${d.data?.courses.length ?? 0}`], ['recent', 'Recently viewed']]} />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={160} radius={12} /> : tab === 'posts' ? (d.data.posts.length ? d.data.posts.map((p) => <PostCard key={p.id} post={p} bookmarked onChanged={d.reload} onHide={d.reload} />) : <Empty title="No saved posts" body="Tap Save on any post." />)
        : tab === 'companies' ? (d.data.companies.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.companies.map((x, i) => <ListRow key={x!.id} first={i === 0} lead={x!.name} title={x!.name} subtitle={[x!.industry, x!.city, x!.tagline].filter(Boolean).join(' · ')} onPress={() => router.push(`/company/${x!.id}`)} />)}</Card> : <Empty title="No companies yet" body="Follow a company and it is kept here." action={<Button title="Find companies" size="sm" onPress={() => router.push('/businesses')} />} />)
        : tab === 'recent' ? (d.data.seen.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.seen.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.title} subtitle={`${{ person: 'Person', company: 'Company', campaign: 'Funding round', job: 'Role' }[x.kind]} · ${ago(new Date(x.at).toISOString())}`} onPress={() => router.push(`/${x.kind}/${x.id}` as never)} />)}<Button title="Clear this list" size="sm" kind="secondary" onPress={async () => { await clearRecent(uid); d.reload(); }} /></Card> : <Empty title="Nothing yet" body="People, companies, rounds and roles you open are listed here, on this device only." />)
        : tab === 'jobs' ? (d.data.jobs.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.jobs.map((j, i) => <ListRow key={j!.id} first={i === 0} title={j!.title} subtitle={`${j!.company?.name} · ${j!.work_mode}`} onPress={() => router.push(`/job/${j!.id}`)} />)}</Card> : <Empty title="No saved roles" body="Save roles from Careers." />)
        : d.data.courses.length ? <Card style={{ gap: 0, paddingVertical: sp.sm }}>{d.data.courses.map((x, i) => <ListRow key={x!.id} first={i === 0} title={x!.title} subtitle={x!.level} onPress={() => router.push(`/course/${x!.id}`)} />)}</Card> : <Empty title="No saved courses" body="Save courses in the Academy." />}
    </Screen>
  );
}
