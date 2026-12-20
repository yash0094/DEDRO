import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useRef } from 'react';
import { Pressable, ScrollView, Text } from 'react-native';
import { findCurrent, NAV } from '../lib/nav';
import { useNav } from '../lib/mode';
import { c, MAX_W, r, sp } from '../theme';

/** Under the app bar: the other pages of the section you are in, so you can move sideways without the menu. */
export function SectionTabs() {
  const path = usePathname();
  const params = useGlobalSearchParams();
  const mine = useNav();
  const cur = findCurrent(path, params, mine) ?? findCurrent(path, params, NAV);
  const ref = useRef<ScrollView>(null);
  if (!cur) return null;
  return (
    <ScrollView ref={ref} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 4, paddingHorizontal: sp.lg - 4, paddingBottom: sp.sm, alignItems: 'center', minWidth: '100%', maxWidth: MAX_W + 64, alignSelf: 'center' }}>
      <Text style={{ color: c.faint, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginRight: 6, marginLeft: 4 }}>{cur.group.title.toUpperCase()}</Text>
      {cur.group.items.map((it) => {
        const on = it === cur.item;
        return (
          <Pressable key={it.label} onLayout={on ? (e) => ref.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 90), animated: false }) : undefined} onPress={() => !on && router.replace(it.href)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ paddingHorizontal: 11, minHeight: 30, justifyContent: 'center', borderRadius: r.sm, backgroundColor: on ? c.active : 'transparent', borderWidth: 0, borderColor: on ? c.line : 'transparent' }}>
            <Text style={{ color: on ? c.ink : c.faint, fontSize: 12.5, fontWeight: on ? '700' : '600' }} numberOfLines={1}>{it.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
