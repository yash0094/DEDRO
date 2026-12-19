import { Platform, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Empty, ErrorText, Notice, PageTitle, Screen, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { download } from '../src/lib/download';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';

const esc = (s: string) => s.replace(/[<>&"]/g, '');
/** A certificate for every finished course. Demo certificates: not accredited. */
export default function Certificates() {
  const { uid, profile } = useAuth();
  const d = useLoad(async () => rows(await supabase.from('course_progress').select('completed_at, course:courses(id,title,lessons)').eq('user_id', uid).not('completed_at', 'is', null)) as unknown as { completed_at: string; course: { id: string; title: string; lessons: number } | null }[], [uid]);
  const svg = (t: string, on: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 850"><rect width="1200" height="850" fill="#0F0B1F"/><rect x="40" y="40" width="1120" height="770" fill="none" stroke="#8B5CF6" stroke-width="4"/><text x="600" y="190" font-family="Arial" font-size="34" letter-spacing="10" fill="#B79CFF" text-anchor="middle">DEDRO ACADEMY</text><text x="600" y="300" font-family="Arial" font-size="30" fill="#B5C0D0" text-anchor="middle">This certifies that</text><text x="600" y="400" font-family="Arial" font-size="64" font-weight="bold" fill="#F4F7FC" text-anchor="middle">${esc(profile?.full_name || 'DEDRO member')}</text><text x="600" y="490" font-family="Arial" font-size="30" fill="#B5C0D0" text-anchor="middle">completed</text><text x="600" y="570" font-family="Arial" font-size="44" font-weight="bold" fill="#F4F7FC" text-anchor="middle">${esc(t)}</text><text x="600" y="700" font-family="Arial" font-size="24" fill="#75849A" text-anchor="middle">${on} · Demo certificate, not accredited</text></svg>`;
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Certificates" subtitle="One for every course you finish." />
      <Notice text="Demo certificates. They are not accredited qualifications." />
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={140} radius={12} /> : d.data.length === 0 ? <Empty title="No certificates yet" body="Finish a course in the Academy to earn one." /> : d.data.map((x) => {
        const on = new Date(x.completed_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
        return (
          <Card key={x.course?.id} style={{ gap: sp.sm, borderColor: c.amethystDeep }}>
            <Text style={{ color: c.amethystBright, fontSize: 11.5, fontWeight: '800', letterSpacing: 2 }}>DEDRO ACADEMY</Text>
            <Text style={{ color: c.ink, fontWeight: '800', fontSize: 18 }}>{x.course?.title}</Text>
            <Text style={{ color: c.faint }}>Awarded to {profile?.full_name || 'you'} · {on}</Text>
            <View style={{ flexDirection: 'row' }}><Button title={`Download${Platform.OS === 'web' ? ' SVG' : ''}`} size="sm" kind="secondary" onPress={() => download(`DEDRO-certificate-${x.course?.id}.svg`, svg(x.course?.title ?? '', on), 'image/svg+xml')} /></View>
          </Card>
        );
      })}
    </Screen>
  );
}
