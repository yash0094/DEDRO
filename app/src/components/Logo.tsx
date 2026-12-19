import Svg, { Path, Rect } from 'react-native-svg';
import { c } from '../theme';

/** DEDRO mark: a blue-outlined tile with a solid D. Vector, so it stays sharp at every size. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32" accessibilityLabel="DEDRO">
      <Rect x={1} y={1} width={30} height={30} rx={8} fill={c.surface} stroke={c.amethyst} strokeWidth={1.6} />
      <Path d="M10 8.5h6.2c4.6 0 7.8 3.1 7.8 7.5s-3.2 7.5-7.8 7.5H10z" fill={c.ice} />
      <Path d="M13.6 12.2v7.6h2.4c2.4 0 4-1.5 4-3.8s-1.6-3.8-4-3.8z" fill={c.surface} />
    </Svg>
  );
}
