import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Linking, Pressable, Share, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { Profile } from '../lib/auth';
import { mediaUrl } from '../lib/supabase';
import { c, r, sp } from '../theme';
import { ago, Avatar } from './kit';
import { PostCard, type FeedPost } from './PostCard';
import { Badge, Button, Card, Chip, Empty, ListRow, SectionHeader, Segmented, StatTile } from './ui';

export type Experience = { id: string; title: string; org: string; started: string; ended: string; description: string };
/** investors is null when the owner keeps it private (the server returns null), so the tile is not drawn at all. */
export type ProfileStats = { connections: number; followers: number; posts: number; reputation: number; investors: number | null };

/** Profile page used for your own profile (with Your view / Public view) and for other people. */
export function ProfileView({ p, exp, posts, stats, own, actions, activity, bookmarks, onChanged }: {
  p: Profile; exp: Experience[]; posts: FeedPost[]; stats: ProfileStats; own: boolean; actions?: React.ReactNode;
  activity?: { id: string; title: string; created_at: string }[]; bookmarks?: Set<string>; onChanged: () => void;
}) {
  const [pub, setPub] = useState(!own);
  const [tab, setTab] = useState<'overview' | 'posts' | 'activity' | 'achievements'>('overview');
  const share = () => Share.share({ message: `${p.full_name} on DEDRO${p.username ? ' (@' + p.username + ')' : ''}: https://dedro.onrender.com` }).catch(() => {});
  const checks: [string, boolean][] = [
    ['Profile photo', !!p.avatar_path], ['Cover image', !!p.cover_path], ['Headline', !!p.headline], ['About', !!p.bio], ['Location', !!p.location],
    ['LinkedIn or X', !!(p.linkedin || p.x_handle)], ['Three skills', p.skills.length >= 3], ['Experience', exp.length > 0],
  ];
  // Investors: the owner sees it in "Your view"; everyone else (and the owner's "Public view") only when the owner switched it on.
  const showInvestors = stats.investors !== null && (own && !pub ? true : !!p.show_investor_count);
  const tile = showInvestors ? { minWidth: 0, flexBasis: '30%' as const, padding: sp.sm + 2 } : { minWidth: 0 };
  const strength = Math.round((checks.filter((x) => x[1]).length / checks.length) * 100);
  const badges = [
    ['First post', stats.posts > 0, 'Shared something'], ['Connector', stats.connections >= 5, '5 connections'],
    ['Complete profile', strength === 100, 'Every field filled'], ['Rising voice', stats.reputation >= 100, '100 reputation'],
  ] as const;

  return (
    <>
      <View style={{ backgroundColor: c.surface, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, overflow: 'hidden' }}>
        <View style={{ height: 120, backgroundColor: c.midnight }}>
          {p.cover_path ? <Image source={{ uri: mediaUrl(p.cover_path) }} style={{ width: '100%', height: 120 }} /> : (
            <Svg width="100%" height="120" viewBox="0 0 400 120" preserveAspectRatio="none">
              {[20, 40, 60, 80, 100].map((y) => <Path key={y} d={`M0 ${y} H400`} stroke={c.lineSubtle} strokeWidth={1} />)}
              <Path d="M0 96 L60 80 L110 86 L170 60 L230 66 L290 40 L340 46 L400 22" stroke={c.amethyst} strokeWidth={2} fill="none" opacity={0.8} />
            </Svg>
          )}
          {own && !pub ? <Pressable onPress={() => router.push('/settings')} style={{ position: 'absolute', right: 12, top: 12, backgroundColor: 'rgba(8,12,20,0.75)', borderRadius: r.sm, borderWidth: 0, borderColor: c.line, paddingHorizontal: 10, paddingVertical: 6 }}>
            <Text style={{ color: c.ink, fontWeight: '700', fontSize: 12 }}>Edit cover</Text></Pressable> : null}
        </View>
        <View style={{ padding: sp.lg, gap: sp.md }}>
          <View style={{ marginTop: -62, alignSelf: 'flex-start', borderRadius: 30 }}><Avatar name={p.full_name} path={p.avatar_path} size={92} /></View>
          {own ? <Segmented value={pub ? 'public' : 'mine'} onChange={(v) => setPub(v === 'public')} options={[['mine', 'Your view'], ['public', 'Public view']]} /> : null}
          {own && !pub ? (
            <View style={{ flexDirection: 'row', gap: sp.sm }}>
              <Button title="Edit profile" size="sm" onPress={() => router.push('/settings')} style={{ flex: 1 }} />
              <Button title="Share" size="sm" kind="secondary" onPress={share} style={{ flex: 1 }} />
            </View>
          ) : actions}
          <View style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={{ color: c.ink, fontSize: 25, fontWeight: '800', letterSpacing: -0.4 }}>{p.full_name || 'New member'}</Text>
              <Badge label={p.plan === 'free' ? 'Member' : p.plan === 'pro' ? 'Pro' : 'Business'} tone="blue" />
              {p.kyc_verified ? <Badge label="KYC verified" tone="gain" /> : null}
            </View>
            {p.headline ? <Text style={{ color: c.muted, fontSize: 14.5, lineHeight: 20 }}>{p.headline}</Text> : null}
            <Text style={{ color: c.faint, fontSize: 12.5 }}>{[p.location, p.username ? '@' + p.username : ''].filter(Boolean).join('  ·  ')}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
            {p.website ? <Chip label={`↗ ${p.website.replace('https://', '')}`} onPress={() => Linking.openURL(p.website).catch(() => {})} /> : null}
            {p.linkedin ? <Chip label="↗ LinkedIn" onPress={() => Linking.openURL(p.linkedin).catch(() => {})} /> : null}
            {p.x_handle ? <Chip label={`↗ X @${p.x_handle}`} onPress={() => Linking.openURL(`https://x.com/${p.x_handle}`).catch(() => {})} /> : null}
          </View>
          <View style={{ flexDirection: 'row', gap: sp.sm, flexWrap: 'wrap' }}>
            <StatTile label="Connections" value={String(stats.connections)} style={tile} onPress={own ? () => router.push('/network') : undefined} />
            <StatTile label="Followers" value={String(stats.followers)} style={tile} />
            <StatTile label="Posts" value={String(stats.posts)} style={tile} />
            <StatTile label="Reputation" value={String(stats.reputation)} style={tile} />
            {showInvestors ? <StatTile label="Investors" value={String(stats.investors)} style={tile} sub={own ? (p.show_investor_count ? 'Public' : 'Only you') : undefined} /> : null}
          </View>
        </View>
      </View>

      <Segmented value={tab} onChange={setTab} options={(own && !pub ? [['overview', 'Overview'], ['posts', `Posts ${stats.posts}`], ['activity', 'Activity'], ['achievements', 'Achievements']] : [['overview', 'Overview'], ['posts', `Posts ${stats.posts}`], ['achievements', 'Achievements']]) as [typeof tab, string][]} />

      {tab === 'overview' ? (
        <>
          {own && !pub && strength < 100 ? (
            <Card style={{ gap: sp.sm }}>
              <SectionHeader title="Profile strength" caption={`${strength}% complete`} action="Improve" onAction={() => router.push('/settings')} />
              <View style={{ height: 6, borderRadius: 3, backgroundColor: c.active }}><View style={{ height: 6, borderRadius: 3, width: `${strength}%`, backgroundColor: strength >= 75 ? c.gain : c.amethyst }} /></View>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>{checks.filter((x) => !x[1]).map(([l]) => <Badge key={l} label={`Add ${l.toLowerCase()}`} />)}</View>
            </Card>
          ) : null}
          <Card>
            <SectionHeader title="About" />
            <Text style={{ color: c.muted, lineHeight: 21 }}>{p.bio || (own && !pub ? 'Tell people what you do. Add it in Edit profile.' : 'No bio yet.')}</Text>
            {p.open_to.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><Text style={{ color: c.faint, fontSize: 12.5 }}>Open to</Text>{p.open_to.map((x) => <Badge key={x} label={x} tone="blue" />)}</View> : null}
            {p.skills.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}><Text style={{ color: c.faint, fontSize: 12.5 }}>Skills</Text>{p.skills.map((x) => <Badge key={x} label={x} />)}</View> : null}
          </Card>
          <Card style={{ gap: 0 }}>
            <SectionHeader title="Experience" action={own && !pub ? 'Edit' : undefined} onAction={() => router.push('/settings')} />
            <View style={{ height: sp.sm }} />
            {exp.length === 0 ? <Text style={{ color: c.faint }}>No experience added.</Text> : exp.map((e, i) => (
              <ListRow key={e.id} first={i === 0} lead={e.org} title={e.title} subtitle={`${e.org}${e.started ? ' · ' + e.started + ' to ' + (e.ended || 'Present') : ''}${e.description ? '\n' + e.description : ''}`} />
            ))}
          </Card>
        </>
      ) : null}
      {tab === 'posts' ? (posts.length === 0 ? <Empty title="No posts yet" body={own ? 'Share an update from Home.' : 'Nothing posted yet.'} /> : posts.map((x) => <PostCard key={x.id} post={x} bookmarked={!!bookmarks?.has(x.id)} onChanged={onChanged} onHide={onChanged} />)) : null}
      {tab === 'activity' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Recent activity" caption="Visible only to you" action="Full history" onAction={() => router.push('/notifications')} />
          <View style={{ height: sp.sm }} />
          {(activity ?? []).length === 0 ? <Text style={{ color: c.faint }}>Nothing yet.</Text> : activity!.map((a, i) => <ListRow key={a.id} first={i === 0} title={a.title} subtitle={ago(a.created_at)} />)}
        </Card>
      ) : null}
      {tab === 'achievements' ? (
        <Card style={{ gap: 0 }}>
          <SectionHeader title="Badges" caption={`${badges.filter((b) => b[1]).length} of ${badges.length} earned · reputation ${stats.reputation}`} />
          <View style={{ height: sp.sm }} />
          {badges.map(([t, on, d], i) => <ListRow key={t} first={i === 0} title={t} subtitle={d} right={<Badge label={on ? 'Earned' : 'Locked'} tone={on ? 'gain' : 'neutral'} />} />)}
          <Text style={{ color: c.faint, fontSize: 11.5, marginTop: sp.sm }}>Reputation: 10 per post, 5 per connection, 2 per reaction received.</Text>
        </Card>
      ) : null}
    </>
  );
}
