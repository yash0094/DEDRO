import { useEffect, useState } from 'react';
import { Text, type TextStyle } from 'react-native';

/** A small text link that changes something. The first tap asks "Tap again", the second does it; one run at a time; screen readers see a button. */
export function TextAction({ label, onPress, style, confirm = true, again = 'Tap again to confirm' }: { label: string; onPress: () => Promise<unknown> | unknown; style?: TextStyle; confirm?: boolean; again?: string }) {
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!sure) return; const t = setTimeout(() => setSure(false), 4000); return () => clearTimeout(t); }, [sure]);
  return (
    <Text accessibilityRole="button" accessibilityLabel={sure ? `${again}: ${label}` : label} aria-disabled={busy} style={[style, busy ? { opacity: 0.5 } : null]}
      onPress={async () => {
        if (busy) return;
        if (confirm && !sure) { setSure(true); return; }
        setBusy(true); try { await onPress(); } finally { setBusy(false); setSure(false); }
      }}>{sure ? again : label}</Text>
  );
}
