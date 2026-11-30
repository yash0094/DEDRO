import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { c } from '../theme';

/** Premium crown. Decorative for now: every feature is free for everyone. */
export function PremiumBadge({ size = 40 }: { size?: number }) {
  return (
    <View
      accessibilityLabel="Premium section"
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: c.amethystBright, alignItems: 'center', justifyContent: 'center', backgroundColor: c.amethystDeep }}
    >
      <Svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill={c.amethystBright}>
        <Path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z" />
      </Svg>
    </View>
  );
}
