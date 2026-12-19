import * as Location from 'expo-location';

/** Asks for the phone or browser location (only while the app is open; nothing is stored). */
export async function whereAmI(): Promise<[number, number] | 'denied' | 'failed'> {
  try {
    const p = await Location.requestForegroundPermissionsAsync();
    if (p.status !== 'granted') return 'denied';
    const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    return [pos.coords.latitude, pos.coords.longitude];
  } catch { return 'failed'; }
}
