import { useEvent } from 'expo';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEffect, useRef } from 'react';
import { Image, View } from 'react-native';
import { c } from '../theme';
import { mediaUrl } from '../lib/supabase';

/** One full-screen video. Only the active one plays; neighbours are loaded and paused so the next swipe starts at once. */
export function MotionItem({ uri, cover, active, paused, muted, height, width, onWatched, onFail }: {
  uri: string; muted: boolean; cover?: string | null; active: boolean; paused: boolean; height: number; width: number;
  onWatched: (ms: number, done: boolean) => void; onFail: () => void;
}) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = false; p.bufferOptions = { preferredForwardBufferDuration: 6 }; });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const ms = useRef(0), done = useRef(false), was = useRef(false);

  useEffect(() => { player.muted = muted; }, [muted, player]);

  useEffect(() => {
    if (status === 'error') onFail();
  }, [status, onFail]);

  useEffect(() => {
    if (active && !paused) { try { player.play(); } catch { /* player already released */ } } else { try { player.pause(); } catch { /* released */ } }
  }, [active, paused, player]);

  // entering: start from 0; leaving: report how long it was watched
  useEffect(() => {
    if (active) { ms.current = 0; done.current = false; was.current = true; try { player.currentTime = 0; } catch { /* released */ } }
    else if (was.current) { was.current = false; onWatched(ms.current, done.current); }
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  // count only time that is really playing
  useEffect(() => {
    if (!active || paused) return;
    const t = setInterval(() => {
      ms.current += 500;
      const d = player.duration;
      if (d > 0 && ms.current >= d * 900) done.current = true;
    }, 500);
    return () => clearInterval(t);
  }, [active, paused, player]);

  useEffect(() => () => { if (was.current) onWatched(ms.current, done.current); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ width, height, backgroundColor: '#000' }} pointerEvents="none">
      {cover && status !== 'readyToPlay' ? <Image source={{ uri: mediaUrl(cover) }} style={{ position: 'absolute', width, height, opacity: 0.8 }} resizeMode="cover" /> : null}
      <VideoView player={player} nativeControls={false} contentFit="cover" style={{ width, height, backgroundColor: c.obsidian }} allowsPictureInPicture={false} />
    </View>
  );
}
