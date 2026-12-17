import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator, Animated, Easing, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  View, type TextInputProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeNavScroll } from '../lib/navbar';
import { c, NAV_CLEARANCE, r, s } from '../theme';

/** Scrollable page that respects safe areas, the keyboard and the floating nav. */
export function Screen({ children, withNav = true, header }: { children: ReactNode; withNav?: boolean; header?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const navScroll = useMemo(() => makeNavScroll(), []);
  // Slide-in: the page glides in from the right and fades up when it opens.
  const enter = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(enter, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [enter]);
  return (
    <Animated.View style={{ flex: 1, backgroundColor: c.obsidian, opacity: enter, transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) }] }}>
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.obsidian }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top, backgroundColor: c.obsidian }}>{header}</View>
      <ScrollView
        {...(withNav ? navScroll : {})}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: s(4), paddingBottom: (withNav ? NAV_CLEARANCE : s(8)) + insets.bottom, gap: s(4) }}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
    </Animated.View>
  );
}

export function Button({ title, onPress, kind = 'primary', busy, disabled, style }: {
  title: string; onPress: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'light'; busy?: boolean; disabled?: boolean; style?: ViewStyle;
}) {
  const bg = kind === 'primary' ? c.amethyst : kind === 'light' ? '#FFFFFF' : 'transparent';
  const border = kind === 'danger' ? c.loss : kind === 'ghost' ? c.line : kind === 'light' ? '#FFFFFF' : c.amethyst;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [st.btn, { backgroundColor: bg, borderColor: border, opacity: disabled ? 0.5 : pressed ? 0.8 : 1 }, style]}
    >
      {busy ? <ActivityIndicator color={kind === 'light' ? '#0A1128' : c.ink} /> : <Text style={[st.btnText, kind === 'danger' && { color: c.loss }, kind === 'light' && { color: '#0A1128' }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field({ label, hint, ...props }: TextInputProps & { label: string; hint?: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={st.label}>{label}</Text>
      <TextInput placeholderTextColor={c.muted} style={[st.input, props.multiline && { minHeight: 100, textAlignVertical: 'top' }]} {...props} />
      {hint ? <Text style={st.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[st.card, style]}>{children}</View>;
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', paddingVertical: s(8), gap: s(2) }}>
      <Text style={{ color: c.ink, fontSize: 15.5, fontWeight: '700', textAlign: 'center' }}>{title}</Text>
      <Text style={{ color: c.muted, textAlign: 'center', lineHeight: 18.5 }}>{body}</Text>
      {action}
    </Card>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[st.chip, active && { backgroundColor: c.amethyst, borderColor: c.amethyst }]}>
      <Text style={{ color: active ? c.ink : c.muted, fontWeight: '600', fontSize: 14, letterSpacing: -0.24 }}>{label}</Text>
    </Pressable>
  );
}

export function Loading() {
  return <ActivityIndicator color={c.amethystBright} style={{ marginTop: s(10) }} />;
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? <Text style={{ color: c.loss }}>{text}</Text> : null;
}

export const st = StyleSheet.create({
  btn: { minHeight: 46, borderRadius: r.pill, borderWidth: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: s(5) },
  btnText: { color: c.ink, fontWeight: '600', fontSize: 15.5, letterSpacing: -0.41 },
  label: { color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: -0.08 },
  hint: { color: c.muted, fontSize: 11 },
  input: { minHeight: 44, borderRadius: r.sm, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, color: c.ink, paddingHorizontal: s(3), fontSize: 15.5, letterSpacing: -0.41 },
  card: { backgroundColor: c.surface, borderRadius: r.md, borderWidth: 1, borderColor: c.line, padding: s(4), gap: s(2) },
  chip: { paddingHorizontal: s(4), minHeight: 33, justifyContent: 'center', borderRadius: r.pill, borderWidth: 1, borderColor: c.line },
  h2: { color: c.ink, fontSize: 18.5, lineHeight: 23, fontWeight: '600', letterSpacing: 0.38 },
});
