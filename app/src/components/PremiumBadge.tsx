import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { c } from '../theme';

/** Premium crown. Shown only to users who have premium, and only on Work & Earn and Community. */
export function PremiumBadge({ size = 40 }: { size?: number }) {
  const { userId: uid } = useAuth();
  const [premium, setPremium] = useState(false);

  useEffect(() => {
    if (!uid) return;
    supabase.from('profiles').select('is_premium').eq('id', uid).single().then(({ data }) => setPremium(!!data?.is_premium));
  }, [uid]);

  if (!premium) return null;
  return (
    <View
      accessibilityLabel="Premium member"
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: c.amethystBright, alignItems: 'center', justifyContent: 'center', backgroundColor: c.amethystDeep }}
    >
      <Svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill={c.amethystBright}>
        <Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" />
      </Svg>
    </View>
  );
}
