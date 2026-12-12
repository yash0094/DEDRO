import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { blockUser, reportItem, REPORT_REASONS } from '../lib/safety';
import { errorText } from '../lib/supabase';
import { c } from '../theme';

/** Small "Report / Block" control shown under another person's content. */
export function SafetyMenu({ type, id, authorId, onBlocked }: {
  type: 'idea' | 'reply'; id: string; authorId: string; onBlocked?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function report(reason: string) {
    try { await reportItem(type, id, reason); setNote('Thanks — our team will review this.'); setOpen(false); }
    catch (e) { setNote(errorText(e)); }
  }
  async function block() {
    try { await blockUser(authorId); setNote('Blocked. You will no longer see their posts.'); setOpen(false); onBlocked?.(); }
    catch (e) { setNote(errorText(e)); }
  }

  return (
    <View style={{ gap: 6 }}>
      <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8} accessibilityLabel="Report or block">
        <Text style={{ color: c.muted, fontSize: 12 }}>{open ? 'Close' : 'Report / Block'}</Text>
      </Pressable>
      {open ? (
        <View style={{ gap: 6, backgroundColor: c.surface2, borderRadius: 12, padding: 10 }}>
          <Text style={{ color: c.muted, fontSize: 12 }}>Why are you reporting this?</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {REPORT_REASONS.map((r) => (
              <Pressable key={r} onPress={() => report(r)} style={{ borderWidth: 1, borderColor: c.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}>
                <Text style={{ color: c.ink, fontSize: 12 }}>{r}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={block} style={{ paddingVertical: 6 }}>
            <Text style={{ color: c.loss, fontWeight: '600', fontSize: 13 }}>Block this person</Text>
          </Pressable>
        </View>
      ) : null}
      {note ? <Text style={{ color: c.amethystBright, fontSize: 12 }}>{note}</Text> : null}
    </View>
  );
}
