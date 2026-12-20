import { Image } from 'react-native';

/** DEDRO mark: the Quantum Nexus interlocked hexagon. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return <Image source={require('../../assets/logo-d.png')} accessibilityLabel="DEDRO" style={{ width: size, height: size }} />;
}
