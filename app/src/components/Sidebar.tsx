import { router, usePathname } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SERVICES } from '../lib/services';
import { c, r, sp } from '../theme';

const MAIN: [string, string][] = [['Home', '/'], ['Portfolio', '/portfolio'], ['Profile', '/profile'], ['Discover', '/discover'], ['Notifications', '/notifications']];

/** Desktop sidebar (wide screens on the website): the three main pages, then every section, each folding open. */
export function Sidebar() {
  const path = usePathname();
  const [open, setOpen] = useState<Record<string, boolean>>({ Finance: true });
  const item = (label: string, href: string, indent = false) => {
    const main = MAIN.some(([, h]) => h === href);
    const on = indent && main ? false : href === '/' ? path === '/' : path === href || path.startsWith(href + '/');
    return (
      <Pressable key={label + href} onPress={() => router.navigate(href as never)} accessibilityRole="link" accessibilityState={{ selected: on }}
        style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({ minHeight: 34, justifyContent: 'center', paddingLeft: indent ? sp.xl : sp.md, paddingRight: sp.md, borderRadius: r.sm,
          backgroundColor: on ? c.active : pressed || hovered ? c.elevated : 'transparent' })}>
        <Text numberOfLines={1} style={{ color: on ? c.ink : c.muted, fontSize: 13.5, fontWeight: on ? '700' : '500' }}>{label}</Text>
      </Pressable>
    );
  };
  return (
    <View style={{ width: 236, backgroundColor: c.midnight, borderRightWidth: 1, borderRightColor: c.lineSubtle }}>
      <ScrollView contentContainerStyle={{ padding: sp.md, gap: 2, paddingTop: 72 }}>
        {MAIN.map(([l, h]) => item(l, h))}
        <View style={{ height: 1, backgroundColor: c.lineSubtle, marginVertical: sp.md }} />
        {SERVICES.filter((g) => g.title !== 'Personal').map((g) => (
          <View key={g.title} style={{ gap: 2 }}>
            <Pressable onPress={() => setOpen((o) => ({ ...o, [g.title]: !o[g.title] }))} accessibilityRole="button" accessibilityState={{ expanded: !!open[g.title] }}
              style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32, paddingHorizontal: sp.md }}>
              <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1 }}>{g.title.toUpperCase()}</Text>
              <Text style={{ color: c.faint, fontSize: 12 }}>{open[g.title] ? '−' : '+'}</Text>
            </Pressable>
            {open[g.title] ? g.items.map((it) => item(it.label, String(it.href), true)) : null}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
