import { Tabs } from 'expo-router';
import { BottomNav } from '../../src/components/BottomNav';
import { TAB_ROUTES } from '../../src/lib/tabs';
import { screenBg } from '../../src/lib/modeColours';

// Bottom bar, by environment (see src/lib/tabs.ts): MEMBER = CORE, CIRCLE, EXPLORE, CREDO. INVESTOR = INTEL, DEALS, CAPITAL, CREDO.
// FOUNDER = PULSE, VENTURE, EXECUTE, CREDO. Every page file is registered here so the bar stays visible on all of them.
export default function TabsLayout() {
  return (
    <Tabs initialRouteName="index" backBehavior="history" tabBar={(p) => <BottomNav {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: screenBg } }}>
      {TAB_ROUTES.map((n) => <Tabs.Screen key={n} name={n} />)}
    </Tabs>
  );
}
