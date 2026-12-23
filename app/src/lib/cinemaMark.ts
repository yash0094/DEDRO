/** The DEDRO mark as a browser image, for the opening and the mode change (website only). */
export function logoImage() {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const asset = require('../../assets/logo-d.png') as string | { uri?: string; default?: string };
  const img = new window.Image();
  img.src = typeof asset === 'string' ? asset : asset.uri ?? asset.default ?? '';
  return img;
}
