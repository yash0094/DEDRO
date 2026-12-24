import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  View, useWindowDimensions, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeNavScroll } from '../lib/navbar';
import { motion } from '../lib/prefs';
import { tick } from '../lib/haptics';
import { accents, bp, c, MAX_W, NAV_CLEARANCE, num, r, s, sp } from '../theme';
import { onAccent, screenBg } from '../lib/modeColours';
import { Glyph, iconMatch } from './icons';

/*
 * DEDRO design system. Every screen builds from these pieces so the whole app looks the same:
 * Screen, PageTitle, SectionHeader, Card, StatTile, ListRow, Button, Field, Chip, Segmented, Badge, Empty, Loading, ErrorText, Notice.
 */

/** Scrollable page: safe areas, keyboard, floating nav, and a centred column on wide screens. */
export function Screen({ children, withNav = true, header }: { children: ReactNode; withNav?: boolean; header?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const navScroll = useMemo(() => makeNavScroll(), []);
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: motion.reduced ? 0 : 220, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start();
  }, [enter]);
  const pad = width >= bp.desktop ? sp.xxl : width >= bp.tablet ? sp.xl : sp.lg;
  return (
    <Animated.View style={{ flex: 1, backgroundColor: screenBg, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingTop: insets.top, backgroundColor: c.midnight }}>{header}</View>
        <ScrollView
          {...(withNav ? navScroll : {})}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: pad, paddingBottom: (withNav ? NAV_CLEARANCE : s(8)) + insets.bottom, gap: sp.lg, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

/** Big page heading with optional badge, subtitle and actions underneath. */
export function PageTitle({ title, badge, subtitle, children, icon }: { title: string; badge?: string; subtitle?: string; children?: ReactNode; icon?: string | false }) {
  const ic = icon === false ? null : icon ?? iconMatch(title);
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        {ic ? <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name={ic} size={21} color={c.amethystBright} /></View> : null}
        <Text style={[st.pageTitle, { flexShrink: 1 }]}>{title}</Text>
        {badge ? <Badge label={badge} /> : null}
      </View>
      {subtitle ? <Text style={{ color: c.muted, fontSize: 13.5, lineHeight: 19 }}>{subtitle}</Text> : null}
      {children ? <View style={{ flexDirection: 'row', gap: sp.sm, marginTop: sp.sm, flexWrap: 'wrap' }}>{children}</View> : null}
    </View>
  );
}

/** Card heading row: title on the left, optional text link on the right. */
export function SectionHeader({ title, caption, action, onAction }: { title: string; caption?: string; action?: string; onAction?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: sp.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={st.h2}>{title}</Text>
        {caption ? <Text style={{ color: c.faint, fontSize: 12 }}>{caption}</Text> : null}
      </View>
      {action && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button"><Text style={[st.link, { color: c.amethystBright }]}>{action}</Text></Pressable>
      ) : null}
    </View>
  );
}

type Kind = 'primary' | 'secondary' | 'ghost' | 'danger' | 'light';
export function Button({ title, onPress, kind = 'primary', busy, disabled, style, size = 'md' }: {
  title: string; onPress: () => void; kind?: Kind; busy?: boolean; disabled?: boolean; style?: ViewStyle; size?: 'sm' | 'md';
}) {
  const k = kind === 'ghost' ? 'secondary' : kind;
  // Ignore a second tap within 700 ms, so a fast double tap cannot run an action (a payment, a booking) twice.
  const last = useRef(0);
  const press = () => { const t = Date.now(); if (t - last.current < 700) return; last.current = t; if (k === 'primary') tick(); onPress(); };
  const bg = k === 'primary' ? c.amethyst : k === 'light' ? '#FFFFFF' : k === 'danger' ? 'rgba(255,122,122,0.10)' : c.surface2;
  const border = k === 'primary' ? c.amethyst : k === 'light' ? '#FFFFFF' : k === 'danger' ? 'rgba(255,122,122,0.5)' : c.line;
  const fg = k === 'primary' ? onAccent : k === 'light' ? '#050812' : k === 'danger' ? c.loss : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      aria-disabled={!!(disabled || busy)} aria-busy={!!busy}
      {...({ dataSet: { dedroGlow: k === 'primary' && !disabled && !busy ? '1' : '0' } } as object)}
      onPress={press}
      disabled={disabled || busy}
      style={(state) => {
        const { pressed } = state; const hovered = (state as { hovered?: boolean }).hovered && !disabled && !busy;
        return [st.btn, size === 'sm' && { minHeight: 36, paddingHorizontal: sp.md }, { backgroundColor: bg, borderColor: hovered && k !== 'primary' ? c.lineStrong : border, opacity: disabled ? 0.45 : pressed ? 0.85 : hovered ? 0.94 : 1, transform: [{ scale: pressed && !motion.reduced ? 0.98 : 1 }] }, style];
      }}
    >
      {busy ? <ActivityIndicator color={fg} /> : <Text style={[st.btnText, size === 'sm' && { fontSize: 13.5 }, { color: fg }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput placeholderTextColor={c.faint} accessibilityLabel={label} style={[st.input, props.multiline && { minHeight: 100, textAlignVertical: 'top', paddingTop: 12 }]} {...props} />
      {hint ? <Text style={st.hint}>{hint}</Text> : null}
    </View>
  );
}

/** Marks an element for the website's effects (lib/webPolish.ts). Phones ignore it. */
export const mark = (dataSet: Record<string, string>) => ({ dataSet }) as object;

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View {...mark({ dedroCard: '1' })} style={[st.card, style]}>{children}</View>;
}

/** Small labelled number: label, big value, optional change line in green or red. */
export function StatTile({ label, value, sub, tone, onPress, style, loading, count, format, accent }: {
  accent?: string; label: string; value: string; sub?: string; tone?: 'gain' | 'loss'; onPress?: () => void; style?: ViewStyle;
  loading?: boolean; count?: number; format?: (n: number) => string;
}) {
  // each tile gets its own colour (from its label), so a row of tiles is not one flat blue
  const tint = accent ?? accents[[...label].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7) % accents.length];
  const valueStyle = [{ color: c.ink, fontSize: 20, fontWeight: '800' as const, letterSpacing: -0.3 }, num as TextStyle];
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: tint }} />
        <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', flexShrink: 1 }} numberOfLines={1}>{label}</Text>
      </View>
      {loading ? <Shimmer width={90} height={22} /> : count !== undefined && format
        ? <CountUp to={count} format={format} style={valueStyle} />
        : <Text style={valueStyle} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>}
      {sub ? <Text style={[{ color: tone === 'gain' ? c.gain : tone === 'loss' ? c.loss : c.faint, fontSize: 11.5 }, num as TextStyle]} numberOfLines={1}>{sub}</Text> : null}
    </>
  );
  const base: ViewStyle = { flex: 1, minWidth: 140, backgroundColor: c.surface, borderRadius: r.md, padding: sp.md + 2, gap: 6 };
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="button" {...mark({ dedroCard: '1', dedroLift: '1' })} style={(s0) => [base, ((s0 as { hovered?: boolean }).hovered || s0.pressed) && { backgroundColor: c.elevated }, style]}>{body}</Pressable>
    : <View {...mark({ dedroCard: '1' })} style={[base, style]}>{body}</View>;
}

/** Number that counts up to its value (skipped when Reduce motion is on). */
export function CountUp({ to, format, style, ms = 650 }: { to: number; format: (n: number) => string; style?: TextStyle | TextStyle[]; ms?: number }) {
  const [n, setN] = useState(motion.reduced ? to : 0);
  const from = useRef(0);
  useEffect(() => {
    if (motion.reduced) { setN(to); from.current = to; return; }
    const start = Date.now(), a = from.current;
    let raf = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / ms), e = 1 - Math.pow(1 - t, 3);
      setN(a + (to - a) * e);
      if (t < 1) raf = requestAnimationFrame(tick); else from.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return <Text style={style} numberOfLines={1} adjustsFontSizeToFit>{format(n)}</Text>;
}

/** Soft pulsing grey bar, shown while something loads. */
export function Shimmer({ width, height = 12, radius = 6 }: { width: number | `${number}%`; height?: number; radius?: number }) {
  const o = useRef(new Animated.Value(0.45)).current;
  useEffect(() => {
    if (motion.reduced) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(o, { toValue: 0.9, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(o, { toValue: 0.45, duration: 650, useNativeDriver: Platform.OS !== 'web' }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [o]);
  return <Animated.View {...mark({ dedroShimmer: '1' })} style={{ width, height, borderRadius: radius, backgroundColor: c.active, opacity: o }} />;
}

/** A card with a heading that can fold away. Remembers its state while the app is open. */
const folded: Record<string, boolean> = {};
export function Panel({ id, title, caption, action, onAction, children, startFolded = false }: {
  id: string; title: string; caption?: string; action?: string; onAction?: () => void; children: ReactNode; startFolded?: boolean;
}) {
  const [shut, setShut] = useState(folded[id] ?? startFolded);
  const flip = () => { folded[id] = !shut; setShut(!shut); };
  return (
    <View {...mark({ dedroCard: '1' })} style={[st.card, { gap: 0 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md }}>
        <Pressable onPress={flip} accessibilityRole="button" aria-expanded={!shut} accessibilityLabel={`${title}, ${shut ? 'show' : 'hide'}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
          <View style={{ transform: [{ rotate: shut ? '-90deg' : '0deg' }] }}><Glyph name="chevron" size={16} color={c.faint} sw={2} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={st.h2}>{title}</Text>
            {caption && !shut ? <Text style={{ color: c.faint, fontSize: 12 }}>{caption}</Text> : null}
          </View>
        </Pressable>
        {action && onAction && !shut ? <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button"><Text style={[st.link, { color: c.amethystBright }]}>{action}</Text></Pressable> : null}
      </View>
      {shut ? null : <View style={{ marginTop: sp.sm }}>{children}</View>}
    </View>
  );
}

/** One row of a list: leading initials or icon, title, subtitle, trailing value. Divider above all but the first. */
export function ListRow({ title, subtitle, value, tone, lead, icon, onPress, first, right }: {
  title: string; subtitle?: string; value?: string; tone?: 'gain' | 'loss'; lead?: string; icon?: string; onPress?: () => void; first?: boolean; right?: ReactNode;
}) {
  const body = (
    <>
      {icon ? (
        <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
          <Glyph name={icon} size={18} color={c.amethystBright} />
        </View>
      ) : null}
      {lead !== undefined ? (
        <View style={{ width: 36, height: 36, borderRadius: r.sm, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: c.ice, fontWeight: '700', fontSize: 13 }}>{lead.slice(0, 2).toUpperCase()}</Text>
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.ink, fontWeight: '600', fontSize: 14.5 }} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={{ color: c.faint, fontSize: 12.5 }} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={[{ color: tone === 'gain' ? c.gain : tone === 'loss' ? c.loss : c.ink, fontWeight: '700', fontSize: 14 }, num as TextStyle]}>{value}</Text> : null}
      {right}
      {onPress && !right ? <View style={{ transform: [{ rotate: '-90deg' }] }}><Glyph name="chevron" size={15} color={c.faint} sw={2} /></View> : null}
    </>
  );
  const base: ViewStyle = { flexDirection: 'row', alignItems: 'center', gap: sp.md, paddingVertical: sp.md, borderTopWidth: 0, borderTopColor: c.lineSubtle, minHeight: 52 };
  return onPress
    ? <Pressable onPress={onPress} accessibilityRole="button" style={(s0) => [base, s0.pressed && { opacity: 0.7 }, (s0 as { hovered?: boolean }).hovered && { backgroundColor: 'rgba(255,255,255,0.02)' }]}>{body}</Pressable>
    : <View style={base}>{body}</View>;
}

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'blue' | 'gain' | 'loss' | 'caution' }) {
  const col = { neutral: c.muted, blue: c.ice, gain: c.gain, loss: c.loss, caution: c.caution }[tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: r.xs, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, paddingHorizontal: 7, paddingVertical: 2 }}>
      {tone !== 'neutral' ? <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: col }} /> : null}
      <Text style={{ color: col, fontSize: 11, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

/** Tabs that switch a view in place (Overview / Wallet / Investments). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 4, padding: 3, backgroundColor: c.input, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle }} style={{ flexGrow: 0, alignSelf: 'flex-start', maxWidth: '100%' }}>
      {options.map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="tab" aria-selected={value === k}
          style={{ paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', borderRadius: r.sm, backgroundColor: value === k ? c.active : 'transparent' }}>
          <Text style={{ color: value === k ? c.ink : c.faint, fontWeight: '700', fontSize: 13 }}>{l}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function Empty({ title, body, action, icon = 'inbox' }: { title: string; body: string; action?: ReactNode; icon?: string }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: sp.xxl, gap: sp.sm }}>
      <View {...mark({ dedroHalo: '1' })} style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center', marginBottom: 4 }}>
        <Glyph name={icon} size={24} color={c.amethystBright} />
      </View>
      <Text style={{ color: c.ink, fontSize: 15.5, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: c.muted, textAlign: 'center', lineHeight: 19, maxWidth: 420 }}>{body}</Text>
      {action}
    </Card>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }} {...({ 'aria-pressed': !!active } as object)} style={[st.chip, active && { backgroundColor: c.active, borderColor: c.amethyst }]}>
      <Text style={{ color: active ? c.ink : c.muted, fontWeight: '600', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

/** Thin labelled strip: tells people something is simulated, a demo, or needs attention. */
export function Notice({ text, tone = 'neutral' }: { text: string; tone?: 'neutral' | 'caution' }) {
  return (
    <View style={{ flexDirection: 'row', gap: sp.sm, alignItems: 'flex-start', borderRadius: r.sm, borderWidth: 0, borderColor: tone === 'caution' ? 'rgba(214,184,106,0.35)' : c.lineSubtle, backgroundColor: c.input, padding: sp.md }}>
      <Glyph name="info" size={15} color={tone === 'caution' ? c.caution : c.faint} />
      <Text style={{ color: c.faint, fontSize: 12, lineHeight: 17, flex: 1 }}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return <ActivityIndicator color={c.amethystBright} style={{ marginTop: s(10) }} accessibilityLabel="Loading" />;
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? (
    <View accessibilityRole="alert" {...mark({ dedroAlert: '1' })} style={{ borderRadius: r.sm, borderWidth: 0, borderColor: 'rgba(255,122,122,0.4)', backgroundColor: 'rgba(255,122,122,0.07)', padding: sp.md }}>
      <Text style={{ color: c.loss, lineHeight: 19 }}>{text}</Text>
    </View>
  ) : null;
}

export const st = StyleSheet.create({
  btn: { minHeight: 44, borderRadius: r.sm + 2, borderWidth: 0, alignItems: 'center', justifyContent: 'center', paddingHorizontal: sp.lg + 2 },
  btnText: { color: c.ink, fontWeight: '700', fontSize: 14.5, letterSpacing: -0.2 },
  label: { color: c.muted, fontSize: 12.5, fontWeight: '600' },
  hint: { color: c.faint, fontSize: 11.5 },
  input: { minHeight: 46, borderRadius: r.sm + 2, borderWidth: 0, borderColor: c.line, backgroundColor: c.input, color: c.ink, paddingHorizontal: sp.md + 2, fontSize: 15 },
  card: { backgroundColor: c.surface, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, padding: sp.lg, gap: sp.md },
  chip: { paddingHorizontal: sp.md + 2, minHeight: 34, justifyContent: 'center', borderRadius: r.pill, borderWidth: 0, borderColor: c.line, backgroundColor: c.surface },
  h2: { color: c.ink, fontSize: 15.5, lineHeight: 21, fontWeight: '700', letterSpacing: -0.1 },
  pageTitle: { color: c.ink, fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4 },
  link: { color: c.amethystBright, fontWeight: '600', fontSize: 13.5 },
});

/** A small label for every screen that shows or moves rupees: nothing in DEDRO is real money yet. */
export function DemoMoney({ compact }: { compact?: boolean }) {
  return (
    <View accessibilityLabel="Demo money, not real" style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(214,184,106,0.5)', backgroundColor: 'rgba(214,184,106,0.10)', paddingHorizontal: 10, paddingVertical: compact ? 3 : 5 }}>
      <Text style={{ color: c.caution, fontSize: compact ? 11 : 12, fontWeight: '800', letterSpacing: 0.6 }}>DEMO MONEY</Text>
      {compact ? null : <Text style={{ color: c.caution, fontSize: 12 }}>Not real rupees</Text>}
    </View>
  );
}
