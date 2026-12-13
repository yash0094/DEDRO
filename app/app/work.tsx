import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, ScrollView, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, Empty, ErrorText, Loading, Screen } from '../src/components/ui';
import { needsPremium, usePremium } from '../src/lib/premium';
import { errorText, mediaUrl, supabase } from '../src/lib/supabase';
import { JOB_CATEGORIES, type Job, type JobCategory } from '../src/lib/types';
import { c, r } from '../src/theme';

const MODE = { remote: 'Remote', onsite: 'Onsite', hybrid: 'Hybrid' } as const;

export default function Work() {
  const [jobs, setJobs] = useState<Job[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const { premium } = usePremium();
  const [cat, setCat] = useState<JobCategory>('day_to_day');

  useFocusEffect(useCallback(() => {
    supabase.from('jobs').select('*, company:companies(id,name,logo_path,verified)').eq('is_open', true).order('created_at', { ascending: false }).limit(50)
      .then(({ data, error }) => { if (error) setErr(errorText(error)); setJobs((data as Job[]) ?? []); });
  }, []));

  const shown = (jobs ?? []).filter((j) => (j.category ?? 'day_to_day') === cat);

  return (
    <Screen header={<Header variant="inner" title="Work & Earn" crown />} withNav={false}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {JOB_CATEGORIES.map((k) => <Chip key={k.id} label={k.label} active={cat === k.id} onPress={() => setCat(k.id)} />)}
      </ScrollView>
      <ErrorText text={err} />
      {jobs === null ? <Loading /> : shown.length === 0 ? (
        <Empty title={`No ${JOB_CATEGORIES.find((k) => k.id === cat)?.label.toLowerCase()} openings yet`} body="Work from registered companies will be listed here."
          action={<Button title="Post an opening for your company" kind="ghost" onPress={() => router.push('/company/job')} />} />
      ) : shown.map((j) => (
        <Card key={j.id} style={{ padding: 0, overflow: 'hidden' }}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 15.5, padding: 14, paddingBottom: 0 }}>{j.company?.name}{j.company?.verified ? '  ✓' : ''}</Text>
          {j.ad_image_path ? <Image source={{ uri: mediaUrl(j.ad_image_path) }} style={{ width: '100%', aspectRatio: 16 / 10, marginTop: 10 }} /> : null}
          <View style={{ padding: 14, gap: 8 }}>
            <Text style={{ color: c.ink, fontSize: 14.5, fontWeight: '600' }}>{j.title}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {[MODE[j.work_mode], j.stipend && `Stipend ${j.stipend}`, j.working_hours, j.location].filter(Boolean).map((t) => (
                <Text key={String(t)} style={{ color: c.amethystBright, borderColor: c.line, borderWidth: 1, borderRadius: r.pill, paddingHorizontal: 10, paddingVertical: 4, fontSize: 11 }}>{t}</Text>
              ))}
            </View>
            <Text style={{ color: c.muted, lineHeight: 18.5 }} numberOfLines={4}>{j.description}</Text>
            <Button title={needsPremium(premium) ? '🔒 Work (Premium)' : 'Work'} onPress={() => router.push(needsPremium(premium) ? '/premium' : `/apply/${j.id}`)} style={{ alignSelf: 'center', minWidth: 160 }} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}
