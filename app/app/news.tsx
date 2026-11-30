import { useEffect, useState } from 'react';
import { Pressable, Text } from 'react-native';
import { Header } from '../src/components/Header';
import { Card, Empty, Loading, Screen } from '../src/components/ui';
import { supabase } from '../src/lib/supabase';
import { c } from '../src/theme';

type Article = { id: string; title: string; source_name: string; published_at: string | null; summary: string };

/** Daily business news, read inside the app — no redirect to other sites. */
export default function News() {
  const [items, setItems] = useState<Article[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('news_articles').select('id,title,source_name,published_at,summary').order('published_at', { ascending: false, nullsFirst: false }).limit(50)
      .then(({ data }) => setItems(data ?? []));
  }, []);

  return (
    <Screen header={<Header variant="inner" title="Business news" />} withNav={false}>
      {items === null ? <Loading /> : items.length === 0 ? (
        <Empty title="No news yet" body="Today's business stories appear here once the daily news job has run." />
      ) : items.map((a) => (
        <Card key={a.id}>
          <Pressable onPress={() => setOpen(open === a.id ? null : a.id)} style={{ gap: 6 }}>
            <Text style={{ color: c.ink, fontWeight: '700', fontSize: 16, lineHeight: 22 }}>{a.title}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>{a.source_name}{a.published_at ? ` · ${new Date(a.published_at).toLocaleDateString('en-IN', { dateStyle: 'medium' })}` : ''}</Text>
            <Text style={{ color: c.ink, lineHeight: 21 }} numberOfLines={open === a.id ? undefined : 3}>{a.summary}</Text>
            <Text style={{ color: c.amethystBright, fontSize: 12 }}>{open === a.id ? 'Show less' : 'Read summary'}</Text>
          </Pressable>
        </Card>
      ))}
    </Screen>
  );
}
