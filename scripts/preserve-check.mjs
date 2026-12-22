// Preservation guard for the ecosystem work. The files below define DEDRO's look, words and navigation.
// They may change only if docs/APPROVED_CHANGES.md names the file with your approval. Every other existing screen file that changed is listed,
// so a reviewer sees exactly what was touched.   node scripts/preserve-check.mjs
import { execSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
const BASE = '6379cef';                                     // the app as it was approved for launch readiness, 22 December 2026
const PROTECTED = ['app/src/theme.ts', 'app/src/components/ui.tsx', 'app/src/components/kit.tsx', 'app/src/components/icons.tsx', 'app/src/components/Header.tsx', 'app/src/components/BottomNav.tsx',
  'app/src/components/Sidebar.tsx', 'app/src/components/ModeSheet.tsx', 'app/src/components/ModeSwitch.tsx', 'app/src/components/Logo.tsx', 'app/src/components/SectionTabs.tsx', 'app/src/lib/tabs.ts',
  'app/src/lib/nav.ts', 'app/src/lib/mode.ts', 'app/src/lib/legal.ts', 'app/app/_layout.tsx', 'app/app/(tabs)/_layout.tsx', 'app/app/menu.tsx', 'app/app/appearance.tsx', 'app/app.json', 'app/assets'];
const changed = execSync(`git diff --name-only ${BASE} -- app`, { encoding: 'utf8' }).split('\n').filter(Boolean);
const added = new Set(execSync(`git diff --name-only --diff-filter=A ${BASE} -- app`, { encoding: 'utf8' }).split('\n').filter(Boolean));
let ok = ''; try { ok = readFileSync('docs/APPROVED_CHANGES.md', 'utf8'); } catch { /* nothing approved yet */ }
const isProt = (f) => PROTECTED.some((p) => f === p || f.startsWith(p + '/'));
const bad = changed.filter((f) => isProt(f) && !ok.includes('`' + f + '`'));
const touched = changed.filter((f) => !added.has(f) && !isProt(f) && /^app\/(app|src)\//.test(f));
console.log(`New files: ${added.size}. Existing app files changed: ${touched.length}${touched.length ? '\n  ' + touched.join('\n  ') : ''}`);
if (bad.length) { console.log(`FAIL  protected files changed without approval:\n  ${bad.join('\n  ')}`); process.exit(1); }
console.log('PASS  no protected file changed without approval');
