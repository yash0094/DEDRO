import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, Card, Empty, Screen } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

type Mine = { id: string; name: string; status: string; verified: boolean };
type Lead = { id: string; full_name: string; email: string; phone: string; intended_amount: number | null; message: string; company_id: string };

export default function MyCompanies() {
  const uid = useUserId();
  const [mine, setMine] = useState<Mine[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);

  useFocusEffect(useCallback(() => {
    (async () => {
      const { data } = await supabase.from('companies').select('id,name,status,verified').eq('owner_id', uid);
      setMine(data ?? []);
      if (data?.length) {
        const { data: l } = await supabase.from('investment_interests').select('*').in('company_id', data.map((d) => d.id)).order('created_at', { ascending: false });
        setLeads(l ?? []);
      }
    })();
  }, [uid]));

  return (
    <Screen header={<Header variant="inner" title="My companies" />} withNav={false}>
      <Button title="Register a company" onPress={() => router.push('/company/register')} />
      {mine.length > 0 ? <Button title="Applicants and payments" kind="ghost" onPress={() => router.push('/applicants')} /> : null}
      {mine.length === 0 ? <Empty title="No companies yet" body="Register your company to post ads, list openings and receive investor interest." /> : mine.map((m) => (
        <Card key={m.id}>
          <Pressable onPress={() => router.push(`/company/${m.id}`)}>
            <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14.5 }}>{m.name}{m.verified ? '  ✓' : ''}</Text>
            <Text style={{ color: m.status === 'approved' ? c.gain : c.muted }}>Status: {m.status}</Text>
          </Pressable>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Button title="Post an ad" kind="ghost" onPress={() => router.push(`/company/post?company=${m.id}`)} style={{ flex: 1 }} />
            <Button title="Post opening" kind="ghost" onPress={() => router.push(`/company/job?company=${m.id}`)} style={{ flex: 1 }} />
          </View>
        </Card>
      ))}
      {leads.length ? <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16.5 }}>Investor interest</Text> : null}
      {leads.map((l) => (
        <Card key={l.id}>
          <Text style={{ color: c.ink, fontWeight: '600' }}>{l.full_name}{l.intended_amount ? ` · ₹${Number(l.intended_amount).toLocaleString('en-IN')}` : ''}</Text>
          <Text style={{ color: c.muted }}>{l.email}{l.phone ? ` · ${l.phone}` : ''}</Text>
          {l.message ? <Text style={{ color: c.ink }}>{l.message}</Text> : null}
        </Card>
      ))}
    </Screen>
  );
}
