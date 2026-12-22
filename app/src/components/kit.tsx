import { useState, type ReactNode } from 'react';
import { Image, Modal, Platform, Pressable, ScrollView, Share, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { mediaUrl } from '../lib/supabase';
import { bp, c, r, sp } from '../theme';

/** Round-cornered square avatar: photo if there is one, otherwise initials. */
export function Avatar({ name, path, size = 40 }: { name: string; path?: string | null; size?: number }) {
  const initials = (name || '?').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  const [lost, setLost] = useState<string | null>(null);                       // the picture was deleted or never arrived: show the initials instead of an empty box
  if (path && lost !== path) return <Image source={{ uri: mediaUrl(path) }} onError={() => setLost(path)} style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.active }} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.ice, fontWeight: '800', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

/** Bottom sheet on phones, centred dialog on wide screens. Tap outside or Close to dismiss. */
export function Sheet({ open, onClose, title, subtitle, children }: { open: boolean; onClose: () => void; title: string; subtitle?: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= bp.tablet;
  return (
    <Modal transparent visible={open} animationType={wide ? 'fade' : 'slide'} onRequestClose={onClose}>
      <Pressable onPress={onClose} accessibilityLabel="Close" {...({ dataSet: { dedroScrim: '1' } } as object)} style={{ flex: 1, backgroundColor: 'rgba(4,7,12,0.72)', justifyContent: wide ? 'center' : 'flex-end', alignItems: 'center' }}>
        <Pressable onPress={() => {}} {...({ dataSet: { dedroSheet: '1' } } as object)} style={{ width: '100%', maxWidth: wide ? 520 : undefined, maxHeight: '88%', backgroundColor: c.midnight, borderColor: c.line, borderWidth: 0,
          borderTopLeftRadius: r.lg + 4, borderTopRightRadius: r.lg + 4, borderBottomLeftRadius: wide ? r.lg + 4 : 0, borderBottomRightRadius: wide ? r.lg + 4 : 0, paddingBottom: insets.bottom + sp.md }}>
          {!wide ? <View style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: c.faint, marginTop: 8 }} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', padding: sp.lg, paddingBottom: sp.sm, gap: sp.md }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ color: c.ink, fontSize: 18, fontWeight: '800' }}>{title}</Text>
              {subtitle ? <Text style={{ color: c.faint, fontSize: 13 }}>{subtitle}</Text> : null}
            </View>
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel="Close"><Text style={{ color: c.faint, fontSize: 20 }}>✕</Text></Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: sp.lg, paddingTop: sp.sm, gap: sp.md }}>{children}</ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Short tappable choices for amounts, filters and the like. */
export function Pills<T extends string | number>({ options, value, onChange }: { options: [T, string][]; value: T | null; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.sm }}>
      {options.map(([v, l]) => (
        <Pressable key={String(v)} onPress={() => onChange(v)} accessibilityRole="button" accessibilityState={{ selected: value === v }} {...({ 'aria-pressed': value === v } as object)}
          style={{ paddingHorizontal: 12, minHeight: 34, justifyContent: 'center', borderRadius: r.sm, borderWidth: 0, borderColor: value === v ? c.amethyst : c.line, backgroundColor: value === v ? c.active : c.surface }}>
          <Text style={{ color: value === v ? c.ink : c.muted, fontWeight: '600', fontSize: 13 }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Progress bar with an optional label row. */
export function Progress({ value, label, right, tone }: { value: number; label?: string; right?: string; tone?: 'gain' | 'blue' }) {
  const pct = Math.max(0, Math.min(1, value)) * 100;
  return (
    <View style={{ gap: 6 }}>
      {label || right ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: sp.sm }}>
          <Text style={{ color: c.ink, fontSize: 13.5, flex: 1 }} numberOfLines={1}>{label}</Text>
          <Text style={{ color: c.muted, fontSize: 12.5, fontVariant: ['tabular-nums'] }}>{right}</Text>
        </View>
      ) : null}
      <View style={{ height: 6, borderRadius: 3, backgroundColor: c.active }}>
        <View {...({ dataSet: { dedroBar: '1' } } as object)} style={{ height: 6, borderRadius: 3, width: `${Math.max(pct ? 2 : 0, pct)}%`, backgroundColor: tone === 'gain' ? c.gain : c.amethyst }} />
      </View>
    </View>
  );
}

export const day = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
export const dayTime = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 604800) return `${Math.floor(s / 86400)}d`;
  return day(iso);
}

/** Plain-text receipt for a demo-money payment, ticket or pledge. Shares it (phone share sheet) or copies it (website). */
export function receiptText(title: string, lines: [string, string][]): string {
  return [`DEDRO receipt: ${title}`, ...lines.map(([k, v]) => `${k}: ${v}`), 'Demo money. Not real rupees.'].join('\n');
}
export function ReceiptButton({ title, lines }: { title: string; lines: [string, string][] }) {
  const [note, setNote] = useState('');
  async function go() {
    const message = receiptText(title, lines);
    try {
      if (Platform.OS === 'web') {
        const nav = (globalThis as unknown as { navigator?: { clipboard?: { writeText: (t: string) => Promise<void> } } }).navigator;
        if (nav?.clipboard) { await nav.clipboard.writeText(message); setNote('Receipt copied.'); return; }
      }
      await Share.share({ message });
    } catch { setNote('Could not share. Take a screenshot instead.'); }
  }
  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="Share receipt" style={{ alignSelf: 'flex-start', borderWidth: 1, borderColor: c.line, borderRadius: r.sm, paddingHorizontal: 12, paddingVertical: 8 }}>
        <Text style={{ color: c.amethystBright, fontWeight: '700', fontSize: 13.5 }}>Share receipt</Text>
      </Pressable>
      {note ? <Text style={{ color: c.faint, fontSize: 12 }}>{note}</Text> : null}
    </View>
  );
}
