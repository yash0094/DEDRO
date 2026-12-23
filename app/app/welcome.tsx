import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LogoMark } from '../src/components/Logo';
import { Badge, Button } from '../src/components/ui';
import { bp, c, MAX_W, num, r, sp } from '../src/theme';

/*
 * Public landing page for the website. Signed-out visitors see this first; "Get started" opens sign-in.
 * Everything on it is static marketing text. The preview card is an illustration with fictional numbers, and says so.
 */
const FEATURES: [string, string, string][] = [
  ['Finance', 'Portfolio, wallet and analytics', 'Record investments, track allocation and returns, and practise with a demo wallet that follows real wallet limits.'],
  ['Business', 'Companies, ventures and capital', 'Browse approved companies, follow startups by stage, and pledge demo money to fundraising rounds.'],
  ['Careers', 'Roles with a clear pipeline', 'Apply in a tap and follow every application through six stages. Companies hire from the same screen.'],
  ['Network', 'People, messages and communities', 'Connect with people, chat with your connections, join communities and book events.'],
  ['AI', 'An assistant with workspaces', 'Research briefs, document summaries, finance and business help, with your chats saved on your device.'],
  ['Learning', 'Short courses that stick', 'Startup finance, valuation and pitching in plain words, with progress and certificates.'],
];
const STEPS: [string, string][] = [
  ['Create your account', 'Start with just your name, or use email or Google. A security check keeps bots out.'],
  ['Follow and explore', 'Follow companies you like. Your Home dashboard fills with their updates, roles and events.'],
  ['Act and track', 'Apply, book, connect or record an investment. Portfolio and Inbox keep score.'],
];
const SECURITY: [string, string][] = [
  ['Row-level security', 'Every table in the database checks who you are before showing or changing a row.'],
  ['Bot protection', 'Sign-in and sign-up pass a Cloudflare check.'],
  ['Limits in the database', 'Wallet limits are enforced on the server, not just on the screen.'],
  ['No sensitive IDs', 'DEDRO never asks for bank account, card, Aadhaar or PAN numbers.'],
];
const FAQ: [string, string][] = [
  ['Is the money real?', 'No. DEDRO is a demo product. The wallet uses simulated money, and nothing is paid in or out.'],
  ['Are the companies real?', 'Companies are registered by their owners and approved by DEDRO admins before they appear. Some sample pages use fictional data and are labelled "Demo".'],
  ['Does DEDRO give investment advice?', 'No. DEDRO helps you discover companies and track what you record. Nothing on DEDRO is financial advice.'],
  ['Is there a phone app?', 'Yes, an Android app is in testing. The website and the app share the same account.'],
  ['Are market prices live?', 'No. Markets, the ticker and watchlist prices are simulated and labelled so.'],
  ['What does it cost?', 'Viewing is free. Premium plans are planned, and nothing is charged today.'],
];

export default function Welcome() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= bp.desktop, mid = width >= bp.tablet;
  const narrow = width < 460;   // phones: a tighter tagline, so the top button is never pushed off the screen
  const [open, setOpen] = useState<number | null>(0);
  const pad = wide ? sp.xxl : sp.lg;
  const section = { width: '100%' as const, maxWidth: MAX_W, alignSelf: 'center' as const, paddingHorizontal: pad };
  const go = () => router.push('/sign-in');
  const scroller = useRef<ScrollView>(null);
  const featuresY = useRef(0);

  return (
    <ScrollView ref={scroller} style={{ flex: 1, backgroundColor: c.obsidian }} contentContainerStyle={{ paddingBottom: insets.bottom + sp.xxl }}>
      {/* Top bar */}
      <View style={{ paddingTop: insets.top, backgroundColor: c.midnight, borderBottomWidth: 0, borderBottomColor: c.lineSubtle }}>
        <View style={[section, { height: 60, flexDirection: 'row', alignItems: 'center', gap: sp.md }]}>
          <LogoMark size={30} />
          <View style={{ flexShrink: 1 }}><Text style={{ color: c.ink, fontSize: 15, fontWeight: '800', letterSpacing: 4.5 }}>DEDRO</Text><Text style={{ color: c.faint, fontSize: narrow ? 8 : 9, fontWeight: '600', letterSpacing: narrow ? 0.6 : 1.6, marginTop: 1 }}>THE INTEGRATED WORLD OF BUSINESS</Text></View>
          <View style={{ flex: 1 }} />
          {mid ? <Text onPress={go} style={{ color: c.muted, fontWeight: '600', fontSize: 14, paddingHorizontal: sp.sm }}>Sign in</Text> : null}
          <Button title="Get started" size="sm" onPress={go} style={{ flexShrink: 0 }} />
        </View>
      </View>

      {/* Hero */}
      <View style={[section, { paddingTop: wide ? 72 : 40, paddingBottom: wide ? 56 : 32, flexDirection: wide ? 'row' : 'column', gap: wide ? 56 : 32, alignItems: wide ? 'center' : 'stretch' }]}>
        <View style={{ flex: wide ? 1.05 : undefined, gap: sp.lg }}>
          <View style={{ alignSelf: 'flex-start' }}><Badge label="Demo product · simulated money" tone="caution" /></View>
          <Text style={{ color: c.amethystBright, fontSize: 13, fontWeight: '700', letterSpacing: 2.2, textTransform: 'uppercase' }}>The integrated world of business</Text>
          <Text accessibilityRole="header" style={{ color: c.ink, fontSize: wide ? 52 : 36, lineHeight: wide ? 58 : 42, fontWeight: '800', letterSpacing: -1.2 }}>
            Discover companies.{'\n'}Work, invest and grow.
          </Text>
          <Text style={{ color: c.muted, fontSize: wide ? 18 : 16, lineHeight: wide ? 28 : 24, maxWidth: 560 }}>
            DEDRO brings businesses, careers, events and your portfolio into one calm, data-first dashboard. Built in Bengaluru for students, founders and early investors.
          </Text>
          <View style={{ flexDirection: 'row', gap: sp.md, flexWrap: 'wrap' }}>
            <Button title="Get started, it's free" onPress={go} style={{ minWidth: 200 }} />
            <Button title="See features" kind="secondary" onPress={() => scroller.current?.scrollTo({ y: featuresY.current - 16, animated: true })} style={{ minWidth: 150 }} />
          </View>
          <Text style={{ color: c.faint, fontSize: 12.5 }}>No card needed. Start with just your name.</Text>
        </View>

        {/* Product preview: illustration with fictional numbers */}
        <View style={{ flex: wide ? 1 : undefined, backgroundColor: c.surface, borderRadius: r.lg, borderWidth: 0, borderColor: c.line, padding: sp.lg, gap: sp.md }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: c.faint, fontSize: 12, fontWeight: '600' }}>{new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
            <Badge label="Illustration" />
          </View>
          <Text style={{ color: c.ink, fontSize: 22, fontWeight: '800' }}>Good evening, Aarav</Text>
          <View style={{ flexDirection: 'row', gap: sp.sm }}>
            {[['Net worth', '₹68.2 L', '+0.05% today'], ['Cash', '₹8.43 L', 'Demo wallet']].map(([l, v, s]) => (
              <View key={l} style={{ flex: 1, backgroundColor: c.input, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, padding: sp.md, gap: 3 }}>
                <Text style={{ color: c.faint, fontSize: 11.5 }}>{l}</Text>
                <Text style={[{ color: c.ink, fontSize: 19, fontWeight: '800' }, num]}>{v}</Text>
                <Text style={{ color: l === 'Net worth' ? c.gain : c.faint, fontSize: 11 }}>{s}</Text>
              </View>
            ))}
          </View>
          <View style={{ height: 90, backgroundColor: c.input, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, overflow: 'hidden', flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 10, gap: 5, paddingBottom: 10 }}>
            {[28, 34, 30, 42, 38, 50, 46, 58, 55, 64, 60, 72].map((h, i) => (
              <View key={i} style={{ flex: 1, height: h, borderRadius: 3, backgroundColor: i === 11 ? c.amethystBright : c.amethystDeep }} />
            ))}
          </View>
          {[['Orbit Mobility', 'Raising seed · Bengaluru'], ['Product analyst', 'Atlas Innovations · Hybrid']].map(([t, s]) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: sp.md, borderTopWidth: 0, borderTopColor: c.lineSubtle, paddingTop: sp.md }}>
              <View style={{ width: 32, height: 32, borderRadius: r.sm, backgroundColor: c.active, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.ice, fontWeight: '700', fontSize: 12 }}>{t.slice(0, 2).toUpperCase()}</Text></View>
              <View style={{ flex: 1 }}><Text style={{ color: c.ink, fontWeight: '600', fontSize: 13.5 }}>{t}</Text><Text style={{ color: c.faint, fontSize: 12 }}>{s}</Text></View>
            </View>
          ))}
          <Text style={{ color: c.faint, fontSize: 11 }}>Fictional names and numbers, for illustration.</Text>
        </View>
      </View>

      {/* Trust strip */}
      <View style={{ borderTopWidth: 0, borderBottomWidth: 0, borderColor: c.lineSubtle, backgroundColor: c.midnight }}>
        <View style={[section, { paddingVertical: sp.lg, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: sp.lg }]}>
          {['Admin-approved companies', 'Database-level security', 'Simulated money only', 'Web and Android'].map((t) => (
            <Text key={t} style={{ color: c.muted, fontSize: 13, fontWeight: '600' }}>✓  {t}</Text>
          ))}
        </View>
      </View>

      {/* Features */}
      <View onLayout={(e) => { featuresY.current = e.nativeEvent.layout.y; }} style={[section, { paddingTop: 64, gap: sp.xl }]}>
        <View style={{ gap: sp.sm, maxWidth: 640 }}>
          <Text style={{ color: c.amethystBright, fontSize: 12.5, fontWeight: '800', letterSpacing: 1.5 }}>WHAT YOU CAN DO</Text>
          <Text style={{ color: c.ink, fontSize: wide ? 34 : 26, fontWeight: '800', letterSpacing: -0.6 }}>One ecosystem for business, work and capital</Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: sp.lg }}>
          {FEATURES.map(([k, t, d]) => (
            <View key={k} style={{ flexBasis: wide ? '31%' : mid ? '47%' : '100%', flexGrow: 1, backgroundColor: c.surface, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, padding: sp.xl - 4, gap: sp.sm }}>
              <Text style={{ color: c.amethystBright, fontSize: 12, fontWeight: '800', letterSpacing: 1 }}>{k.toUpperCase()}</Text>
              <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700', lineHeight: 23 }}>{t}</Text>
              <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>{d}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* How it works */}
      <View style={[section, { paddingTop: 64, gap: sp.xl }]}>
        <Text style={{ color: c.ink, fontSize: wide ? 34 : 26, fontWeight: '800', letterSpacing: -0.6 }}>How it works</Text>
        <View style={{ flexDirection: mid ? 'row' : 'column', gap: sp.lg }}>
          {STEPS.map(([t, d], i) => (
            <View key={t} style={{ flex: 1, gap: sp.sm, borderTopWidth: 0, borderTopColor: i === 0 ? c.amethyst : c.line, paddingTop: sp.lg }}>
              <Text style={[{ color: c.faint, fontSize: 13, fontWeight: '800' }, num]}>0{i + 1}</Text>
              <Text style={{ color: c.ink, fontSize: 17, fontWeight: '700' }}>{t}</Text>
              <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>{d}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* Security */}
      <View style={[section, { paddingTop: 64 }]}>
        <View style={{ backgroundColor: c.surface, borderRadius: r.lg, borderWidth: 0, borderColor: c.line, padding: wide ? sp.xxl : sp.xl - 4, gap: sp.xl, flexDirection: wide ? 'row' : 'column' }}>
          <View style={{ flex: wide ? 0.8 : undefined, gap: sp.sm }}>
            <Text style={{ color: c.amethystBright, fontSize: 12.5, fontWeight: '800', letterSpacing: 1.5 }}>SECURITY</Text>
            <Text style={{ color: c.ink, fontSize: wide ? 30 : 24, fontWeight: '800', letterSpacing: -0.5 }}>Safe by design, not by promise</Text>
            <Text style={{ color: c.muted, fontSize: 14.5, lineHeight: 22 }}>Rules live in the database itself, so they hold even if someone skips the app.</Text>
          </View>
          <View style={{ flex: wide ? 1.2 : undefined, flexDirection: 'row', flexWrap: 'wrap', gap: sp.md }}>
            {SECURITY.map(([t, d]) => (
              <View key={t} style={{ flexBasis: mid ? '47%' : '100%', flexGrow: 1, backgroundColor: c.input, borderRadius: r.md, borderWidth: 0, borderColor: c.lineSubtle, padding: sp.lg, gap: 6 }}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 14.5 }}>{t}</Text>
                <Text style={{ color: c.faint, fontSize: 13, lineHeight: 19 }}>{d}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* FAQ */}
      <View style={[section, { paddingTop: 64, gap: sp.lg, maxWidth: 820 }]}>
        <Text style={{ color: c.ink, fontSize: wide ? 34 : 26, fontWeight: '800', letterSpacing: -0.6 }}>Questions</Text>
        <View style={{ borderTopWidth: 0, borderTopColor: c.lineSubtle }}>
          {FAQ.map(([q, a], i) => (
            <Pressable key={q} onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button" aria-expanded={open === i}
              style={{ borderBottomWidth: 0, borderBottomColor: c.lineSubtle, paddingVertical: sp.lg, gap: sp.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: sp.md }}>
                <Text style={{ color: c.ink, fontWeight: '700', fontSize: 15.5, flex: 1 }}>{q}</Text>
                <Text style={{ color: c.faint, fontSize: 18 }}>{open === i ? '−' : '+'}</Text>
              </View>
              {open === i ? <Text style={{ color: c.muted, fontSize: 14, lineHeight: 21 }}>{a}</Text> : null}
            </Pressable>
          ))}
        </View>
      </View>

      {/* Call to action */}
      <View style={[section, { paddingTop: 64 }]}>
        <View style={{ borderRadius: r.lg, borderWidth: 0, borderColor: c.amethystDeep, backgroundColor: c.surface2, padding: wide ? 48 : sp.xl, alignItems: 'center', gap: sp.lg }}>
          <Text style={{ color: c.ink, fontSize: wide ? 32 : 24, fontWeight: '800', textAlign: 'center', letterSpacing: -0.5 }}>Start exploring DEDRO</Text>
          <Text style={{ color: c.muted, fontSize: 15, textAlign: 'center', maxWidth: 480 }}>Free to join. Your account works on the website and the Android app.</Text>
          <Button title="Get started" onPress={go} style={{ minWidth: 220 }} />
        </View>
      </View>

      {/* Footer */}
      <View style={[section, { paddingTop: 48, gap: sp.md }]}>
        <View style={{ flexDirection: mid ? 'row' : 'column', justifyContent: 'space-between', gap: sp.lg, borderTopWidth: 0, borderTopColor: c.lineSubtle, paddingTop: sp.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: sp.sm }}>
            <LogoMark size={24} />
            <View><Text style={{ color: c.muted, fontWeight: '800', letterSpacing: 3.5, fontSize: 13 }}>DEDRO</Text><Text style={{ color: c.faint, fontSize: 9, fontWeight: '600', letterSpacing: 1.6, marginTop: 1 }}>THE INTEGRATED WORLD OF BUSINESS</Text></View>
          </View>
          <View style={{ flexDirection: 'row', gap: sp.xl, flexWrap: 'wrap' }}>
            <Text onPress={() => router.push('/privacy')} style={{ color: c.faint, fontSize: 13 }}>Privacy</Text>
            <Text onPress={() => router.push('/terms')} style={{ color: c.faint, fontSize: 13 }}>Terms</Text>
            <Text onPress={() => router.push('/refunds')} style={{ color: c.faint, fontSize: 13 }}>Refunds</Text>
            <Text onPress={() => router.push('/contact')} style={{ color: c.faint, fontSize: 13 }}>Contact</Text>
          </View>
        </View>
        <Text style={{ color: c.faint, fontSize: 12, lineHeight: 18 }}>
          DEDRO is a demo product. Money in the wallet is simulated. Nothing on DEDRO is investment advice. Company registration in progress.
        </Text>
      </View>
    </ScrollView>
  );
}
