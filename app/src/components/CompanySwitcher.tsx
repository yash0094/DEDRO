import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { buildTree, roleLabel, selectAll, selectCompany, touchCompany, useCompanies, useSelection, type MyCo } from '../lib/venture';
import { c, r, sp } from '../theme';
import { Glyph } from './icons';
import { Avatar, Sheet } from './kit';
import { Badge, Button } from './ui';

/**
 * The company switcher on PULSE, VENTURE and EXECUTE. Shows the open company (or "All companies"), and opens a searchable list with
 * pinned and recent companies first. The choice is shared by every founder screen and remembered on this device.
 */
export function CompanySwitcher({ allowAll = false }: { allowAll?: boolean }) {
  const { uid } = useAuth();
  const q = useCompanies();
  const sel = useSelection();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const list = useMemo(() => (q.data ?? []).filter((x) => !x.archived_at), [q.data]);
  const current = list.find((x) => x.id === sel.selected) ?? list[0] ?? null;
  const all = allowAll && sel.consolidated && list.length > 1;
  const needle = text.trim().toLowerCase();
  const match = (x: MyCo) => !needle || `${x.name} ${x.industry} ${x.city}`.toLowerCase().includes(needle);
  const pinned = list.filter((x) => x.pinned && match(x));
  const recent = list.filter((x) => !x.pinned && x.last_opened_at && match(x)).sort((a, b) => String(b.last_opened_at).localeCompare(String(a.last_opened_at))).slice(0, 3);
  const shown = new Set([...pinned, ...recent].map((x) => x.id));
  const rest = buildTree(list.filter(match)).filter((x) => !shown.has(x.id));

  const pick = (x: MyCo) => { selectCompany(x.id); if (uid) touchCompany(uid, x.id).catch(() => {}); setOpen(false); setText(''); };
  const pin = async (x: MyCo) => { if (uid) { await touchCompany(uid, x.id, !x.pinned).catch(() => {}); q.reload(); } };
  const row = (x: MyCo & { depth?: number }) => (
    <View key={x.id} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm, marginLeft: (x.depth ?? 0) * 16 }}>
      <Pressable onPress={() => pick(x)} accessibilityRole="button" accessibilityLabel={`Open ${x.name}. ${roleLabel(x.role)}`}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.sm, borderRadius: r.md, backgroundColor: !all && current?.id === x.id ? c.active : c.input }}>
        <Avatar name={x.name} path={x.logo_path} size={34} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14 }} numberOfLines={1}>{x.name}</Text>
          <Text style={{ color: c.faint, fontSize: 11.5 }} numberOfLines={1}>{roleLabel(x.role)}{x.industry ? ` · ${x.industry}` : ''}</Text>
        </View>
        {x.status !== 'approved' ? <Badge label={x.status === 'pending' ? 'Pending' : 'Not approved'} tone="caution" /> : null}
      </Pressable>
      <Pressable onPress={() => pin(x)} hitSlop={8} accessibilityRole="button" accessibilityLabel={x.pinned ? `Unpin ${x.name}` : `Pin ${x.name}`} style={{ padding: 6 }}>
        <Glyph name="star" size={18} color={x.pinned ? c.gold : c.faint} />
      </Pressable>
    </View>
  );
  const head = (t: string) => <Text style={{ color: c.faint, fontSize: 11.5, fontWeight: '800', letterSpacing: 1.2, marginTop: sp.sm }}>{t}</Text>;

  if (q.data && list.length === 0) return null; // screens show their own "add your first business" message
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`Company: ${all ? 'All companies' : current?.name ?? 'none'}. Switch company`}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.sm, paddingRight: sp.md, borderRadius: r.md, backgroundColor: pressed ? c.elevated : c.surface })}>
        {all ? <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Glyph name="building" size={19} color={c.amethystBright} /></View>
          : <Avatar name={current?.name ?? '…'} path={current?.logo_path} size={36} />}
        <View style={{ flex: 1 }}>
          <Text style={{ color: c.ink, fontWeight: '800', fontSize: 15 }} numberOfLines={1}>{all ? 'All companies' : current?.name ?? 'Loading…'}</Text>
          <Text style={{ color: c.faint, fontSize: 11.5 }} numberOfLines={1}>{all ? `${list.length} companies together` : current ? `${roleLabel(current.role)}${current.title ? ` · ${current.title}` : ''}` : ''}</Text>
        </View>
        <Glyph name="chevron" size={16} color={c.faint} />
      </Pressable>
      <Sheet open={open} onClose={() => setOpen(false)} title="Switch company" subtitle={`${list.length} ${list.length === 1 ? 'company' : 'companies'}`}>
        {list.length > 5 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, borderRadius: r.md, backgroundColor: c.input, paddingHorizontal: 14 }}>
            <Glyph name="search" size={18} color={c.faint} />
            <TextInput value={text} onChangeText={setText} placeholder="Search companies" placeholderTextColor={c.faint} accessibilityLabel="Search companies" style={{ flex: 1, color: c.ink, fontSize: 15, minHeight: 44 }} />
          </View>
        ) : null}
        {allowAll && list.length > 1 ? (
          <Pressable onPress={() => { selectAll(); setOpen(false); }} accessibilityRole="button" accessibilityLabel="Show all companies together"
            style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, padding: sp.md, borderRadius: r.md, backgroundColor: all ? c.active : c.input }}>
            <Glyph name="building" size={20} color={c.amethystBright} />
            <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '700' }}>All companies</Text><Text style={{ color: c.faint, fontSize: 12 }}>One combined view. Every figure still shows its company.</Text></View>
          </Pressable>
        ) : null}
        {pinned.length ? <>{head('PINNED')}{pinned.map(row)}</> : null}
        {recent.length ? <>{head('RECENT')}{recent.map(row)}</> : null}
        {rest.length ? <>{head(pinned.length || recent.length ? 'ALL COMPANIES' : 'COMPANIES')}{rest.map(row)}</> : null}
        {needle && !pinned.length && !recent.length && !rest.length ? <Text style={{ color: c.faint }}>Nothing matches “{text.trim()}”.</Text> : null}
        <Button title="Add business" kind="secondary" onPress={() => { setOpen(false); router.push('/add-business'); }} />
      </Sheet>
    </>
  );
}
