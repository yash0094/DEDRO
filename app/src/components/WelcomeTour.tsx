import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { DemoMoney } from './ui';
import { c, r, sp } from '../theme';
import { onAccent } from '../lib/modeColours';

const KEY = 'dedro.tour.v1';
const STEPS: [string, string, string][] = [
  ['1', 'Say hello', '/compose'],
  ['2', 'Find an event to join', '/events'],
  ['3', 'Open your demo wallet', '/portfolio?view=wallet'],
  ['4', 'Pitch an idea', '/idea/new'],
];

/** A short "first week" guide on Home. Only for people with an account made in the last 14 days; goes away for good with one tap. */
export function WelcomeTour() {
  const { profile, isGuest } = useAuth();
  const [state, setState] = useState<{ done: boolean; ticked: string[] } | null>(null);
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => setState(v ? JSON.parse(v) : { done: false, ticked: [] })).catch(() => setState({ done: true, ticked: [] }));
  }, []);
  const save = (s: { done: boolean; ticked: string[] }) => { setState(s); AsyncStorage.setItem(KEY, JSON.stringify(s)).catch(() => {}); };
  if (!state || state.done || isGuest || !profile) return null;
  if (Date.now() - new Date(profile.created_at).getTime() > 14 * 86400000) return null;
  return (
    <View style={{ backgroundColor: c.surface, borderRadius: r.md, padding: sp.lg, gap: sp.sm }} accessibilityLabel="Your first week">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
        <Text accessibilityRole="header" style={{ color: c.ink, fontSize: 16.5, fontWeight: '800', flex: 1 }}>Your first week</Text>
        <Text onPress={() => save({ ...state, done: true })} accessibilityRole="button" style={{ color: c.faint, fontSize: 13, fontWeight: '600' }}>Hide</Text>
      </View>
      <Text style={{ color: c.muted, fontSize: 13, lineHeight: 18 }}>Four small things to try. Tap one to open it.</Text>
      {STEPS.map(([id, label, href]) => {
        const on = state.ticked.includes(id);
        return (
          <Pressable key={id} accessibilityRole="button" accessibilityLabel={label}
            onPress={() => { if (!on) save({ ...state, ticked: [...state.ticked, id] }); router.push(href as never); }}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: r.sm, backgroundColor: pressed ? c.elevated : c.input })}>
            <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? c.gain : c.amethystBright, backgroundColor: on ? c.gain : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {on ? <Text style={{ color: onAccent, fontWeight: '900', fontSize: 13 }}>✓</Text> : null}
            </View>
            <Text style={{ color: c.ink, flex: 1, fontWeight: '600' }}>{label}</Text>
            <Text style={{ color: c.faint }}>›</Text>
          </Pressable>
        );
      })}
      <DemoMoney compact />
      {state.ticked.length === STEPS.length ? <Text onPress={() => save({ ...state, done: true })} style={{ color: c.amethystBright, fontWeight: '700' }}>All done. Hide this</Text> : null}
    </View>
  );
}
