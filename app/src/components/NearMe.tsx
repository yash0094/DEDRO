import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { distanceKm, getCurrentCoords, type Coords } from '../lib/geo';
import { c } from '../theme';
import { StoryRow } from './StoryRow';
import { Button } from './ui';

export type NearCompany = { id: string; name: string; logo_path: string | null; verified: boolean; lat?: number | null; lng?: number | null };
const RADIUS_KM = 25;

/** "Businesses near me": asks for location only when the user taps, never on app start. */
export function NearMe({ companies }: { companies: NearCompany[] }) {
  const [state, setState] = useState<'idle' | 'asking' | 'denied' | 'ready'>('idle');
  const [me, setMe] = useState<Coords | null>(null);

  async function ask() {
    setState('asking');
    const pos = await getCurrentCoords();
    if (!pos) return setState('denied');
    setMe(pos); setState('ready');
  }

  const withPlace = companies.filter((co) => typeof co.lat === 'number' && typeof co.lng === 'number');
  const near = me
    ? withPlace
        .map((co) => ({ co, km: distanceKm(me, { lat: co.lat as number, lng: co.lng as number }) }))
        .filter((x) => x.km <= RADIUS_KM)
        .sort((a, b) => a.km - b.km)
    : [];

  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: c.ink, fontSize: 14.5, fontWeight: '700' }}>Businesses near me</Text>
      {state === 'ready' ? (
        near.length ? (
          <StoryRow items={near.map(({ co, km }) => ({
            id: co.id, name: `${co.name} · ${km < 1 ? '<1' : Math.round(km)} km`, image_path: co.logo_path, verified: co.verified,
            onPress: () => router.push(`/company/${co.id}`),
          }))} />
        ) : (
          <Text style={{ color: c.muted, lineHeight: 18.5 }}>No registered businesses within {RADIUS_KM} km yet.</Text>
        )
      ) : (
        <>
          <Text style={{ color: c.muted, lineHeight: 18.5 }}>
            {state === 'denied'
              ? 'Location is off or unavailable. Allow location in your browser or phone settings, then try again.'
              : 'Allow location once to see verified businesses around you. Your location is used on your device only and is not stored.'}
          </Text>
          <Button title={state === 'asking' ? 'Finding you…' : 'Show businesses near me'} kind="ghost" onPress={ask} busy={state === 'asking'} />
        </>
      )}
    </View>
  );
}
