import { router } from 'expo-router';
import { Header } from '../src/components/Header';
import { GrievanceCard, ServiceStatus } from '../src/components/Grievance';
import { LegalView } from '../src/components/LegalView';
import { Button, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { CONTACT } from '../src/lib/legal';

export default function Page() {
  const { session } = useAuth();
  return (
    <Screen header={session ? <Header variant="inner" /> : undefined} withNav={false}>
      <LegalView title="Contact and complaints" sections={CONTACT} />
      <GrievanceCard />
      <Button title={session ? 'Make a complaint or follow one' : 'Sign in to make a complaint'} onPress={() => router.push(session ? '/complaints' : '/sign-in')} />
      <ServiceStatus />
      {!session ? <Button title="Back" kind="secondary" onPress={() => router.replace('/welcome')} /> : null}
    </Screen>
  );
}
