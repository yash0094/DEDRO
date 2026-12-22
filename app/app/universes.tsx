import { useState } from 'react';
import { Platform, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Header } from '../src/components/Header';
import { Pills, Sheet } from '../src/components/kit';
import { Button, Card, Notice, PageTitle, Screen } from '../src/components/ui';
import { UniversePreview } from '../src/components/UniversePreview';
import { modeLabel, useMode } from '../src/lib/mode';
import { applyUniverse, restoreUniverse, setEffectsLevel, useUniversePrefs } from '../src/lib/universeBoot';
import { universeById, UNIVERSES, type Effect, type Level, type ModeKey, type Universe } from '../src/lib/universes';
import { c, r, sp } from '../src/theme';

const MODE_KEYS: ModeKey[] = ['user', 'investor', 'founder'];
const WORDS: Record<Effect, string> = {
  aurora: 'northern lights', stars: 'twinkling stars', clusters: 'star clusters', constellation: 'constellations', orbits: 'orbits', nebula: 'nebula clouds',
  particles: 'rising particles', fireflies: 'fireflies', field: 'energy lines', sweep: 'metallic reflection', grid: 'precision grid', crystals: 'ice crystals',
  pulses: 'light pulses', bokeh: 'soft glows', sun: 'solar light',
};
const LEVELS: [Level, string][] = [['full', 'Full'], ['reduced', 'Reduced'], ['static', 'Still']];

/** A small piece of the app drawn in a universe's own colours. */
function Sample({ x }: { x: Universe }) {
  return (
    <View style={{ backgroundColor: x.surface, borderRadius: r.md, padding: sp.md, gap: sp.sm }}>
      <Text style={{ color: '#F5F6F8', fontWeight: '800' }}>Sample card</Text>
      <Text style={{ color: x.muted, fontSize: 12.5 }}>Secondary text <Text style={{ color: x.faint }}>and small print</Text></Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 40 }}>
        {[26, 34, 18, 40, 30, 22].map((h, i) => <View key={i} style={{ flex: 1, height: h, borderRadius: 3, backgroundColor: x.charts[i] }} />)}
      </View>
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <View style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: r.sm, backgroundColor: x.accent }}><Text style={{ color: x.onAccent, fontWeight: '800', fontSize: 12.5 }}>Button</Text></View>
        <View style={{ paddingVertical: 8, paddingHorizontal: 14, borderRadius: r.sm, backgroundColor: x.surface2 }}><Text style={{ color: x.bright, fontWeight: '800', fontSize: 12.5 }}>Link</Text></View>
      </View>
    </View>
  );
}

/** Appearance & Themes: the Living Universe gallery. Looks only: nothing here changes what you can do or see. */
export default function Universes() {
  const prefs = useUniversePrefs();
  const current = useMode();
  const [mode, setMode] = useState<ModeKey>(current);
  const [open, setOpen] = useState<Universe | null>(null);
  const [other, setOther] = useState<string | null>(null);
  const { width } = useWindowDimensions();
  const chosen = universeById(prefs.byMode[mode]);
  const against = universeById(other);
  const name = (m: ModeKey) => universeById(prefs.byMode[m])?.name ?? 'DEDRO default';
  const half = width >= 700;

  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Appearance & Themes" icon="spark" subtitle="Fifteen universes. Each mode keeps its own choice." />
      {Platform.OS !== 'web' ? <Notice text="Themes are on the DEDRO website for now." /> : (
        <>
          <Card style={{ gap: sp.sm }}>
            <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '700' }}>Choosing for</Text>
            <Pills value={mode} onChange={(v) => setMode(v as ModeKey)} options={MODE_KEYS.map((m) => [m, modeLabel(m)] as [string, string])} />
            <Text style={{ color: c.ink }}>{modeLabel(mode)} uses <Text style={{ fontWeight: '800' }}>{name(mode)}</Text>.</Text>
            <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '700' }}>Effects</Text>
            <Pills value={prefs.level} onChange={(v) => setEffectsLevel(v as Level)} options={LEVELS} />
            <Text style={{ color: c.faint, fontSize: 11.5 }}>Effects also stop when you turn on Reduce motion, and slow down on devices that struggle.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
              {chosen ? <Button title="Use DEDRO default" kind="secondary" size="sm" onPress={() => applyUniverse([mode], null)} /> : null}
              {prefs.previous ? <Button title="Restore previous" kind="secondary" size="sm" onPress={restoreUniverse} /> : null}
            </View>
          </Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
            {UNIVERSES.map((x) => (
              <Pressable key={x.id} onPress={() => { setOpen(x); setOther(null); }} accessibilityRole="button" accessibilityLabel={`${x.name}, ${x.tag}. Preview`}
                style={{ flexBasis: 160, flexGrow: 1, borderRadius: r.md, padding: 8, gap: 6, backgroundColor: chosen?.id === x.id ? c.active : c.surface }}>
                <UniversePreview universe={x} height={88} />
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: x.accent }} />
                  <Text style={{ color: c.ink, fontWeight: '800', flex: 1 }} numberOfLines={1}>{x.name}{chosen?.id === x.id ? ' ✓' : ''}</Text>
                </View>
                <Text style={{ color: c.faint, fontSize: 11.5 }} numberOfLines={1}>{x.tag}</Text>
              </Pressable>
            ))}
          </View>
          <Notice text="Your choice is saved on this device and, when you are signed in, with your account so your other devices match." />
        </>
      )}
      <Sheet open={!!open} onClose={() => setOpen(null)} title={open?.name ?? ''} subtitle={open?.tag}>
        {open ? (
          <>
            <View style={{ flexDirection: half && against ? 'row' : 'column', gap: sp.md }}>
              {[open, ...(against ? [against] : [])].map((x) => (
                <View key={x.id} style={{ flex: half && against ? 1 : undefined, gap: sp.sm }}>
                  {against ? <Text style={{ color: c.ink, fontWeight: '800' }}>{x.name}</Text> : null}
                  <UniversePreview universe={x} height={against ? 130 : 190} live />
                  <Text style={{ color: c.muted, fontSize: 13 }}>{x.about}</Text>
                  <Text style={{ color: c.faint, fontSize: 12 }}>Effects: {x.effects.map((e) => WORDS[e]).join(', ')}.</Text>
                  <Sample x={x} />
                </View>
              ))}
            </View>
            <Button title={`Apply to ${modeLabel(mode)}`} onPress={() => { applyUniverse([mode], open.id); setOpen(null); }} />
            <Button title="Apply to all three modes" kind="secondary" onPress={() => { applyUniverse(MODE_KEYS, open.id); setOpen(null); }} />
            <Text style={{ color: c.muted, fontSize: 12.5, fontWeight: '700' }}>Compare with</Text>
            <Pills value={other} onChange={(v) => setOther(v === other ? null : v)} options={UNIVERSES.filter((x) => x.id !== open.id).map((x) => [x.id, x.name] as [string, string])} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
