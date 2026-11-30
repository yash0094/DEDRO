import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '../../src/components/Header';
import { Button, ErrorText, st } from '../../src/components/ui';
import { useUserId } from '../../src/lib/auth';
import { errorText, supabase } from '../../src/lib/supabase';
import { c } from '../../src/theme';

type Msg = { id: string; sender_id: string; body: string; created_at: string };

export default function Chat() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const uid = useUserId();
  const insets = useSafeAreaInsets();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const list = useRef<FlatList<Msg>>(null);

  useEffect(() => {
    supabase.from('messages').select('id,sender_id,body,created_at').eq('connection_id', id).order('created_at').limit(200)
      .then(({ data }) => setMsgs(data ?? []));
    // Realtime: enable replication for public.messages in the Supabase dashboard.
    const ch = supabase.channel(`chat-${id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `connection_id=eq.${id}` },
        (p) => setMsgs((m) => (m.some((x) => x.id === (p.new as Msg).id) ? m : [...m, p.new as Msg])))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  async function send() {
    const body = text.trim();
    if (!body) return;
    setText('');
    const { data, error } = await supabase.from('messages').insert({ connection_id: id, sender_id: uid, body }).select().single();
    if (error) { setErr(errorText(error)); setText(body); return; }
    setMsgs((m) => (m.some((x) => x.id === data.id) ? m : [...m, data]));
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.obsidian, paddingTop: insets.top }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header variant="inner" title="Chat" />
      <FlatList ref={list} data={msgs} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 16, gap: 8 }}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: false })}
        renderItem={({ item }) => (
          <View style={{ alignSelf: item.sender_id === uid ? 'flex-end' : 'flex-start', maxWidth: '80%', backgroundColor: item.sender_id === uid ? c.amethyst : c.surface2, borderRadius: 16, padding: 10 }}>
            <Text style={{ color: c.ink }}>{item.body}</Text>
          </View>
        )} />
      <ErrorText text={err} />
      <View style={{ flexDirection: 'row', gap: 8, padding: 12, paddingBottom: insets.bottom + 12 }}>
        <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={c.muted} style={[st.input, { flex: 1 }]} maxLength={2000} />
        <Button title="Send" onPress={send} disabled={!text.trim()} />
      </View>
    </KeyboardAvoidingView>
  );
}
