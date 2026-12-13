import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { c } from '../theme';
import { GradientCard } from './Gradient';

/** Small wallet box for the Portfolio screen: just the balance. Tapping it opens the full wallet. */
export function WalletMini() {
  const { userId, isGuest } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [kyc, setKyc] = useState<'none' | 'verified' | null>(null);

  useFocusEffect(useCallback(() => {
    if (!userId || isGuest) return;
    supabase.rpc('wallet_status').then(({ data }) => {
      if (data) { setBalance((data as { balance: number }).balance); setKyc((data as { kyc: 'none' | 'verified' }).kyc); }
    });
  }, [userId, isGuest]));

  const text = isGuest ? 'Sign in to use' : kyc === 'none' ? 'Set up wallet' : balance === null ? '…' : `₹${(balance / 100).toLocaleString('en-IN')}`;
  return (
    <Pressable onPress={() => router.push('/wallet')} accessibilityRole="button" accessibilityLabel="Open wallet">
      <GradientCard colors={['#6FA8FF', '#2070FF', '#0B2A78']} radius={16} style={{ paddingVertical: 14, paddingHorizontal: 18 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ gap: 2 }}>
            <Text style={{ color: '#FFFFFFCC', fontSize: 12, fontWeight: '600', letterSpacing: 1 }}>WALLET BALANCE</Text>
            <Text style={{ color: c.white, fontSize: 26, fontWeight: '700' }}>{text}</Text>
          </View>
          <Text style={{ color: c.white, fontSize: 22 }}>›</Text>
        </View>
      </GradientCard>
    </Pressable>
  );
}
