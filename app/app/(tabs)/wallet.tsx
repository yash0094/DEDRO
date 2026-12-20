import { router } from 'expo-router';
import { View } from 'react-native';
import { Header } from '../../src/components/Header';
import { Button, PageTitle, Screen } from '../../src/components/ui';
import { Wallet } from '../../src/components/Wallet';
import { sp } from '../../src/theme';

/** Wallet tab: the demo wallet (balance, add, send, withdraw, history). Money here is simulated; every action is checked by the database. */
export default function WalletTab() {
  return (
    <Screen header={<Header />}>
      <PageTitle title="Wallet" icon="wallet" badge="Simulated" subtitle="Demo money with real-world limits. Nothing real is paid in or out." />
      <Wallet />
      <View style={{ flexDirection: 'row', gap: sp.sm }}>
        <Button title="All transactions" kind="secondary" onPress={() => router.push('/transactions')} style={{ flex: 1 }} />
        <Button title="Goals" kind="secondary" onPress={() => router.push('/goals')} style={{ flex: 1 }} />
      </View>
    </Screen>
  );
}
