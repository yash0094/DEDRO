import { createElement, type ReactNode } from 'react';
import { Platform, Text, View } from 'react-native';
import { c } from '../theme';
import { Glyph } from './icons';

/** The six DEDRO action words and the outline icon each one uses. */
export const ACTION = {
  appreciate: ['heart', 'Appreciate'],
  discuss: ['chat', 'Discuss'],
  circulate: ['send', 'Circulate'],
  bookmark: ['bookmark', 'Bookmark'],
  reach: ['eye', 'Reach'],
  amplify: ['repeat', 'Amplify'],
} as const;
export type ActionKey = keyof typeof ACTION;

/** Hover tooltip on the web (a native title), nothing extra on phones. */
export function Tip({ label, children }: { label: string; children: ReactNode }) {
  if (Platform.OS !== 'web') return <>{children}</>;
  return createElement('span', { title: label, style: { display: 'flex' } }, children);
}

/** Icon-only action: silver when off, electric cyan when on. Optional count beside it. */
export function ActionIcon({ k, on, size = 20, n, color }: { k: ActionKey; on?: boolean; size?: number; n?: number | string; color?: string }) {
  const [name, label] = ACTION[k];
  const col = on ? c.amethystBright : color ?? c.muted;
  return (
    <Tip label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        <Glyph name={name} size={size} color={col} />
        {n != null && n !== '' ? <Text style={{ color: col, fontSize: 12.5, fontWeight: '700' }}>{n}</Text> : null}
      </View>
    </Tip>
  );
}
