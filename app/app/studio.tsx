import { useState } from 'react';
import { Image, Platform, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { Header } from '../src/components/Header';
import { Pills } from '../src/components/kit';
import { Badge, Button, Card, ErrorText, Field, Notice, PageTitle, Screen, SectionHeader, Segmented } from '../src/components/ui';
import { brandKit, cardSvg, kitCss, logoSvg } from '../src/lib/brand';
import { download } from '../src/lib/download';
import { supabase } from '../src/lib/supabase';
import { c, r, sp } from '../src/theme';

const POSTER_ERR: Record<string, string> = { coming_soon: 'AI posters are switched off on the server for now (image generation costs money). Use cards below.', sign_in_required: 'AI posters need an account.', monthly_limit: 'You have made 10 posters this month.', headline_required: 'Add a headline.', quota: 'The free AI limit is used up for now.', not_configured: 'AI posters are not set up on the server.' };

/** Studio: brand kit, logo concepts, social and hiring cards (made on the device), and AI posters (server, when switched on). */
export default function Studio() {
  const [tab, setTab] = useState<'brand' | 'cards' | 'poster'>('brand');
  const [name, setName] = useState('Orbit Mobility');
  const [hue, setHue] = useState<number | null>(null);
  const kit = brandKit(name, hue ?? undefined);
  const [kind, setKind] = useState<'social' | 'hiring' | 'event'>('social');
  const [title, setTitle] = useState('Our first 2 MWh pilot is live');
  const [sub, setSub] = useState('Read the update on DEDRO');
  const [tpl, setTpl] = useState('offer');
  const [headline, setHeadline] = useState('');
  const [details, setDetails] = useState('');
  const [img, setImg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = (file: string, svg: string) => download(file, svg, 'image/svg+xml');
  async function poster() {
    setBusy(true); setErr(null); setImg(null);
    const { data, error } = await supabase.functions.invoke('ai-poster', { body: { template: tpl, business: name, headline, details } });
    setBusy(false);
    if (error) return setErr('The poster service could not be reached.');
    if (data?.error) return setErr(POSTER_ERR[data.error] ?? 'Something went wrong.');
    setImg(`data:${data.mime};base64,${data.image}`);
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Studio" subtitle="Brand kits, logos, cards and posters." />
      <Field label="Brand or company name" value={name} onChangeText={setName} maxLength={40} />
      <Segmented value={tab} onChange={setTab} options={[['brand', 'Brand kit'], ['cards', 'Cards'], ['poster', 'AI poster']]} />
      {tab === 'brand' ? (
        <>
          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Palette" caption={`Headings ${kit.heading} · body ${kit.body}`} action="New colours" onAction={() => setHue(Math.floor(Math.random() * 360))} />
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              {(['primary', 'secondary', 'accent', 'dark', 'light'] as const).map((k) => (
                <View key={k} style={{ flex: 1, gap: 4 }}><View style={{ height: 56, borderRadius: r.sm, backgroundColor: kit[k], borderWidth: 1, borderColor: c.line }} /><Text style={{ color: c.faint, fontSize: 10.5 }}>{k}</Text><Text style={{ color: c.muted, fontSize: 10.5 }} selectable>{kit[k]}</Text></View>
              ))}
            </View>
            <Button title="Export CSS variables" kind="secondary" size="sm" onPress={() => download(`${name || 'brand'}-kit.css`, kitCss(kit), 'text/css')} />
          </Card>
          <Card style={{ gap: sp.md }}>
            <SectionHeader title="Logo concepts" caption="Tap Download for an SVG" />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
              {([0, 1, 2] as const).map((v) => (
                <View key={v} style={{ flexBasis: v === 2 ? '100%' : 140, flexGrow: 1, gap: 6, alignItems: 'center' }}>
                  <SvgXml xml={logoSvg(kit, v)} width="100%" height={v === 2 ? 90 : 130} />
                  <Text onPress={() => save(`${name}-logo-${v + 1}.svg`, logoSvg(kit, v))} style={{ color: c.amethystBright, fontWeight: '700' }}>Download SVG</Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      ) : null}
      {tab === 'cards' ? (
        <Card style={{ gap: sp.md }}>
          <Pills value={kind} onChange={setKind} options={[['social', 'Social card'], ['hiring', 'Hiring card'], ['event', 'Event card']]} />
          <Field label="Headline" value={title} onChangeText={setTitle} maxLength={48} />
          <Field label="Line underneath" value={sub} onChangeText={setSub} maxLength={80} />
          <View style={{ alignItems: 'center' }}><SvgXml xml={cardSvg(kit, title, sub, kind).replace(/<foreignObject[\s\S]*<\/foreignObject>/, `<text x="90" y="420" font-size="88" font-weight="800" fill="${kit.light}">${title.slice(0, 22).replace(/[<&>"]/g, '')}</text>`)} width={300} height={300} /></View>
          <Button title="Download SVG (1080 × 1080)" kind="secondary" onPress={() => save(`${name}-${kind}-card.svg`, cardSvg(kit, title, sub, kind))} />
          <Text style={{ color: c.faint, fontSize: 12 }}>{Platform.OS === 'web' ? 'Open the SVG in a browser or design tool to save it as PNG.' : 'On phones the SVG text opens in the share sheet.'}</Text>
        </Card>
      ) : null}
      {tab === 'poster' ? (
        <Card style={{ gap: sp.md }}>
          <Badge label="Uses Gemini image generation · 10 a month" tone="blue" />
          <Pills value={tpl} onChange={setTpl} options={[['offer', 'Offer or sale'], ['hiring', 'Hiring'], ['opening', 'Grand opening'], ['event', 'Event'], ['pitch', 'Startup']]} />
          <Field label="Headline" value={headline} onChangeText={setHeadline} maxLength={80} />
          <Field label="Details (optional)" value={details} onChangeText={setDetails} maxLength={160} />
          <ErrorText text={err} />
          <Button title="Create poster" busy={busy} disabled={!headline.trim()} onPress={poster} />
          {img ? <Image source={{ uri: img }} style={{ width: '100%', aspectRatio: 4 / 5, borderRadius: r.md }} resizeMode="contain" /> : null}
        </Card>
      ) : null}
      <Notice text="Brand kits, logos and cards are made on your device. Only AI posters are sent to the server." />
    </Screen>
  );
}
