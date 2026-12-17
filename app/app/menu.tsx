import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, Pressable, Switch, Text, View } from 'react-native';
import { isVoiceOn, setVoiceOn } from '../src/lib/voice';
import { Header } from '../src/components/Header';
import { Screen } from '../src/components/ui';
import { useUserId } from '../src/lib/auth';
import { supabase } from '../src/lib/supabase';
import { c, r } from '../src/theme';

type Row = { label: string; hint?: string; href: Href; danger?: boolean };

/** The three-dots page: a full "Settings and activity" page, like Instagram. */
export default function Menu() {
  const uid = useUserId();
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    supabase.from('profiles').select('role').eq('id', uid).single().then(({ data }) => setAdmin(data?.role === 'admin'));
  }, [uid]);

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: 'Your DEDRO',
      rows: [
        { label: 'Premium', hint: 'See anything, pay to do anything', href: '/premium' },
        { label: 'Wallet', hint: 'In Portfolio. Practice money, real rules', href: '/portfolio' },
        { label: 'Work & Earn', hint: 'Day-to-day work, accounting, marketing', href: '/work' },
        { label: 'My applications', hint: 'Your applications and payments for work', href: '/my-work' },
        { label: 'Fundraising', hint: 'Back or start a campaign (demo money)', href: '/fundraise' },
        { label: 'Community', hint: 'Ideas, pitches and DEDRO Special', href: '/community' },
        { label: 'AI Mode', hint: 'Ask about companies and startups', href: '/ai' },
        { label: 'AI Poster', hint: 'Make a poster from a few words (Premium)', href: '/poster' },
        { label: 'My companies', hint: 'Register, post ads and openings', href: '/company/mine' },
        { label: 'Connections', hint: 'People and chats', href: '/connections' },
      ],
    },
    {
      title: 'Settings',
      rows: [
        { label: 'Edit profile and settings', href: '/edit-profile' },
        { label: 'Support & feedback', href: '/support' },
        { label: 'Community rules', href: '/terms' },
        { label: 'Privacy policy', href: '/privacy' },
        { label: 'Terms of use', href: '/terms-of-use' },
      ],
    },
    {
      title: 'Account',
      rows: [
        ...(admin ? [{ label: 'Admin', hint: 'Companies, requests, reports, support', href: '/admin' as Href }] : []),
        { label: 'Log out', href: '/logout', danger: true },
        { label: 'Delete account', href: '/delete-account', danger: true },
      ],
    },
  ];

  const [voice, setVoice] = useState(true);
  useEffect(() => { isVoiceOn().then(setVoice); }, []);

  return (
    <Screen header={<Header variant="inner" title="Settings and activity" />} withNav={false}>
      {Platform.OS !== 'web' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12, backgroundColor: c.surface, borderRadius: r.md, borderWidth: 1, borderColor: c.line }}>
          <Text style={{ flex: 1, color: c.ink, fontWeight: '600', fontSize: 14.5 }}>Welcome voice</Text>
          <Switch value={voice} onValueChange={(v) => { setVoice(v); setVoiceOn(v); }} trackColor={{ true: c.amethyst, false: c.line }} />
        </View>
      ) : null}
      {groups.map((g) => (
        <View key={g.title} style={{ gap: 6 }}>
          <Text style={{ color: c.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.5, paddingHorizontal: 4 }}>{g.title.toUpperCase()}</Text>
          <View style={{ backgroundColor: c.surface, borderRadius: r.md, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
            {g.rows.map((row, i) => (
              <Pressable
                key={row.label}
                onPress={() => router.push(row.href)}
                style={({ pressed }) => ({
                  flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12,
                  borderTopWidth: i === 0 ? 0 : 1, borderTopColor: c.line, backgroundColor: pressed ? c.surface2 : 'transparent',
                })}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: row.danger ? c.loss : c.ink, fontWeight: '600', fontSize: 14.5 }}>{row.label}</Text>
                </View>
                <Text style={{ color: c.muted, fontSize: 18.5 }}>›</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </Screen>
  );
}
