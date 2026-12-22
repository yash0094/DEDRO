import { Text, View } from 'react-native';
import { DEAL_STEPS, stepCounts, stepOf } from '../lib/investorExtras';
import { c, sp } from '../theme';

/** Discover → Review → Due diligence → Discussion → Commitment → Completion. Shows counts for the pipeline, or where one deal stands. */
export function DealSteps({ deals, stage }: { deals?: { stage: string }[]; stage?: string }) {
  const counts = deals ? stepCounts(deals) : null;
  const at = stage === undefined ? -1 : stepOf(stage);
  return (
    <View accessibilityRole="summary" accessibilityLabel={`Deal steps: ${DEAL_STEPS.map((s, i) => (counts ? `${s} ${counts[i]}` : i === at ? `${s}, current` : s)).join(', ')}`} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.xs }}>
      {DEAL_STEPS.map((s, i) => {
        const on = counts ? counts[i] > 0 : i <= at;
        return (
          <View key={s} style={{ flexBasis: 92, flexGrow: 1, gap: 4 }}>
            <View style={{ height: 3, borderRadius: 2, backgroundColor: on ? c.amethyst : c.active }} />
            <Text style={{ color: i === at ? c.amethystBright : c.faint, fontSize: 10.5, fontWeight: '800', letterSpacing: 0.4 }} numberOfLines={1}>{s.toUpperCase()}</Text>
            {counts ? <Text style={{ color: c.ink, fontSize: 15, fontWeight: '800' }}>{counts[i]}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
