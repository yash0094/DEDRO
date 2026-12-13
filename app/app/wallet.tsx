import { useLocalSearchParams } from 'expo-router';
import { Header } from '../src/components/Header';
import { Screen } from '../src/components/ui';
import { WalletPanel } from '../src/components/WalletPanel';

/** The full wallet (send, add money, QR, limits). Opened from the small wallet box on Portfolio. */
export default function Wallet() {
  const { pay } = useLocalSearchParams<{ pay?: string }>();
  return (
    <Screen header={<Header variant="inner" title="Wallet" />} withNav={false}>
      <WalletPanel payTo={typeof pay === 'string' ? pay : undefined} />
    </Screen>
  );
}
