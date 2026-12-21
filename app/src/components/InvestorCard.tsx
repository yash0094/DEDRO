import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { inrShort } from '../lib/format';
import { categoryLabel, completeness, splitList, ticketRange } from '../lib/investorIdentity';
import { supabase } from '../lib/supabase';
import { useLoad } from '../lib/useLoad';
import { c, sp } from '../theme';
import { Badge, Button, Card, Chip, Shimmer } from './ui';

type IP = { category?: string; thesis?: string; sectors?: string; stages?: string; regions?: string; ticket_min?: number; ticket_max?: number; visible?: boolean; bio?: string; experience?: string; credentials?: string };
const Head = ({ t }: { t: string }) => <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1.1 }}>{t.toUpperCase()}</Text>;

/**
 * Investor identity on CREDO. On your own profile it shows how founders would see you, or invites you to set it up.
 * On someone else's profile it shows only when they chose to be visible (the database hides the rest). Credentials are what the person wrote, not checked by DEDRO.
 */
export function InvestorCard({ userId, own }: { userId: string; own: boolean }) {
  const d = useLoad(async () => {
    // select('*') so this keeps working before the newer columns (bio, experience, credentials) exist.
    const { data, error } = await supabase.from('investor_profiles').select('*').eq('user_id', userId).maybeSingle();
    if (error) throw error;
    return { p: (data ?? null) as IP | null };
  }, [userId]);

  if (d.err) return null;
  if (!d.data) return <Shimmer width="100%" height={110} radius={12} />;
  const p = d.data.p;
  if (!p) {
    if (!own) return null;
    return (
      <Card style={{ gap: sp.sm }}>
        <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16 }}>Investor identity</Text>
        <Text style={{ color: c.muted, lineHeight: 20 }}>Tell founders what you look for. Nothing is shown to anyone until you switch on visibility.</Text>
        <Button title="Set up investor profile" onPress={() => router.push('/investor-profile')} />
      </Card>
    );
  }
  const sectors = splitList(p.sectors), stages = splitList(p.stages), regions = splitList(p.regions);
  const ticket = ticketRange(p.ticket_min, p.ticket_max, inrShort);
  const comp = completeness(p);
  return (
    <Card style={{ gap: sp.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, flexWrap: 'wrap' }}>
        <Text style={{ color: c.ink, fontWeight: '800', fontSize: 16, flex: 1 }}>Investor identity</Text>
        {p.category ? <Badge label={categoryLabel(p.category)} tone="blue" /> : null}
        {own ? <Badge label={p.visible ? 'Visible to founders' : 'Only you'} tone={p.visible ? 'gain' : 'neutral'} /> : null}
      </View>
      {p.bio ? <Text style={{ color: c.muted, lineHeight: 20 }}>{p.bio}</Text> : null}
      {p.thesis ? <View style={{ gap: 4 }}><Head t="Investment thesis" /><Text style={{ color: c.ink, lineHeight: 20 }}>{p.thesis}</Text></View> : null}
      {sectors.length ? <View style={{ gap: 6 }}><Head t="Sectors" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{sectors.map((x) => <Chip key={x} label={x} onPress={() => {}} />)}</View></View> : null}
      {stages.length ? <View style={{ gap: 6 }}><Head t="Stages" /><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>{stages.map((x) => <Chip key={x} label={x} onPress={() => {}} />)}</View></View> : null}
      {regions.length ? <View style={{ gap: 4 }}><Head t="Regions" /><Text style={{ color: c.ink }}>{regions.join(' · ')}</Text></View> : null}
      {ticket ? <View style={{ gap: 4 }}><Head t="Ticket size" /><Text style={{ color: c.ink }}>{ticket}</Text></View> : null}
      {p.experience ? <View style={{ gap: 4 }}><Head t="Experience" /><Text style={{ color: c.ink, lineHeight: 20 }}>{p.experience}</Text></View> : null}
      {p.credentials ? <View style={{ gap: 4 }}><Head t="Credentials" /><Text style={{ color: c.ink, lineHeight: 20 }}>{p.credentials}</Text><Text style={{ color: c.faint, fontSize: 11.5 }}>Written by the investor. DEDRO has not checked it.</Text></View> : null}
      {own ? (
        <>
          {comp.pct < 100 ? <Text style={{ color: c.faint, fontSize: 12.5 }}>{comp.pct}% complete. Still to add: {comp.missing.join(', ')}.</Text> : null}
          <Button title="Edit investor profile" kind="secondary" onPress={() => router.push('/investor-profile')} />
        </>
      ) : null}
    </Card>
  );
}
