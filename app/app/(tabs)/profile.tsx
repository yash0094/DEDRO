import { Header } from '../../src/components/Header';
import { InvestorActivity } from '../../src/components/InvestorActivity';
import { InvestorCard } from '../../src/components/InvestorCard';
import { ProfileView } from '../../src/components/ProfileView';
import { ErrorText, Screen, Shimmer } from '../../src/components/ui';
import { useAuth } from '../../src/lib/auth';
import { useMode } from '../../src/lib/mode';
import { loadProfile } from '../../src/lib/profileData';
import { supabase } from '../../src/lib/supabase';
import { rows, useLoad } from '../../src/lib/useLoad';

export default function MyProfile() {
  const { uid } = useAuth();
  const mode = useMode();
  const d = useLoad(async () => {
    const [base, act] = await Promise.all([
      loadProfile(uid),
      supabase.from('notifications').select('id,title,created_at').eq('user_id', uid).order('created_at', { ascending: false }).limit(12),
    ]);
    return { ...base, activity: rows(act) as { id: string; title: string; created_at: string }[] };
  }, [uid]);
  return (
    <Screen header={<Header variant="inner" />}>
      <ErrorText text={d.err} />
      {mode === 'investor' ? <InvestorCard userId={uid} own /> : null}
      {!d.data?.profile ? <Shimmer width="100%" height={320} radius={12} /> : (
        <ProfileView own p={d.data.profile} exp={d.data.exp} stats={d.data.stats} activity={d.data.activity} onChanged={d.reload} />
      )}
      {mode === 'investor' ? <InvestorActivity /> : null}
    </Screen>
  );
}
