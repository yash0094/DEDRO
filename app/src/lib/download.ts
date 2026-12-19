import { Platform, Share } from 'react-native';
/** Saves text as a file on the website; on phones opens the share sheet with the text. */
export function download(name: string, text: string, type = 'text/plain') {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  } else Share.share({ title: name, message: text }).catch(() => {});
}
