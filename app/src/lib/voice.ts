import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

// Intro sound. Phone app: the phone says "Welcome to DEDRO" with its own free text-to-speech voice.
// Website: a short coin-and-bell chime made in the browser (no sound file is downloaded).
// It only plays after a tap, and people can turn it off on the opening screen or in Settings.
const KEY = 'dedro.welcomeVoice';

export async function isVoiceOn(): Promise<boolean> {
  try { return (await AsyncStorage.getItem(KEY)) !== 'off'; } catch { return true; }
}

export async function setVoiceOn(on: boolean) {
  try { await AsyncStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* ignore */ }
}

export async function speakWelcome() {
  if (Platform.OS === 'web') return;
  try {
    if (!(await isVoiceOn())) return;
    Speech.speak('Welcome to DEDRO', { language: 'en-US', rate: 0.92, pitch: 1.0 });
  } catch { /* voice is a bonus; never break the app */ }
}

/** Coin "ting" then a soft bank bell. Web only; built from two sine tones, so nothing is downloaded. */
function chime() {
  const AC = (globalThis as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
    ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  const ctx = new AC();
  const tone = (freq: number, start: number, dur: number, vol: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, ctx.currentTime + start);
    g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + start + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + start + dur);
    o.connect(g).connect(ctx.destination);
    o.start(ctx.currentTime + start); o.stop(ctx.currentTime + start + dur + 0.05);
  };
  tone(2093, 0, 0.18, 0.12); tone(3136, 0.06, 0.22, 0.07);   // coin
  tone(880, 0.22, 1.4, 0.09); tone(1320, 0.22, 1.1, 0.04);   // bell
  setTimeout(() => ctx.close().catch(() => {}), 2200);
}

/** Plays the intro sound if it is switched on. Call only from a tap. */
export async function playIntroSound() {
  try {
    if (!(await isVoiceOn())) return;
    if (Platform.OS === 'web') chime();
    else Speech.speak('Welcome to DEDRO', { language: 'en-US', rate: 0.92, pitch: 1.0 });
  } catch { /* sound is a bonus; never break the app */ }
}
