import { Redirect } from 'expo-router';

/** The wallet lives inside the Portfolio tab. Old links land there. */
export default function Wallet() {
  return <Redirect href="/portfolio" />;
}
