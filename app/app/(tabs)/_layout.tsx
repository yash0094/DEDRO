import { Tabs } from 'expo-router';
import { BottomNav } from '../../src/components/BottomNav';
import { c } from '../../src/theme';

// Bottom bar: Home · Events · Meetups (DEDRO Special) · Ideas · Wallet. Portfolio, Discover/Business and Profile are tabs too
// (so the bar stays visible there) but are opened from More, not from the bar.
export default function TabsLayout() {
  return (
    <Tabs initialRouteName="index" backBehavior="history" tabBar={(p) => <BottomNav {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.obsidian } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="events" />
      <Tabs.Screen name="meetups" />
      <Tabs.Screen name="ideas" />
      <Tabs.Screen name="wallet" />
      <Tabs.Screen name="portfolio" />
      <Tabs.Screen name="hub" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
