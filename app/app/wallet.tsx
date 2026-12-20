import { Redirect, useLocalSearchParams } from 'expo-router';

/** The wallet lives inside Portfolio. Old /wallet links land there. */
export default function WalletRedirect() {
  const { do: act } = useLocalSearchParams<{ do?: string }>();
  return <Redirect href={act ? `/portfolio?view=wallet&do=${encodeURIComponent(act)}` : '/portfolio?view=wallet'} />;
}
