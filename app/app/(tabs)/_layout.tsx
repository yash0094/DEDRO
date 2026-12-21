import { Tabs } from 'expo-router';
import { BottomNav } from '../../src/components/BottomNav';
import { c } from '../../src/theme';

// Bottom bar: VAULT (portfolio) · CIRCLE · CORE (home, centre) · CREDO (profile). Events, Ideas and Discover/Business are tabs too
// (so the bar stays visible there) but are opened from inside CIRCLE, CORE or More.
export default function TabsLayout() {
  return (
    <Tabs initialRouteName="index" backBehavior="history" tabBar={(p) => <BottomNav {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.obsidian } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="portfolio" />
      <Tabs.Screen name="circle" />
      <Tabs.Screen name="events" />
      <Tabs.Screen name="ideas" />
      <Tabs.Screen name="profile" />
      <Tabs.Screen name="hub" />
    </Tabs>
  );
}
