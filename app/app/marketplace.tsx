import { router } from 'expo-router';
import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Header } from '../src/components/Header';
import { ago } from '../src/components/kit';
import { Badge, Button, Card, Chip, Empty, ErrorText, ListRow, PageTitle, Screen, SectionHeader, Shimmer } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, r, sp } from '../src/theme';

/** Products and services from approved companies, and the enquiries you sent. Sellers manage listings in My companies. */
export default function Marketplace() {
  const { uid } = useAuth();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const d = useLoad(async () => {
    const [ls, eq] = await Promise.all([
      supabase.from('listings').select('id,title,description,category,price,company:companies(id,name)').eq('status', 'active').order('created_at', { ascending: false }).limit(200),
      supabase.from('enquiries').select('id,message,reply,created_at,listing:listings(id,title)').eq('user_id', uid).order('created_at', { ascending: false }),
    ]);
    return { ls: rows(ls) as unknown as { id: string; title: string; description: string; category: string; price: string; company: { id: string; name: string } | null }[],
      mine: rows(eq) as unknown as { id: string; message: string; reply: string; created_at: string; listing: { id: string; title: string } | null }[] };
  }, [uid]);
  const shown = (d.data?.ls ?? []).filter((x) => (cat === 'all' || x.category === cat) && (!q.trim() || `${x.title} ${x.description} ${x.company?.name}`.toLowerCase().includes(q.trim().toLowerCase())));
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Marketplace" subtitle="Products and services from companies on DEDRO."><Button title="Sell something" size="sm" kind="secondary" onPress={() => router.push('/companies')} /></PageTitle>
      <TextInput value={q} onChangeText={setQ} placeholder="Search listings" placeholderTextColor={c.faint} accessibilityLabel="Search listings"
        style={{ minHeight: 46, borderRadius: r.sm + 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: 14, fontSize: 15 }} />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>{[['all', 'All'], ['Service', 'Services'], ['Product', 'Products']].map(([k, l]) => <Chip key={k} label={l} active={cat === k} onPress={() => setCat(k)} />)}</View>
      <ErrorText text={d.err} />
      {!d.data ? <Shimmer width="100%" height={200} radius={12} /> : shown.length === 0 ? <Empty title="No listings yet" body="Companies add products and services from their owner tools." /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
          {shown.map((x) => (
            <Card key={x.id} style={{ flexBasis: 260, flexGrow: 1, gap: 6 }}>
              <Badge label={x.category} />
              <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15.5 }} onPress={() => router.push(`/listing/${x.id}`)}>{x.title}</Text>
              <Text style={{ color: c.faint, fontSize: 12.5 }}>{x.company?.name}</Text>
              <Text style={{ color: c.muted }} numberOfLines={2}>{x.description}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <Text style={{ color: c.ink, fontWeight: '700' }}>{x.price || 'Ask for price'}</Text>
                <Button title="Enquire" size="sm" onPress={() => router.push(`/listing/${x.id}`)} />
              </View>
            </Card>
          ))}
        </View>
      )}
      {d.data?.mine.length ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Your enquiries" />
          <View style={{ height: sp.sm }} />
          {d.data.mine.map((x, i) => <ListRow key={x.id} first={i === 0} title={x.listing?.title ?? 'Listing'} subtitle={x.reply ? `Reply: ${x.reply}` : `Sent ${ago(x.created_at)} · waiting for a reply`} onPress={() => x.listing && router.push(`/listing/${x.listing.id}`)} right={<Badge label={x.reply ? 'Replied' : 'Sent'} tone={x.reply ? 'gain' : 'neutral'} />} />)}
        </Card>
      ) : null}
    </Screen>
  );
}
