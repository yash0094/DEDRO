import Svg, { Path, Rect } from 'react-native-svg';

type P = { color: string; size?: number };
const base = { fill: 'none' as const, strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export const IconScan = ({ color, size = 26 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3" stroke={color} {...base} />
    <Rect x={8} y={8} width={3} height={3} stroke={color} {...base} />
    <Rect x={13} y={8} width={3} height={3} stroke={color} {...base} />
    <Rect x={8} y={13} width={3} height={3} stroke={color} {...base} />
    <Path d="M13.5 14.5h2.5v2" stroke={color} {...base} />
  </Svg>
);
export const IconSend = ({ color, size = 26 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M7 17 17 7M9 7h8v8" stroke={color} {...base} /></Svg>
);
export const IconAdd = ({ color, size = 26 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M12 5v14M5 12h14" stroke={color} {...base} /></Svg>
);
export const IconBank = ({ color, size = 26 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M3 10 12 4l9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18" stroke={color} {...base} /></Svg>
);
export const IconPeople = ({ color, size = 26 }: P) => (
  <Svg width={size} height={size} viewBox="0 0 24 24"><Path d="M16 19v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 19v-1a4 4 0 0 0-3-3.9M15 4.2a3.5 3.5 0 0 1 0 6.6" stroke={color} {...base} /></Svg>
);
