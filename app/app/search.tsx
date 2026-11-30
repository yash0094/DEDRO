import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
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

  const none = q.trim().length >= 2 && !companies.length && !jobs.length && !events.length;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <Field label="Search DEDRO" value={q} onChangeText={setQ} autoFocus placeholder="Companies, roles, events" returnKeyType="search" />
      {none ? <Text style={{ color: c.muted }}>No matches for “{q.trim()}”.</Text> : null}
      {companies.length ? <Text style={st.h2}>Companies</Text> : null}
      {companies.map((x) => <Card key={x.id}><Pressable onPress={() => router.push(`/company/${x.id}`)}><Text style={{ color: c.ink, fontWeight: '700' }}>{x.name}</Text><Text style={{ color: c.muted }}>{x.tagline}</Text></Pressable></Card>)}
      {jobs.length ? <Text style={st.h2}>Work & Earn</Text> : null}
      {jobs.map((x) => <Card key={x.id}><Pressable onPress={() => router.push(`/apply/${x.id}`)}><Text style={{ color: c.ink, fontWeight: '700' }}>{x.title}</Text></Pressable></Card>)}
      {events.length ? <Text style={st.h2}>Events</Text> : null}
      {events.map((x) => <Card key={x.id}><Pressable onPress={() => router.push(`/event/${x.id}`)}><Text style={{ color: c.ink, fontWeight: '700' }}>{x.title}</Text></Pressable></Card>)}
    </Screen>
  );
}
