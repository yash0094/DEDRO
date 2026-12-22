import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, ListRow, Notice, PageTitle, Screen } from '../src/components/ui';
import { motion, setReduceMotion } from '../src/lib/prefs';
import { isVoiceOn, setVoiceOn } from '../src/lib/voice';
import { c, sp } from '../src/theme';

/** Appearance: theme, motion and sound. Saved on this device only. */
export default function Appearance() {
  const [reduce, setReduce] = useState(motion.reduced);
  const [sound, setSound] = useState(true);
  useEffect(() => { isVoiceOn().then(setSound); }, []);
  const toggle = (value: boolean, onChange: (v: boolean) => void, label: string) => (
    <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: c.amethyst, false: c.line }} />
  );
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Appearance" subtitle="How DEDRO looks, moves and sounds on this device." />
      <Card style={{ gap: 0 }}>
        <ListRow first title="Theme" subtitle="DEDRO dark. A light theme is planned." right={<Text style={{ color: c.muted, fontWeight: '600' }}>Dark</Text>} />
        <ListRow title="Reduce motion" subtitle="Turns off page slides, the opening animation and number count-ups." right={toggle(reduce, (v) => { setReduce(v); setReduceMotion(v); }, 'Reduce motion')} />
        <ListRow title="Intro sound" subtitle="Coin and bell chime (website) or voice (phone) after you tap to enter." right={toggle(sound, (v) => { setSound(v); setVoiceOn(v); }, 'Intro sound')} />
      </Card>
      <Card style={{ gap: 0 }}>
        <ListRow first title="Appearance & Themes" subtitle="15 Living Universe themes, one choice for each mode." onPress={() => router.push('/universes')} />
      </Card>
      <View style={{ height: sp.xs }} />
      <Notice text="These settings stay on this device and are not sent to DEDRO." />
    </Screen>
  );
}
