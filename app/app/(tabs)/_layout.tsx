import { Tabs } from 'expo-router';
import { BottomNav } from '../../src/components/BottomNav';
import { c } from '../../src/theme';

// Tabs: Portfolio · Discover/Business · Home (opens first) · Profile. The bar shows a different set per mode; everything else is in the menu.
export default function TabsLayout() {
  return (
    <Tabs initialRouteName="index" backBehavior="initialRoute" tabBar={(p) => <BottomNav {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.obsidian } }}>
      <Tabs.Screen name="portfolio" />
      <Tabs.Screen name="index" />
      <Tabs.Screen name="hub" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
