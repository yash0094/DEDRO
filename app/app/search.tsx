import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, Field, Screen, st } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

export default function Search() {
  const [q, setQ] = useState('');
  const [companies, setCompanies] = useState<{ id: string; name: string; tagline: string }[]>([]);
  const [jobs, setJobs] = useState<{ id: string; title: string }[]>([]);
  const [events, setEvents] = useState<{ id: string; title: string }[]>([]);

  useEffect(() => {
    const term = q.trim().replace(/[%,()]/g, '');
    if (term.length < 2) { setCompanies([]); setJobs([]); setEvents([]); return; }
    const t = setTimeout(async () => {
      const [a, b, e] = await Promise.all([
        supabase.from('companies').select('id,name,tagline').eq('status', 'approved').or(`name.ilike.%${term}%,tagline.ilike.%${term}%`).limit(15),
        supabase.from('jobs').select('id,title').eq('is_open', true).ilike('title', `%${term}%`).limit(10),
        supabase.from('events').select('id,title').ilike('title', `%${term}%`).limit(10),
      ]);
      setCompanies(a.data ?? []); setJobs(b.data ?? []); setEvents(e.data ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const ACTIONS: [string, string][] = [['Ask DEDRO AI', '/ai'], ['Create a post', '/company/post'], ['Add funds', '/portfolio'], ['Transfer money', '/portfolio'], ['Set a price alert', '/s/watchlist'], ['Post a job', '/company/job'], ['Create a listing', '/s/marketplace'], ['New financial goal', '/s/goals']];
  const TRENDING = ['Seed investors', 'Climate tech', '#fintech', 'Product designer', 'Series A', 'Bengaluru events', 'Angel syndicates', 'Remote jobs'];
  const idle = q.trim().length < 2;
  const none = q.trim().length >= 2 && !companies.length && !jobs.length && !events.length;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <Field label="Search DEDRO" value={q} onChangeText={setQ} autoFocus placeholder="Companies, roles, events" returnKeyType="search" />
      {idle ? (
        <View style={{ gap: 10 }}>
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 0.8 }}>QUICK ACTIONS</Text>
          {ACTIONS.map(([l, h]) => (
            <Pressable key={l} onPress={() => router.push(h as never)} style={({ pressed }) => ({ flexDirection: 'row', justifyContent: 'space-between', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: pressed ? c.elevated : c.surface })}>
              <Text style={{ color: c.ink, fontWeight: '600' }}>{l}</Text><Text style={{ color: c.faint }}>→</Text>
            </Pressable>
          ))}
          <Text style={{ color: c.faint, fontSize: 12, fontWeight: '700', letterSpacing: 0.8, marginTop: 6 }}>TRENDING SEARCHES</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {TRENDING.map((t) => (
              <Pressable key={t} onPress={() => setQ(t.replace('#', ''))} style={{ borderRadius: 999, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 12, paddingVertical: 7 }}>
                <Text style={{ color: c.muted, fontSize: 13 }}>{t}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
      {none ? <Text style={{ color: c.muted }}>No matches for “{q.trim()}”.</Text> : null}
      {companies.length ? <Text style={st.h2}>Companies</Text> : null}
      {companies.map((x) => <Card key={x.id}><Pressable onPress={() => router.push(`/company/${x.id}`)}><Text style={{ color: c.ink, fontWeight: '600' }}>{x.name}</Text><Text style={{ color: c.muted }}>{x.tagline}</Text></Pressable></Card>)}
      {jobs.length ? <Text style={st.h2}>Work & Earn</Text> : null}
      {jobs.map((x) => <Card key={x.id}><Pressable onPress={() => router.push(`/apply/${x.id}`)}><Text style={{ color: c.ink, fontWeight: '600' }}>{x.title}</Text></Pressable></Card>)}
      {events.length ? <Text style={st.h2}>Events</Text> : null}
      {events.map((x) => <Card key={x.id}><Pressable onPress={() => router.push(`/event/${x.id}`)}><Text style={{ color: c.ink, fontWeight: '600' }}>{x.title}</Text></Pressable></Card>)}
    </Screen>
  );
}
