export const C2 = (s) => [...s].reduce((h, c) => ((h * 31 + c.charCodeAt(0)) | 0), 7);
