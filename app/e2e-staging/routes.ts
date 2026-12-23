import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MODULES } from '../src/lib/ops';
import { world } from './people';

// The list of screens, read from the app folder, so a new screen is tested by itself.
const ROOT = join(__dirname, '..', 'app');
const IDS: Record<string, string> = { campaign: world.round, community: world.cm, company: world.co, 'company-intel': world.co, course: 'finance-basics', event: world.ev, idea: world.idea, investment: world.inv, job: world.job, listing: (world as { listing?: string }).listing ?? 'none', messages: world.ids.founder, person: world.ids.founder, post: world.po };
export function allRoutes(): string[] {
  const out: string[] = [];
  const walk = (dir: string, base: string) => {
    for (const f of readdirSync(dir)) {
      const full = join(dir, f);
      if (statSync(full).isDirectory()) { walk(full, /^\(.*\)$/.test(f) ? base : `${base}/${f}`); continue; }
      if (!f.endsWith('.tsx') || f.startsWith('_')) continue;
      const name = f.replace('.tsx', '');
      const parent = base.split('/').filter(Boolean)[0] ?? '';
      if (name === '[module]') { out.push(...MODULES.map((m) => `${base}/${m.key}`)); continue; }
      out.push(name === 'index' ? base || '/' : name === '[id]' ? `${base}/${IDS[parent]}` : `${base}/${name}`);
    }
  };
  walk(ROOT, '');
  return [...new Set(out)].sort();
}

