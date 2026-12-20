import { Redirect } from 'expo-router';

/** The old simulated checks were replaced by real KYC reviewed by an admin. Old links land there. */
export default function Verification() {
  return <Redirect href="/kyc" />;
}
