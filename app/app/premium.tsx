import { Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Button, Card, Screen } from '../src/components/ui';
import { PRICES, usePremium } from '../src/lib/premium';
import { c } from '../src/theme';

const FREE = ['See everything: companies, jobs, events, ideas', 'Pitch an idea', 'Chat and follow', 'Ask for a DEDRO Special appointment'];
const PAID = ['Join other communities', 'Take part in DEDRO Special', 'Work & Earn: apply and earn', 'Community: post and take part'];

/** Premium page: always visible. "See anything, pay to do anything." */
export default function Premium() {
  const { premium } = usePremium();
  const list = (items: string[], mark: string, color: string) => items.map((t) => (
    <View key={t} style={{ flexDirection: 'row', gap: 10 }}>
      <Text style={{ color, fontWeight: '700' }}>{mark}</Text>
      <Text style={{ color: c.ink, flex: 1, lineHeight: 18.5 }}>{t}</Text>
    </View>
  ));
  return (
    <Screen header={<Header variant="inner" title="DEDRO Premium" crown />} withNav={false}>
      {premium ? (
        <Card style={{ borderColor: c.amethystBright }}>
          <Text style={{ color: c.gain, fontWeight: '700', fontSize: 14.5 }}>You are a Premium member</Text>
          <Text style={{ color: c.muted }}>Everything in DEDRO is unlocked for you.</Text>
        </Card>
      ) : null}
      <Card>
        <Text style={{ color: c.ink, fontSize: 16.5, fontWeight: '700' }}>See anything. Pay to do anything.</Text>
        <Text style={{ color: c.muted }}>Viewing is free for everyone. Premium unlocks taking part.</Text>
      </Card>
      <Card>
        <Text style={{ color: c.ink, fontWeight: '700' }}>Free for everyone</Text>
        {list(FREE, '✓', c.gain)}
      </Card>
      <Card style={{ borderColor: c.amethyst }}>
        <Text style={{ color: c.ink, fontWeight: '700' }}>With Premium</Text>
        {list(PAID, '★', c.amethystBright)}
        <View style={{ gap: 4, paddingTop: 6 }}>
          <Text style={{ color: c.ink }}>Students and users: <Text style={{ fontWeight: '700' }}>{PRICES.user}</Text></Text>
          <Text style={{ color: c.ink }}>Businesses: <Text style={{ fontWeight: '700' }}>{PRICES.business}</Text></Text>
        </View>
      </Card>
      {premium ? null : <Button title="Get Premium: coming soon" disabled onPress={() => {}} />}
    </Screen>
  );
}
