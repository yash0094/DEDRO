import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

// Welcome voice: the phone says "Welcome to DEDRO" once when the app opens (Android app only).
// Uses the phone's own free text-to-speech voice. People can turn it off in Settings.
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
