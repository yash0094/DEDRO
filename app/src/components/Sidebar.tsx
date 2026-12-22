import { router, useGlobalSearchParams, usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { findCurrent, NAV } from '../lib/nav';
import { useMode, useNav } from '../lib/mode';
import { TABS, tabPath } from '../lib/tabs';
import { c, r, sp } from '../theme';
import { Glyph, iconFor } from './icons';


/** Desktop sidebar (wide screens on the website): the three main pages, then every section, each folding open. */
export function Sidebar() {
  const path = usePathname();
  const SERVICES = useNav();
  const mode = useMode();
  // the four tabs of the open environment, then support
  const MAIN: [string, string][] = [...TABS[mode].map(([route, label]) => [label, tabPath(route)] as [string, string]), ['Contact support', '/support']];
  const gp = useGlobalSearchParams();
  const cur = findCurrent(path, gp, SERVICES) ?? findCurrent(path, gp, NAV);
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const isOpen = (t: string) => open[t] ?? cur?.group.title === t;
  const item = (label: string, href: string, indent = false, group = '') => {
    const on = indent ? cur?.item.href === href : href === '/' ? path === '/' : path === href;
    return (
      <Pressable key={label + href} onPress={() => router.push(href as never)} accessibilityRole="link" accessibilityState={{ selected: on }} {...({ 'aria-current': on ? 'page' : undefined } as object)}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: indent ? sp.lg : sp.md, paddingRight: sp.md, borderRadius: r.sm,
          backgroundColor: on ? c.active : pressed || hovered ? c.elevated : 'transparent' })}>
        <Glyph name={iconFor(label, group)} size={17} color={on ? c.amethystBright : c.faint} />
        <Text numberOfLines={1} style={{ color: on ? c.ink : c.muted, fontSize: 13.5, fontWeight: on ? '700' : '500', flexShrink: 1 }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ width: 236, backgroundColor: c.midnight, borderRightWidth: 0, borderRightColor: c.lineSubtle }}>
      <ScrollView contentContainerStyle={{ padding: sp.md, gap: 2, paddingTop: 72 }}>
        {MAIN.map(([l, h]) => item(l, h))}
        <View style={{ height: sp.md }} />
        {SERVICES.filter((g) => g.title !== 'Essentials').map((g) => (
          <View key={g.title} style={{ gap: 2 }}>
            <Pressable onPress={() => setOpen((o) => ({ ...o, [g.title]: !isOpen(g.title) }))} accessibilityRole="button" aria-expanded={isOpen(g.title)}
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32, paddingHorizontal: sp.md }}>
              <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>{g.title.toUpperCase()}</Text>
              <Text style={{ color: c.faint, fontSize: 12 }}>{isOpen(g.title) ? '−' : '+'}</Text>
            </Pressable>
            {isOpen(g.title) ? g.items.map((it) => item(it.label, String(it.href), true, g.title)) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
