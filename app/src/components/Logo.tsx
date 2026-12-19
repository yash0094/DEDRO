import { Image } from 'react-native';

/** DEDRO mark: the metallic D on a violet grid. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return <Image source={require('../../assets/logo-d.png')} accessibilityLabel="DEDRO" style={{ width: size, height: size, borderRadius: size * 0.22 }} />;
}
