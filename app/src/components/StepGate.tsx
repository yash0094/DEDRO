import { useEffect } from 'react';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { SecondStep } from './SecondStep';
import { Button, PageTitle, Screen } from './ui';

/** Shown instead of the app after the password, for a person who has an authenticator app (update 0018). */
export function StepGate() {
  const { session, refreshProfile } = useAuth();
  // If the app was removed somewhere else, fetching the sign-in again closes this screen.
  useEffect(() => { supabase.auth.refreshSession().then(() => refreshProfile(), () => {}); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen withNav={false}>
      <PageTitle title="Enter your code" subtitle={session?.user.email ?? ''} />
      <SecondStep signIn />
      <Button title="Sign out" kind="secondary" onPress={async () => { await supabase.auth.signOut({ scope: 'local' }); }} />
    </Screen>
  );
}
