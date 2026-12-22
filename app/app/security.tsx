import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { Badge, Button, Card, ErrorText, Field, ListRow, Notice, PageTitle, Screen, SectionHeader, Segmented } from '../src/components/ui';
import { TextAction } from '../src/components/TextAction';
import { EmailChoices } from '../src/components/EmailChoices';
import { NotificationChoices } from '../src/components/NotificationChoices';
import { SecondStep } from '../src/components/SecondStep';
import { useAuth } from '../src/lib/auth';
import { errorText, rpcOk, supabase } from '../src/lib/supabase';
import { removeMyFiles } from '../src/lib/upload';
import { rows, useLoad } from '../src/lib/useLoad';
import { c, sp } from '../src/theme';
import { deviceSecured, getLockDelay, type LockDelay, lockEnabled, setLockDelay, setLockEnabled, supported, unlock } from '../src/lib/applock';
import { announceSharing, fmtDuration } from '../src/lib/screenTime';
import { download } from '../src/lib/download';

/** Sign-in details, sign out, delete account. Admins also get the admin console here. */
export default function Security() {
  const { session, isGuest, profile, uid } = useAuth();
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const email = session?.user.email;
  const [lock, setLock] = useState<{ on: boolean; secured: boolean } | null>(null);
  const [delay, setDelay] = useState<LockDelay>('now');
  useEffect(() => { if (supported) Promise.all([lockEnabled(), deviceSecured(), getLockDelay()]).then(([on, secured, d]) => { setLock({ on, secured }); setDelay(d); }); }, []);
  // Screen time sharing (parental control): off unless the person switches it on.
  const st = useLoad(async () => {
    if (!uid || isGuest) return null;
    const [k, d] = await Promise.all([supabase.from('screen_time_consent').select('enabled').eq('user_id', uid).maybeSingle(), supabase.from('screen_time_daily').select('day,seconds').order('day', { ascending: false }).limit(30)]);
    const days = (d.data ?? []) as { day: string; seconds: number }[];
    const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // Indian date, same as the database
    const since = (n: number) => days.filter((x) => (Date.parse(today) - Date.parse(x.day)) / 86400000 < n).reduce((a, x) => a + x.seconds, 0);
    return { on: !!k.data?.enabled, today: since(1), week: since(7), month: since(30) };
  }, [uid, isGuest]);
  const [stBusy, setStBusy] = useState(false);
  async function flipShare(v: boolean) {
    setStBusy(true); setErr(null);
    const e = await rpcOk('set_screen_time_sharing', { p_on: v });
    setStBusy(false);
    if (e) return setErr(e);
    announceSharing(v); st.reload();
  }
  async function flipLock(v: boolean) {
    if (!(await unlock(v ? 'Turn on app lock' : 'Turn off app lock'))) return; // changing it needs the fingerprint or PIN too
    await setLockEnabled(v); setLock((l) => (l ? { ...l, on: v } : l));
  }
  const blocked = useLoad(async () => (uid && !isGuest ? (rows(await supabase.from('blocks').select('blocked_id,person:profiles!blocks_blocked_id_fkey(full_name)').order('created_at', { ascending: false }).limit(100)) as unknown as { blocked_id: string; person: { full_name: string } | null }[]) : []), [uid, isGuest]);
  const [dl, setDl] = useState(false);
  async function downloadMine() {
    setDl(true); setErr(null);
    const { data, error } = await supabase.rpc('export_my_data');
    setDl(false);
    if (error) return setErr(errorText(error));
    download(`dedro-my-data-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
  }
  async function signOut() { await supabase.auth.signOut(); router.replace('/sign-in'); }
  // Everyone may add an authenticator app once the database enforces it (update 0018); before that only admins see it.
  const stepForAll = useLoad(async () => !!uid && !isGuest && !(await supabase.rpc('second_step_ok')).error, [uid, isGuest]);
  const [others, setOthers] = useState<string | null>(null);
  async function signOutOthers() {
    const { error } = await supabase.auth.signOut({ scope: 'others' });
    setOthers(error ? errorText(error) : 'Your other devices are signed out. A screen already open there stops working within an hour.');
  }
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
        <SectionHeader title="App lock" caption="Open DEDRO only with your fingerprint, face, or phone PIN, pattern or password. Asks again each time you come back to the app." />
        {!supported ? <Text style={{ color: c.faint, fontSize: 13 }}>Available in the DEDRO phone app.</Text> : !lock ? null : !lock.secured ? (
          <Notice tone="caution" text="Your phone has no screen lock. Set a fingerprint, PIN, pattern or password in your phone settings, then come back to turn this on." />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ color: c.ink, flex: 1, fontWeight: '600' }}>{lock.on ? 'On' : 'Off'}</Text>
            <Switch value={lock.on} onValueChange={flipLock} trackColor={{ true: c.amethyst, false: c.active }} accessibilityLabel="App lock" />
          </View>
        )}
        {supported && lock?.on ? (
          <View style={{ gap: 6 }}>
            <Text style={{ color: c.faint, fontSize: 12.5 }}>Ask for it</Text>
            <Segmented value={delay} onChange={async (d) => { if (!(await unlock('Change app lock'))) return; setDelay(d); await setLockDelay(d); }} options={[['now', 'Every time'], ['30s', 'After 30 seconds away']]} />
            {delay === '30s' ? <Text style={{ color: c.faint, fontSize: 12 }}>Handy when you pick a photo or file, which briefly leaves the app.</Text> : null}
          </View>
        ) : null}
      </Card>
      {!isGuest ? (
        <Card style={{ gap: sp.sm }}>
          <SectionHeader title="Parental control: share my screen time" caption="Off by default. When you switch it on, the DEDRO admin can see how long this app is open for you: today, the last 7 days and the last 30 days. Only the time is shared, never what you do. Switch it off any time and your saved time is deleted." />
          {!st.data ? null : (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={{ color: c.ink, flex: 1, fontWeight: '600' }}>{st.data.on ? 'On: shared with the admin' : 'Off'}</Text>
                <Switch value={st.data.on} disabled={stBusy} onValueChange={flipShare} trackColor={{ true: c.amethyst, false: c.active }} accessibilityLabel="Share my screen time with the admin" />
              </View>
              {st.data.on ? <Text style={{ color: c.muted, fontSize: 13 }}>Counted so far: today {fmtDuration(st.data.today)} · 7 days {fmtDuration(st.data.week)} · 30 days {fmtDuration(st.data.month)}</Text> : null}
            </>
          )}
          <ErrorText text={st.err} />
        </Card>
      ) : null}
      <Card style={{ gap: 0 }}>
        <ListRow first title="Signed in as" value={isGuest ? 'Guest' : email ?? 'Google account'} />
        <ListRow title="Sign-in protection" subtitle="Every sign-in passes a Cloudflare bot check" right={<Badge label="On" tone="gain" />} />
        <ListRow title="Account type" value={profile?.role === 'admin' ? 'Admin' : profile?.role === 'moderator' ? 'Moderator' : 'Standard'} />
      </Card>
      {isGuest ? <Notice text="You are a guest. Sign out and create an account with email or Google to keep your data and use the wallet." /> : null}
      {profile?.role === 'admin' || profile?.role === 'moderator' ? <Button title={profile.role === 'admin' ? 'Open admin console' : 'Open moderation'} kind="secondary" onPress={() => router.push('/admin')} /> : null}
      {profile?.role === 'admin' || profile?.role === 'moderator' || stepForAll.data ? <SecondStep /> : null}
      {!isGuest && uid ? <NotificationChoices uid={uid} /> : null}
      {!isGuest && uid ? <EmailChoices uid={uid} /> : null}
      {blocked.data?.length ? (
        <Card style={{ gap: 0 }}><SectionHeader title="People you blocked" caption="You do not see their posts, comments or messages, and they cannot write to you or ask to connect." />
          {blocked.data.map((x, i) => <ListRow key={x.blocked_id} first={i === 0} title={x.person?.full_name || 'Member'} right={<TextAction label="Unblock" style={{ color: c.amethystBright, fontWeight: '600' }} onPress={async () => { await supabase.from('blocks').delete().eq('blocked_id', x.blocked_id); blocked.reload(); }} />} />)}</Card>
      ) : null}
      <Card style={{ gap: sp.sm }}>
        <SectionHeader title="Your data" caption="Download a copy of everything DEDRO holds about you (profile, posts, messages, wallet entries, applications and more) as one file. To correct something, edit it in Settings. To remove it all, delete your account below." />
        <Button title="Download my data" kind="secondary" busy={dl} onPress={downloadMine} />
        <Text style={{ color: c.faint, fontSize: 12 }}>Questions or complaints about your data: see the Privacy Policy for the contact.</Text>
        <Button title="Make a complaint or follow one" kind="secondary" size="sm" onPress={() => router.push('/complaints')} />
      </Card>
      <Button title="Sign out" kind="secondary" onPress={signOut} />
      {!isGuest ? (
        <>
          <Button title="Sign out my other devices" kind="secondary" onPress={signOutOthers} />
          <Text style={{ color: c.faint, fontSize: 12.5 }}>Sign out ends every session, on all devices. This one keeps you signed in here and ends the rest.</Text>
          {others ? <Notice text={others} /> : null}
        </>
      ) : null}
      <Card style={{ gap: sp.sm, borderColor: 'rgba(255,122,122,0.4)' }}>
        <SectionHeader title="Delete account" caption="Permanently removes your profile, posts, wallet, investments, messages, companies and every file you uploaded (photos and KYC documents). This cannot be undone." />
        <Field label='Type DELETE to confirm' value={confirm} onChangeText={setConfirm} autoCapitalize="characters" />
        <ErrorText text={err} />
        <Button title="Delete my account" kind="danger" busy={busy} disabled={confirm !== 'DELETE'} onPress={del} />
      </Card>
      <Text style={{ color: c.faint, fontSize: 12 }}>To change your password, sign out and use the email sign-in link or Google.</Text>
    </Screen>
  );
}
