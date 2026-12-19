import { Text } from 'react-native';
import type { Section } from '../lib/legal';
import { UPDATED } from '../lib/legal';
import { c } from '../theme';
import { Card, PageTitle, SectionHeader } from './ui';

export function LegalView({ title, sections }: { title: string; sections: Section[] }) {
  return (
    <>
      <PageTitle title={title} subtitle={`Last updated ${UPDATED}. Draft for the demo; to be reviewed by a lawyer before public launch.`} />
      {sections.map((s) => (
        <Card key={s.title}><SectionHeader title={s.title} />{s.body.map((b) => <Text key={b.slice(0, 30)} style={{ color: c.muted, lineHeight: 21 }}>{b}</Text>)}</Card>
      ))}
    </>
  );
}
