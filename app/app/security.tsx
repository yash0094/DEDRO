import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { rpcOk, supabase } from '../src/lib/supabase';
import { removeMyFiles } from '../src/lib/upload';
import { c, sp } from '../src/theme';
import { deviceSecured, lockEnabled, setLockEnabled, supported, unlock } from '../src/lib/applock';

/** Sign-in details, sign out, delete account. Admins also get the admin console here. */
export default function Security() {
  const { session, isGuest, profile, uid } = useAuth();
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const email = session?.user.email;
  const [lock, setLock] = useState<{ on: boolean; secured: boolean } | null>(null);
  useEffect(() => { if (supported) Promise.all([lockEnabled(), deviceSecured()]).then(([on, secured]) => setLock({ on, secured })); }, []);
  async function flipLock(v: boolean) {
    if (!(await unlock(v ? 'Turn on app lock' : 'Turn off app lock'))) return; // changing it needs the fingerprint or PIN too
    await setLockEnabled(v); setLock((l) => (l ? { ...l, on: v } : l));
  }
  async function signOut() { await supabase.auth.signOut(); router.replace('/sign-in'); }
  async function del() {
    setBusy(true);
    await removeMyFiles(uid); // your photos and KYC files go first
    const e = await rpcOk('delete_my_account');
    setBusy(false);
    if (e) return setErr(e);
    await supabase.auth.signOut(); router.replace('/sign-in');
  }
  return (
    <Screen header={<Header variant="inner" />} withNav={false}>
      <PageTitle title="Security" subtitle="Your sign-in and account." />
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="App lock" caption="Open DEDRO only with your fingerprint, face, or phone PIN, pattern or password. Locks again after 30 seconds away." />
        {!supported ? <Text style={{ color: c.faint, fontSize: 13 }}>Available in the DEDRO phone app.</Text> : !lock ? null : !lock.secured ? (
          <Notice tone="caution" text="Your phone has no screen lock. Set a fingerprint, PIN, pattern or password in your phone settings, then come back to turn this on." />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: c.ink, flex: 1, fontWeight: '600' }}>{lock.on ? 'On' : 'Off'}</Text>
            <Switch value={lock.on} onValueChange={flipLock} trackColor={{ true: c.amethyst, false: c.active }} accessibilityLabel="App lock" />
          </View>
        )}
      </Card>
      <Card style={{ gap: 0 }}>
        <ListRow first title="Signed in as" value={isGuest ? 'Guest' : email ?? 'Google account'} />
        <ListRow title="Sign-in protection" subtitle="Every sign-in passes a Cloudflare bot check" right={<Badge label="On" tone="gain" />} />
        <ListRow title="Account type" value={profile?.role === 'admin' ? 'Admin' : 'Standard'} />
      </Card>
      {isGuest ? <Notice text="You are a guest. Sign out and create an account with email or Google to keep your data and use the wallet." /> : null}
      {profile?.role === 'admin' ? <Button title="Open admin console" kind="secondary" onPress={() => router.push('/admin')} /> : null}
      <Button title="Sign out" kind="secondary" onPress={signOut} />
      <Card style={{ gap: sp.sm, borderColor: 'rgba(228,124,133,0.4)' }}>
        <SectionHeader title="Delete account" caption="Permanently removes your profile, posts, wallet, investments, messages, companies and every file you uploaded (photos and KYC documents). This cannot be undone." />
        <Field label='Type DELETE to confirm' value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        <ErrorText text={err} />
        <Button title="Delete my account" kind="danger" busy={busy} disabled={confirm !== 'DELETE'} onPress={del} />
      </Card>
      <Text style={{ color: c.faint, fontSize: 12 }}>To change your password, sign out and use the email sign-in link or Google.</Text>
    </Screen>
  );
}
