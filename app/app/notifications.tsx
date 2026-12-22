import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/kit';
import { Button, Card, Chip, Empty, ErrorText, ListRow, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { errorText, supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { usePages } from '../src/lib/usePages';
import { c, sp } from '../src/theme';

type N = { id: string; kind: string; title: string; body: string; link: string; read_at: string | null; created_at: string };
const KINDS: [string, string][] = [['all', 'All'], ['unread', 'Unread'], ['network', 'Network'], ['careers', 'Careers'], ['business', 'Business'], ['finance', 'Finance'], ['community', 'Community'], ['account', 'Account']];
function group(iso: string) {
  const d = new Date(iso), now = new Date();
  const days = Math.floor((new Date(now.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5);
  return days === 0 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? 'This week' : 'Earlier';
}

export default function Notifications() {
  const { uid } = useAuth();
  const [f, setF] = useState('all');
  const [err, setErr] = useState<string | null>(null);
  const d = usePages(async (from, to) => {
    let q = supabase.from('notifications').select('*').eq('user_id', uid);
    if (f === 'unread') q = q.is('read_at', null); else if (f !== 'all') q = q.eq('kind', f);
    return rows(await q.order('created_at', { ascending: false }).order('id').range(from, to)) as N[];
  }, [uid, f], 60);
  const u = useLoad(async () => (await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', uid).is('read_at', null)).count ?? 0, [uid]);
  const list = d.list ?? [], unread = u.data ?? 0, again = () => { d.reload(); u.reload(); };
  const groups = ['Today', 'Yesterday', 'This week', 'Earlier'].map((g) => [g, list.filter((n) => group(n.created_at) === g)] as const).filter(([, l]) => l.length);
  async function markAll() { const { error } = await supabase.rpc('mark_notifications_read', { p_ids: null }); setErr(error ? errorText(error) : null); again(); }
  async function open(n: N) { if (!n.read_at) await supabase.rpc('mark_notifications_read', { p_ids: [n.id] }); if (n.link) router.push(n.link as never); else again(); }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Notifications" subtitle={`${unread} unread`}>
        <Button title="Mark all as read" size="sm" kind="secondary" disabled={!unread} onPress={markAll} />
        <Button title="Settings" size="sm" kind="secondary" onPress={() => router.push('/appearance')} />
      </PageTitle>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{KINDS.map(([k, l]) => <Chip key={k} label={l} active={f === k} onPress={() => setF(k)} />)}</View>
      <ErrorText text={err || d.err} />
      {!d.list ? <Shimmer width="100%" height={200} radius={12} /> : list.length === 0 ? <Empty title="Nothing here" body="Connection requests, applications, money received and approvals appear here." /> : groups.map(([g, l]) => (
        <View key={g} style={{ gap: sp.sm }}>
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{g.toUpperCase()}</Text>
          <Card style={{ gap: 0, paddingVertical: sp.sm }}>
            {l.map((n, i) => (
              <ListRow key={n.id} first={i === 0} title={n.title} subtitle={`${n.body ? n.body + ' · ' : ''}${n.kind[0].toUpperCase() + n.kind.slice(1)}, ${ago(n.created_at)}`} onPress={() => open(n)}
                right={!n.read_at ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.amethystBright }} /> : undefined} />
            ))}
          </Card>
        </View>
      ))}
      {d.list?.length && !d.end ? <Button title="Show more" kind="secondary" busy={d.busy} onPress={d.more} /> : null}
    </Screen>
  );
}
