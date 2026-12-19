import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useEffect, useCallback, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { StoryRow } from '../src/components/StoryRow';
import { Groups } from '../src/components/Groups';
import { IdeasFeed } from '../src/components/IdeasFeed';
import { Button, Card, Chip, Empty, ErrorText, Loading, Screen } from '../src/components/ui';
import { needsPremium, usePremium } from '../src/lib/premium';
import { errorText, mediaUrl, supabase } from '../src/lib/supabase';
import type { EventRow } from '../src/lib/types';
import { c } from '../src/theme';

type Filter = 'all' | 'groups' | 'ideas' | 'pitch' | 'special';
type Founder = { id: string; name: string; photo_path: string | null; company_id: string };

export default function Community() {
  const { premium } = usePremium();
  const params = useLocalSearchParams<{ tab?: string }>();
  const [filter, setFilter] = useState<Filter>((['groups', 'ideas', 'pitch', 'special'] as string[]).includes(String(params.tab)) ? (params.tab as Filter) : 'all');
  useEffect(() => { if ((['all', 'groups', 'ideas', 'pitch', 'special'] as string[]).includes(String(params.tab))) setFilter(params.tab as Filter); }, [params.tab]);
  const [events, setEvents] = useState<EventRow[] | null>(null);
  const [founders, setFounders] = useState<Founder[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useFocusEffect(useCallback(() => {
    Promise.all([
      supabase.from('events').select('*').gte('starts_at', new Date(Date.now() - 864e5).toISOString()).order('starts_at').limit(50),
      supabase.from('company_founders').select('id,name,photo_path,company_id').limit(30),
    ]).then(([ev, fo]) => {
      if (ev.error || fo.error) setErr(errorText(ev.error || fo.error));
      setEvents((ev.data as EventRow[]) ?? []); setFounders(fo.data ?? []);
    });
  }, []));

  const list = (events ?? []).filter((e) =>
    filter === 'all' ? true : filter === 'special' ? e.category === 'dedro_special' : false);

  return (
    <Screen header={<Header variant="inner" title="Community" crown />} withNav={false}>
      <StoryRow items={founders.map((f) => ({ id: f.id, name: f.name, image_path: f.photo_path, onPress: () => router.push(`/company/${f.company_id}`) }))} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip label="All" active={filter === 'all'} onPress={() => setFilter('all')} />
        <Chip label="Communities" active={filter === 'groups'} onPress={() => setFilter('groups')} />
        <Chip label="Explore ideas" active={filter === 'ideas'} onPress={() => setFilter('ideas')} />
        <Chip label="Pitch a startup" active={filter === 'pitch'} onPress={() => setFilter('pitch')} />
        <Chip label="DEDRO Special" active={filter === 'special'} onPress={() => setFilter('special')} />
      </ScrollView>
      <ErrorText text={err} />

      {filter === 'groups' ? (
        <Groups />
      ) : filter === 'ideas' ? (
        <IdeasFeed />
      ) : filter === 'pitch' ? (
        <Card>
          <Text style={{ color: c.ink, fontSize: 16.5, fontWeight: '700' }}>Book a DEDRO Special appointment</Text>
          <Text style={{ color: c.muted, lineHeight: 18.5 }}>Share your idea, the problem it solves, your budget and the support you need. The DEDRO team reviews every request.</Text>
          <Button title="Request a DEDRO Special appointment" onPress={() => router.push('/pitch')} />
        </Card>
      ) : events === null ? <Loading /> : list.length === 0 ? (
        <Empty title="No events here yet" body="Upcoming events will be listed here." action={<Button title="Host an event" kind="ghost" onPress={() => router.push('/event/new')} />} />
      ) : list.map((e) => (
        <Card key={e.id} style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ padding: 14, gap: 2 }}>
            <Text style={{ color: c.ink, fontSize: 15.5, fontWeight: '700' }}>{e.title}</Text>
            <Text style={{ color: c.muted }}>Organised by {e.organizer_name}</Text>
          </View>
          {e.cover_path ? <Image source={{ uri: mediaUrl(e.cover_path) }} style={{ width: '100%', aspectRatio: 16 / 9 }} /> : null}
          <View style={{ padding: 14, gap: 10 }}>
            <Text style={{ color: c.amethystBright, fontSize: 12 }}>{new Date(e.starts_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}{e.venue ? ` · ${e.venue}` : ''}</Text>
            <Text style={{ color: c.ink, lineHeight: 18.5 }}>{e.short_description}</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button title={needsPremium(premium) ? '🔒 Book a slot (Premium)' : 'Book a slot'} onPress={() => router.push(needsPremium(premium) ? '/premium' : `/event/${e.id}?book=1`)} style={{ flex: 1 }} />
              <Button title="Event info" kind="ghost" onPress={() => router.push(`/event/${e.id}`)} style={{ flex: 1 }} />
            </View>
          </View>
        </Card>
      ))}
    </Screen>
  );
}
