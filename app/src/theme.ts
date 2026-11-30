// DEDRO brand: Royal Amethyst on Obsidian Black.
export const c = {
  obsidian: '#0B0A10',
  surface: '#15121D',
  surface2: '#1E1A29',
  line: '#2C2540',
  amethyst: '#7B4FD0',
  amethystBright: '#A57FF2',
  amethystDeep: '#3E2272',
  ink: '#F4F0FA',
  muted: '#A79FB8',
  gain: '#5FD3A1',
  loss: '#F27A8A',
};

export const r = { sm: 10, md: 16, lg: 22, pill: 999 };
export const s = (n: number) => n * 4;

export const type = {
  brand: { fontSize: 20, fontWeight: '800' as const, letterSpacing: 3, color: c.ink },
  title: { fontSize: 22, fontWeight: '700' as const, color: c.ink },
  body: { fontSize: 15, lineHeight: 22, color: c.ink },
  small: { fontSize: 13, lineHeight: 18, color: c.muted },
};

// Space every scroll view leaves for the floating bottom bar.
export const NAV_CLEARANCE = 104;
