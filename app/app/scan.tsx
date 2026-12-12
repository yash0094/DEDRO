import { CameraView, useCameraPermissions } from 'expo-camera';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { Header } from '../src/components/Header';
import { GuestNotice } from '../src/components/GuestNotice';
import { parsePayQr, payQrValue, QrCode } from '../src/components/QrCode';
import { Button, Card, Chip, Screen } from '../src/components/ui';
import { useAuth } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { c, t } from '../src/theme';

/** Scan a DEDRO QR to pay someone, or show your own QR so others can pay you. The QR holds only a username. */
export default function Scan() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { userId, isGuest } = useAuth();
  const [view, setView] = useState<'scan' | 'mine'>(tab === 'mine' ? 'mine' : 'scan');
  const [username, setUsername] = useState<string | null>(null);
  const [perm, askPerm] = useCameraPermissions();
  const [msg, setMsg] = useState<string | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (!userId || isGuest) return;
    supabase.from('profiles').select('username').eq('id', userId).maybeSingle().then(({ data }) => setUsername(data?.username ?? null));
  }, [userId, isGuest]);

  if (isGuest) return <Screen header={<Header variant="inner" title="Scan QR" />} withNav={false}><GuestNotice what="use the wallet" /></Screen>;

  function onScanned(text: string) {
    if (done.current) return;
    const u = parsePayQr(text);
    if (!u) { setMsg('This is not a DEDRO payment QR.'); return; }
    done.current = true;
    router.replace({ pathname: '/portfolio', params: { pay: u } });
  }

  const canScan = Platform.OS !== 'web';
  return (
    <Screen header={<Header variant="inner" title="Scan QR" />} withNav={false}>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Chip label="Scan" active={view === 'scan'} onPress={() => setView('scan')} />
        <Chip label="My QR" active={view === 'mine'} onPress={() => setView('mine')} />
      </View>

      {view === 'mine' ? (
        <Card style={{ alignItems: 'center', gap: 14 }}>
          {username ? (
            <>
              <QrCode value={payQrValue(username)} size={240} />
              <Text style={{ ...t.headline, color: c.ink }}>{username}@dedro</Text>
              <Text style={{ ...t.footnote, color: c.muted, textAlign: 'center' }}>Show this to a friend. They scan it with DEDRO and choose the amount. The QR only holds your username, never your balance.</Text>
            </>
          ) : (
            <Text style={{ ...t.subhead, color: c.muted, textAlign: 'center' }}>Set a username in Edit profile to get your QR.</Text>
          )}
        </Card>
      ) : canScan ? (
        perm?.granted ? (
          <View style={{ borderRadius: 24, overflow: 'hidden', aspectRatio: 1, backgroundColor: '#000' }}>
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={({ data }) => onScanned(data)}
            />
          </View>
        ) : (
          <Card>
            <Text style={{ ...t.headline, color: c.ink }}>Camera needed</Text>
            <Text style={{ ...t.subhead, color: c.muted }}>DEDRO uses the camera only on this screen, to read a payment QR. Nothing is recorded or saved.</Text>
            <Button title={perm?.canAskAgain === false ? 'Allow camera in phone settings' : 'Allow camera'} onPress={() => { if (perm?.canAskAgain !== false) askPerm(); }} />
          </Card>
        )
      ) : (
        <Card>
          <Text style={{ ...t.headline, color: c.ink }}>Scanning works in the Android app</Text>
          <Text style={{ ...t.subhead, color: c.muted }}>On the website, use Send money and type the username instead. You can still show your own QR from the My QR tab.</Text>
          <Button title="Go to Send money" onPress={() => router.replace('/portfolio')} />
        </Card>
      )}
      {msg ? <Text style={{ ...t.subhead, color: c.loss }}>{msg}</Text> : null}
    </Screen>
  );
}
