import { Tabs } from 'expo-router';
import { BottomNav } from '../../src/components/BottomNav';
import { c } from '../../src/theme';

// Bottom bar: Home · Events · Portfolio (centre, wallet inside) · Ideas · Profile. Discover/Business is a tab too
// (so the bar stays visible there) but is opened from More.
export default function TabsLayout() {
  return (
    <Tabs initialRouteName="index" backBehavior="history" tabBar={(p) => <BottomNav {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.obsidian } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="events" />
      <Tabs.Screen name="portfolio" />
      <Tabs.Screen name="ideas" />
      <Tabs.Screen name="profile" />
      <Tabs.Screen name="hub" />
    </Tabs>
  );
}
