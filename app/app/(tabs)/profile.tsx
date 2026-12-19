import { Header } from '../../src/components/Header';
import { ProfileView } from '../../src/components/ProfileView';
import { ErrorText, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { loadProfile } from '../../src/lib/profileData';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';

export default function MyProfile() {
  const { uid } = useAuth();
  const d = useLoad(async () => {
    const [base, act, bm] = await Promise.all([
      loadProfile(uid),
      supabase.from('notifications').select('id,title,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(12),
      supabase.from('bookmarks').select('post_id').eq('user_id', uid),
    ]);
    return { ...base, activity: rows(act) as { id: string; title: string; created_at: string }[], bookmarks: new Set(rows(bm).map((x) => x.post_id as string)) };
  }, [uid]);
  return (
    <Screen header={<Header variant="inner" />}>
      <ErrorText text={d.err} />
      {!d.data?.profile ? <Shimmer width="100%" height={320} radius={12} /> : (
        <ProfileView own p={d.data.profile} exp={d.data.exp} posts={d.data.posts} stats={d.data.stats} activity={d.data.activity} bookmarks={d.data.bookmarks} onChanged={d.reload} />
      )}
    </Screen>
  );
}
