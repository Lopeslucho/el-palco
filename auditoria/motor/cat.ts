import { REAL_CLUBS, REAL_RIVALS } from '/home/user/w-audit-motor/src/engine/clubs.catalog';
import { CLUBS } from '/home/user/w-audit-motor/src/engine';
const names = new Map<string, number>(); const codes = new Map<string, string[]>();
for (const t of [1,2,3,4,5,6] as const) { const arr = REAL_CLUBS[t]; if (arr.length !== 20) console.log('tier', t, 'has', arr.length); for (const c of arr) { names.set(c.name, t); const k = c.code; codes.set(k, [...(codes.get(k) ?? []), c.name]); } }
console.log('clubs', names.size, 'CLUBS ids', CLUBS.length);
for (const [k, v] of codes) if (v.length > 1) console.log('dup code', k, v);
const seen = new Map<string, string>();
for (const [a, b] of REAL_RIVALS) {
  if (!names.has(a)) console.log('rival missing', a); if (!names.has(b)) console.log('rival missing', b);
  if (names.get(a) !== names.get(b)) console.log('rival cross-division', a, b);
  for (const [x, y] of [[a, b], [b, a]] as const) { if (seen.has(x) && seen.get(x) !== y) console.log('club in 2 rivalries', x, seen.get(x), y); seen.set(x, y); }
}
console.log('rivals', REAL_RIVALS.length);
const perTier: Record<number, number> = {}; for (const [a] of REAL_RIVALS) perTier[names.get(a)!] = (perTier[names.get(a)!] ?? 0) + 1; console.log(perTier);
