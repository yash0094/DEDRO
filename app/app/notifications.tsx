import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, Empty, Loading, Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

type N = { id: string; title: string; body: string; created_at: string; read_at: string | null };

export default function Notifications() {
  const uid = useUserId();
  const [items, setItems] = useState<N[] | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('notifications').select('id,title,body,created_at,read_at').eq('recipient_id', uid).order('created_at', { ascending: false }).limit(100);
      setItems(data ?? []);
      if (data?.some((n) => !n.read_at)) {
        await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('recipient_id', uid).is('read_at', null);
      }
    })();
  }, [uid]);

  return (
    <Screen header={<Header variant="inner" title="Notifications" />} withNav={false}>
      {items === null ? <Loading /> : items.length === 0 ? <Empty title="You're all caught up" body="Follows, applications, bookings, investor interest and messages show up here." /> :
        items.map((n) => (
          <Card key={n.id} style={!n.read_at ? { borderColor: c.amethyst } : undefined}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
              <Text style={{ color: c.ink, fontWeight: '700', flex: 1 }}>{n.title}</Text>
              <Text style={{ color: c.muted, fontSize: 12 }}>{new Date(n.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Text>
            </View>
            {n.body ? <Text style={{ color: c.muted }}>{n.body}</Text> : null}
          </Card>
        ))}
    </Screen>
  );
}
