import { useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Chip, ErrorText, Field, Screen } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

const TEMPLATES = [
  { id: 'offer', label: 'Offer / sale' },
  { id: 'hiring', label: 'We are hiring' },
  { id: 'opening', label: 'Grand opening' },
  { id: 'event', label: 'Event' },
  { id: 'pitch', label: 'Startup' },
];

/** AI Poster: pick a template, type a few words, get a poster. Premium, 10 a month. The server decides when it is switched on. */
export default function Poster() {
  const [template, setTemplate] = useState('offer');
  const [business, setBusiness] = useState('');
  const [headline, setHeadline] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [img, setImg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function make() {
    setBusy(true); setErr(null); setImg(null);
    const { data, error } = await supabase.functions.invoke('ai-poster', { body: { template, business, headline, details } });
    setBusy(false);
    if (error) return setErr('The poster maker could not be reached. Please try again later.');
    if (data?.error) {
      const why: Record<string, string> = {
        coming_soon: 'The AI Poster maker is coming soon with DEDRO Premium. Your text is saved here, so you can try again then.',
        sign_in_required: 'AI Poster needs a full account. Log out and use Continue with Google or email.',
        premium_required: 'AI Poster is a Premium feature.',
        monthly_limit: "You've used this month's 10 posters. They reset next month.",
        quota: 'The poster maker is busy right now. Please try again in a few minutes.',
        headline_required: 'Please type a headline.',
      };
      return setErr(why[data.error] ?? 'Something went wrong. Please try again.');
    }
    setImg(`data:${data.mime};base64,${data.image}`);
  }

  return (
    <Screen header={<Header variant="inner" title="AI Poster" crown />} withNav={false}>
      <Card>
        <Text style={{ color: c.ink, fontWeight: '700' }}>Make a poster in seconds</Text>
        <Text style={{ color: c.muted, lineHeight: 18.5 }}>Pick a style, type a few words, and DEDRO designs the poster. Premium members get 10 posters a month.</Text>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {TEMPLATES.map((t) => <Chip key={t.id} label={t.label} active={template === t.id} onPress={() => setTemplate(t.id)} />)}
      </View>
      <Field label="Business or event name (optional)" value={business} onChangeText={setBusiness} maxLength={60} />
      <Field label="Headline" value={headline} onChangeText={setHeadline} maxLength={80} placeholder="e.g. Flat 20% off this Diwali" />
      <Field label="Small line (optional)" value={details} onChangeText={setDetails} maxLength={160} placeholder="e.g. Bannerghatta Road · Mon to Sat, 9 to 8" />
      <ErrorText text={err} />
      <Button title="Create poster" onPress={make} busy={busy} disabled={!headline.trim()} />
      {img ? <Image source={{ uri: img }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: 14 }} resizeMode="contain" /> : null}
    </Screen>
  );
}
