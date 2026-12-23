import * as Linking from 'expo-linking';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { finishFromUrl } from '../src/lib/googleNative';

/** Phone app only: where Google sign-in comes back to (dedro://auth-callback). Finishes the sign-in, then opens DEDRO. */
export default function AuthCallback() {
  const url = Linking.useURL();
  const [done, setDone] = useState(false);
  useEffect(() => {
    let live = true;
    finishFromUrl(url).finally(() => { if (live) setDone(true); });
    return () => { live = false; };
  }, [url]);
  if (done) return <Redirect href="/" />;
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#050812' }}><ActivityIndicator color="#20D1FF" /></View>;
}
