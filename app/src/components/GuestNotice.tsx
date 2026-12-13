import { router } from 'expo-router';
import { Text } from 'react-native';
import { useAuth } from '../lib/auth';
import { c } from '../theme';
import { Button, Card } from './ui';

/** Quick-start (guest) users can look around, but posting needs a full account. */
export function GuestNotice({ what = 'post' }: { what?: string }) {
  return (
    <Card style={{ borderColor: c.amethyst }}>
      <Text style={{ color: c.ink, fontWeight: '700' }}>Create a full account to {what}</Text>
      <Text style={{ color: c.muted, lineHeight: 18.5 }}>You are using Quick start. Sign up with email or Google to {what}. This keeps DEDRO free of spam.</Text>
      <Button title="Log out and sign up" kind="ghost" onPress={() => router.push('/logout')} />
    </Card>
  );
}

export const useIsGuest = () => useAuth().isGuest;
