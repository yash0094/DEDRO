import { Tabs } from 'expo-router';
import { BottomNav } from '../../src/components/BottomNav';
import { c } from '../../src/theme';

// Three tabs: Portfolio · Home (centre, opens first) · Profile. Everything else is in the menu.
export default function TabsLayout() {
  return (
    <Tabs initialRouteName="index" backBehavior="initialRoute" tabBar={(p) => <BottomNav {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.obsidian } }}>
      <Tabs.Screen name="portfolio" />
      <Tabs.Screen name="index" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
