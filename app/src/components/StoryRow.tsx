import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { c } from '../theme';
import { mediaUrl } from '../lib/supabase';

export type StoryItem = { id: string; name: string; image_path: string | null; verified?: boolean; onPress: () => void };

/** Instagram-style circular stories: companies on Home, founders on Community. */
export function StoryRow({ items }: { items: StoryItem[] }) {
  if (!items.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingVertical: 4 }}>
      {items.map((it) => (
        <Pressable key={it.id} onPress={it.onPress} style={{ width: 72, alignItems: 'center', gap: 6 }} accessibilityLabel={it.name}>
          <View style={{ width: 68, height: 68, borderRadius: 34, padding: 3, borderWidth: 2, borderColor: c.amethystBright }}>
            {it.image_path ? (
              <Image source={{ uri: mediaUrl(it.image_path) }} style={{ flex: 1, borderRadius: 30 }} />
            ) : (
              <View style={{ flex: 1, borderRadius: 30, backgroundColor: c.amethystDeep, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 18.5 }}>{it.name.slice(0, 1).toUpperCase()}</Text>
              </View>
            )}
            {it.verified ? (
              <View style={{ position: 'absolute', right: -2, bottom: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: c.amethyst, borderWidth: 2, borderColor: c.obsidian, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: c.ink, fontSize: 9, fontWeight: '900' }}>✓</Text>
              </View>
            ) : null}
          </View>
          <Text numberOfLines={1} style={{ color: c.ink, fontSize: 11 }}>{it.name}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}
