import { Text } from 'react-native';
import { type Section, LEGAL_UPDATED } from '../lib/legal';
import { c, t } from '../theme';
import { Header } from './Header';
import { Card, Screen } from './ui';

/** Plain, readable legal page. */
export function LegalView({ title, sections }: { title: string; sections: Section[] }) {
  return (
    <Screen header={<Header variant="inner" title={title} />} withNav={false}>
      <Text style={{ ...t.footnote, color: c.muted }}>Last updated {LEGAL_UPDATED}. This is a draft for the demo; a lawyer will review it before the public launch.</Text>
      {sections.map((s) => (
        <Card key={s.title}>
          <Text style={{ ...t.headline, color: c.ink }}>{s.title}</Text>
          {s.body.map((b) => <Text key={b} style={{ ...t.subhead, color: c.ink, lineHeight: 19.5 }}>{b}</Text>)}
        </Card>
      ))}
    </Screen>
  );
}
