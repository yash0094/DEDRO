import qrcode from 'qrcode-generator';
import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

/** Draws a QR code. Pure drawing, no network. Black squares on white, with a quiet border so phones can read it. */
export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(value);
    qr.make();
    const count = qr.getModuleCount();
    let path = '';
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (qr.isDark(y, x)) path += `M${x + 2} ${y + 2}h1v1h-1z`;   // 2-module quiet border
      }
    }
    return { d: path, n: count + 4 };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`}>
      <Rect x={0} y={0} width={n} height={n} fill="#FFFFFF" />
      <Path d={d} fill="#000000" />
    </Svg>
  );
}

/** What a DEDRO payment QR holds: only the username. Never an amount, never money details. */
export const payQrValue = (username: string) => `dedro://pay/${username}`;
export const parsePayQr = (text: string): string | null => {
  const m = /^dedro:\/\/pay\/([a-z0-9_.]{3,30})$/.exec(text.trim());
  return m ? m[1] : null;
};
