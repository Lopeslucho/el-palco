import { mkCtx, step, createCareer, migrateGame } from './fuzz_lib';
const [from, to, tier] = [Number(process.argv[3] ?? 1), Number(process.argv[4] ?? 6), Number(process.argv[5] ?? 4)];
let bad = 0, branches = 0, mpOnly = 0;
for (let seed = from; seed <= to; seed++) {
  const gA: any = createCareer({ seed, tier } as any);
  const A = mkCtx(gA, seed, tier);
  let n = 0;
  while (!gA.gameOver && gA.season < 5 && n++ < 3000) {
    step(A);
    // branch at various points: random roughly 1/40 steps, plus always in closing
    const doBranch = (A.r() < 0.025) || (gA.closing && A.r() < 0.3);
    if (!doBranch) continue;
    branches++;
    const norm = (x: any) => { const y = JSON.parse(JSON.stringify(x)); y.decisions = y.decisions.map((d: any) => d.kind === 'managerPick' ? { ...d, candidates: d.candidates.map((c: any) => c.id) , body: '' } : d); return JSON.stringify(y); };
    const copyJson = JSON.stringify(gA);
    const kind = A.r() < 0.5 ? 'JSON' : 'structuredClone+migrate';
    const gB: any = kind === 'JSON' ? JSON.parse(copyJson) : migrateGame(structuredClone(JSON.parse(copyJson)));
    if (JSON.stringify(gB) !== copyJson) { if (norm(gB) === norm(gA)) { mpOnly++; } else { console.log('ROUNDTRIP DIFF', seed, kind, gA.season, gA.week, gA.closing?.step); bad++; continue; } }
    // continue both from same rng stream
    const B = mkCtx(gB, seed, tier); B.r = (() => { const st = (A as any).r; return st; })();
    // Share: clone A's r by replaying: simpler approach - use a fresh deterministic r for both
    const rA = mkSeq(seed * 31 + n), rB = mkSeq(seed * 31 + n);
    const saveR = A.r; A.r = rA; B.r = rB;
    const gAc = gA; // advance A and B 12 steps
    const trailA: string[] = [], trailB: string[] = [];
    for (let i = 0; i < 12 && !gAc.gameOver; i++) { step(A); step(B); }
    const ja = norm(gA), jb = norm(gB);
    if (ja !== jb) {
      let k = 0; while (ja[k] === jb[k]) k++;
      console.log('DIVERGE', seed, kind, 'branchAt S', gA.season, 'W', gA.week, 'closing', gA.closing?.step, 'idx', k, ja.slice(Math.max(0, k - 80), k + 60), '|||', jb.slice(Math.max(0, k - 80), k + 60));
      bad++;
    }
    void trailA; void trailB;
    A.r = saveR;
    // B discarded; A continues (already advanced 12 steps)
  }
}
function mkSeq(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
console.log('done branches', branches, 'bad', bad, 'managerPick-only roundtrip diffs', mpOnly);
