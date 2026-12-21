import { router } from 'expo-router';
import { Header } from '../src/components/Header';
import { LegalView } from '../src/components/LegalView';
import { Button, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { REFUNDS } from '../src/lib/legal';

export default function Page() {
  const { session } = useAuth();
  return (
    <Screen header={session ? <Header variant="inner" /> : undefined} withNav={false}>
      <LegalView title="Refunds and cancellations" sections={REFUNDS} />
      {!session ? <Button title="Back" kind="secondary" onPress={() => router.replace('/welcome')} /> : null}
    </Screen>
  );
}
