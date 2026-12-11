import { Platform } from 'react-native';

export type Coords = { lat: number; lng: number };

/** Straight-line distance in km between two points (haversine). */
export function distanceKm(a: Coords, b: Coords): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}

const TIMEOUT_MS = 12000;

/**
 * Asks for the current position. Only called after the user taps a button, so the permission prompt is always explained.
 * Phone app: uses expo-location (foreground only, never in the background). Website: uses the browser.
 * Resolves to null if denied, switched off, too slow or unavailable. Never throws, and the position is never stored.
 */
export async function getCurrentCoords(): Promise<Coords | null> {
  if (Platform.OS !== 'web') return nativeCoords();
  return webCoords();
}

async function nativeCoords(): Promise<Coords | null> {
  try {
    const Location = await import('expo-location');
    const perm = await Location.requestForegroundPermissionsAsync();
    if (perm.status !== 'granted') return null;
    if (!(await Location.hasServicesEnabledAsync())) return null;
    const read = Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      .then((p): Coords => ({ lat: p.coords.latitude, lng: p.coords.longitude }));
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), TIMEOUT_MS));
    return await Promise.race([read, timeout]);
  } catch {
    return null;
  }
}

function webCoords(): Promise<Coords | null> {
  return new Promise((resolve) => {
    const geo = (globalThis as { navigator?: { geolocation?: Geolocation } }).navigator?.geolocation;
    if (!geo) return resolve(null);
    geo.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 5 * 60 * 1000 },
    );
  });
}
