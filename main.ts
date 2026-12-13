// ZENITH RADAR v4 — value-if-launched x 12-month token odds.
// Every number on the cover is computed here from the sealed snapshot:
// 758 accounting, held-out + walk-forward validation, terms tested twice,
// bootstrap rank ranges, and costed farm economics. No hardcoded names.
import { readFileSync, writeFileSync, mkdirSync, cpSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { buildDossier } from './vendor/makefun-board.ts';

type P = { slug: string; name: string; category: string | null; chains: string[];
  tvl_usd: number; change_7d: number | null; mcap_usd: number | null;
  listed_at: string | null; gecko_id: string | null; symbol: string | null };

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const argIn = process.argv.indexOf('--input');
const INPUT = argIn > 0 ? process.argv[argIn + 1]
  : (existsSync('/input/snapshot.json') ? '/input/snapshot.json' : join(HERE, '../kit/input/snapshot.json'));

const snap = JSON.parse(readFileSync(INPUT, 'utf8'));
const protocols: P[] = snap.protocols;
const watchlist = new Set<string>(snap.watchlist);
const AS_OF = Date.parse(snap.as_of + 'T00:00:00Z');
const FLOOR = snap.floor_usd;

// ---------- scope: the watchlist's own rules, applied to all 758 ----------
const BAD_CAT = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking',
  'Liquid Restaking', 'Restaked BTC', 'CEX']);
const EXCHANGES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
const hasToken = (p: P) => Boolean(p.gecko_id || p.symbol);
function scopeReason(p: P): string | null {
  if (p.category && BAD_CAT.has(p.category)) return 'bridge/staking/CEX category';
  if (/\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/.test(p.name)) return 'versioned product';
  if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return 'wrapped/staked product';
  if (EXCHANGES.some((e) => p.name.startsWith(e))) return 'exchange product';
  return null;
}
const inScope = (p: P) => scopeReason(p) === null;
const boardPool = protocols.filter((p) => !hasToken(p) && inScope(p));       // 198 ranked
const oddsUniverse = protocols.filter(inScope);                              // 442 comparable
const peersAll = protocols.filter((p) => (p.mcap_usd || 0) > 0);            // 128 with mcap
const peers = peersAll.filter((p) => !(p.category && BAD_CAT.has(p.category))); // 94 clean comps

// ---------- features (snapshot figures only) ----------
const CATS = [...new Set(protocols.map((p) => p.category || 'None'))].sort();
const ageYears = (p: P) => p.listed_at
  ? Math.max(0, (AS_OF - Date.parse(p.listed_at)) / 31557600000) : null;
const size = (p: P) => Math.log10(Math.max(p.tvl_usd, 1)) - 8;
const growthClip = (p: P) => p.change_7d == null ? 0
  : Math.max(-0.5, Math.min(1, p.change_7d / 100));

function features(p: P, terms: string[]): number[] {
  const a = ageYears(p);
  const f = [1, size(p), Math.log1p(p.chains.length)];
  if (terms.includes('curve')) f.push(size(p) * size(p));
  if (terms.includes('age')) f.push(Math.min(a ?? 1, 5), a == null ? 1 : 0, Math.log1p(a ?? 0));
  if (terms.includes('growth')) f.push(growthClip(p), Math.abs(growthClip(p)), p.change_7d == null ? 1 : 0);
  if (terms.includes('category')) for (const c of CATS) f.push((p.category || 'None') === c ? 1 : 0);
  if (terms.includes('chains')) for (const c of ['Ethereum', 'Solana', 'Base', 'Arbitrum'])
    f.push(p.chains.includes(c) ? 1 : 0);
  return f;
}

// ---------- small honest linear algebra ----------
function solveRidge(X: number[][], y: number[], lam: number): number[] {
  const n = X[0].length;
  const A = Array.from({ length: n }, () => Array(n).fill(0));
  const b = Array(n).fill(0);
  X.forEach((x, k) => x.forEach((v, i) => { b[i] += v * y[k]; x.forEach((w, j) => { A[i][j] += v * w; }); }));
  for (let i = 1; i < n; i++) A[i][i] += lam;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let piv = i;
    for (let r = i; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[piv][i])) piv = r;
    [M[i], M[piv]] = [M[piv], M[i]];
    const d = M[i][i] || 1e-9;
    M[i] = M[i].map((v) => v / d);
    for (let r = 0; r < n; r++) if (r !== i) {
      const f = M[r][i];
      M[r] = M[r].map((v, j) => v - f * M[i][j]);
    }
  }
  return M.map((r) => r[n]);
}
const dot = (w: number[], x: number[]) => x.reduce((t, v, j) => t + v * w[j], 0);
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

function huberRidge(X: number[][], y: number[], lam: number): number[] {
  let w = solveRidge(X, y, lam);
  for (let it = 0; it < 8; it++) {
    const r = y.map((v, i) => v - dot(w, X[i]));
    const scale = 1.4826 * median(r.map((v) => Math.abs(v - median(r)))) || 1;
    const Xw: number[][] = [], yw: number[] = [];
    X.forEach((x, i) => {
      const wt = Math.min(1, (1.345 * scale) / Math.max(Math.abs(r[i]), 1e-9));
      Xw.push(x.map((v) => v * Math.sqrt(wt)));
      yw.push(y[i] * Math.sqrt(wt));
    });
    w = solveRidge(Xw, yw, lam);
  }
  return w;
}

function logisticFit(X: number[][], y: number[], lam: number, iters = 500): number[] {
  const w = Array(X[0].length).fill(0);
  for (let it = 0; it < iters; it++) {
    const grad = Array(w.length).fill(0);
    X.forEach((x, i) => {
      const z = Math.max(-30, Math.min(30, dot(w, x)));
      const pr = 1 / (1 + Math.exp(-z));
      x.forEach((v, j) => { grad[j] += (pr - y[i]) * v; });
    });
    for (let j = 0; j < w.length; j++)
      w[j] -= 0.15 * (grad[j] / y.length + (j ? (lam * w[j]) / y.length : 0));
  }
  return w;
}
const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

// ---------- validation: 5-fold held-out + walk-forward (oldest 70% -> newest 30%) ----------
const foldOf = (p: P) => createHash('md5').update(p.slug).digest()[0] % 5;
function auc(pairs: [number, number][]): number {
  const pos = pairs.filter((x) => x[1] === 1).map((x) => x[0]);
  const neg = pairs.filter((x) => x[1] === 0).map((x) => x[0]);
  let t = 0;
  for (const a of pos) for (const b of neg) t += (a > b ? 1 : 0) + (a === b ? 0.5 : 0);
  return t / (pos.length * neg.length);
}
const brier = (pairs: [number, number][]) =>
  pairs.reduce((t, x) => t + (x[0] - x[1]) ** 2, 0) / pairs.length;

const VALUE_TERMS = ['category'];
const ODDS_TERMS = ['age', 'growth', 'category'];

function valueValidation(terms: string[]) {
  const y = (p: P) => Math.log10(p.mcap_usd as number);
  const cvErr: number[] = [];
  for (let k = 0; k < 5; k++) {
    const tr = peers.filter((p) => foldOf(p) !== k);
    const te = peers.filter((p) => foldOf(p) === k);
    const w = huberRidge(tr.map((p) => features(p, terms)), tr.map(y), 10);
    te.forEach((p) => cvErr.push(Math.abs(dot(w, features(p, terms)) - y(p))));
  }
  const dated = peers.filter((p) => p.listed_at)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * 0.7);
  const wWf = huberRidge(dated.slice(0, cut).map((p) => features(p, terms)),
    dated.slice(0, cut).map(y), 10);
  const wfErr = dated.slice(cut)
    .map((p) => Math.abs(dot(wWf, features(p, terms)) - y(p)));
  return { cvX: 10 ** median(cvErr), wfX: 10 ** median(wfErr),
    cvLog: median(cvErr), wfLog: median(wfErr), wfN: wfErr.length };
}

function oddsValidation(terms: string[]) {
  const y = (p: P) => (hasToken(p) ? 1 : 0);
  const cv: [number, number][] = [];
  for (let k = 0; k < 5; k++) {
    const tr = oddsUniverse.filter((p) => foldOf(p) !== k);
    const te = oddsUniverse.filter((p) => foldOf(p) === k);
    const w = logisticFit(tr.map((p) => features(p, terms)), tr.map(y), 0.3);
    te.forEach((p) => cv.push([sigmoid(dot(w, features(p, terms))), y(p)]));
  }
  const dated = oddsUniverse.filter((p) => p.listed_at)
    .sort((a, b) => (a.listed_at! < b.listed_at! ? -1 : 1));
  const cut = Math.floor(dated.length * 0.7);
  const wWf = logisticFit(dated.slice(0, cut).map((p) => features(p, terms)),
    dated.slice(0, cut).map(y), 0.3);
  const wf: [number, number][] = dated.slice(cut)
    .map((p) => [sigmoid(dot(wWf, features(p, terms))), y(p)]);
  return { cvAuc: auc(cv), cvBrier: brier(cv), wfAuc: auc(wf), wfBrier: brier(wf), wfN: wf.length };
}

// terms tested twice: each candidate added to the base, judged on both tests
function termsTable() {
  const rows: any[] = [];
  const vBase = valueValidation([]);
  for (const t of ['curve', 'age', 'growth', 'category', 'chains']) {
    const v = valueValidation([t]);
    rows.push({ model: 'value', term: t, cv: v.cvX, wf: v.wfX,
      keep: v.cvX < vBase.cvX && v.wfX <= vBase.wfX + 0.05 });
  }
  const oBase = oddsValidation([]);
  for (const t of ['age', 'growth', 'category', 'curve']) {
    const o = oddsValidation([t]);
    rows.push({ model: 'odds', term: t, cv: o.cvBrier, wf: o.wfBrier,
      keep: o.cvBrier < oBase.cvBrier && o.wfBrier <= oBase.wfBrier + 0.005 });
  }
  return { rows, vBase, oBase };
}

// ---------- final models ----------
const valueW = huberRidge(peers.map((p) => features(p, VALUE_TERMS)),
  peers.map((p) => Math.log10(p.mcap_usd as number)), 10);
const oddsW = logisticFit(oddsUniverse.map((p) => features(p, ODDS_TERMS)),
  oddsUniverse.map((p) => (hasToken(p) ? 1 : 0)), 0.3);

function valueIfLaunched(p: P, w = valueW): number {
  const raw = 10 ** dot(w, features(p, VALUE_TERMS));
  // guardrail: floor at 5% of TVL (the clean peers' 25th-percentile mcap/TVL),
  // cap at 300% of TVL, so no extrapolation leaves the peers' observed range
  return Math.min(Math.max(raw, 0.05 * p.tvl_usd), 3 * p.tvl_usd);
}
function odds12(p: P, w = oddsW): number {
  // cross-sectional token-recorded probability, annualised as a hazard:
  // an older protocol still recording no token has survived longer, so its
  // next-12-month odds are lower than a young protocol with the same score.
  const pr = sigmoid(dot(w, features(p, ODDS_TERMS)));
  const a = Math.max(ageYears(p) ?? 1, 1);
  let odds = Math.min(0.85, Math.max(0.02, 1 - (1 - pr) ** (1 / a)));
  if (!p.listed_at) odds = Math.min(odds, 0.6); // unknown age: uncertainty cap
  if (p.tvl_usd >= FLOOR && !watchlist.has(p.slug)) odds *= 0.55; // verify-parent discount
  return odds;
}

// bootstrap rank ranges (seeded, deterministic across runs)
function bootstrapRanks(): Map<string, [number, number]> {
  let seed = 20261213;
  const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
  const ranks = new Map<string, number[]>(boardPool.map((p) => [p.slug, []]));
  for (let rep = 0; rep < 24; rep++) {
    const pSample = peers.map(() => peers[Math.floor(rnd() * peers.length)]);
    const oSample = oddsUniverse.map(() => oddsUniverse[Math.floor(rnd() * oddsUniverse.length)]);
    const vw = huberRidge(pSample.map((p) => features(p, VALUE_TERMS)),
      pSample.map((p) => Math.log10(p.mcap_usd as number)), 10);
    const ow = logisticFit(oSample.map((p) => features(p, ODDS_TERMS)),
      oSample.map((p) => (hasToken(p) ? 1 : 0)), 0.3, 250);
    [...boardPool]
      .sort((a, b) => valueIfLaunched(b, vw) * odds12(b, ow) - valueIfLaunched(a, vw) * odds12(a, ow))
      .forEach((p, i) => ranks.get(p.slug)!.push(i + 1));
  }
  const out = new Map<string, [number, number]>();
  for (const [slug, rs] of ranks) {
    const s = [...rs].sort((a, b) => a - b);
    out.set(slug, [s[Math.floor(s.length * 0.1)], s[Math.floor(s.length * 0.9)]]);
  }
  return out;
}

// ---------- costed farm plans + pro-rata economics ----------
const GAS: Record<string, number> = { Ethereum: 18, Solana: 1, Tron: 2, Base: 2,
  Arbitrum: 3, Polygon: 1, Binance: 2, 'Hyperliquid L1': 1, Bittensor: 2 };
const gasOf = (p: P) => GAS[p.chains[0]] ?? 4;

const ACTION: Record<string, string> = {
  'Risk Curators': 'Deposit $500 into a curated vault and keep it there',
  'Onchain Capital Allocator': 'Deposit $500 into an allocation vault and stay allocated',
  Dexs: 'Provide $500 of liquidity in a core pool and swap $50 weekly',
  Lending: 'Supply $500, borrow 30% against it, repay inside a week',
  Yield: 'Deposit $500 into a yield strategy and compound weekly',
  'Yield Aggregator': 'Deposit $500 into an auto-compounding vault',
  RWA: 'Buy and hold $500 of the tokenised asset position',
  CDP: 'Open a $500 collateral position and mint against 40% of it',
  Derivatives: 'Trade $200 of notional weekly and keep margin funded',
  'Basis Trading': 'Run a $500 delta-neutral basis position for 4 weeks',
  Chain: 'Bridge $500 in and use two native apps weekly',
  Restaking: 'Restake $500 of liquid staking tokens and delegate',
  'Liquidity Manager': 'Deposit $500 into a managed liquidity vault',
  'Prediction Market': 'Trade $25 on three markets a week and provide liquidity',
  'Staking Pool': 'Stake $500 and claim rewards weekly',
};
function farmSteps(p: P): string[] {
  const chain = p.chains[0] || 'its main chain';
  const gas = gasOf(p);
  const act = ACTION[p.category || ''] || `Deposit $500 and use ${p.name} weekly`;
  return [
    `${act} on ${chain}. Cost: $${gas} gas plus $500 working capital. Time: 15 minutes to open.`,
    `Repeat one real action every week for 8 weeks so activity is not one-off. Cost: $${gas * 8} gas total. Time: 10 minutes a week.`,
    `Add a second product surface (swap, borrow, stake or vote) once. Cost: $${gas * 2} gas. Time: 20 minutes.`,
    `Hold through at least one full month; top up only if TVL keeps growing. Cost: 4% yearly opportunity cost on $500. Time: 5 minutes to check weekly.`,
    `Track points, snapshots and announcements; withdraw if a token is announced with no user allocation. Cost: $${gas} exit gas. Time: 10 minutes.`,
  ];
}
// scenario, stated on the page: 5% of expected value is a user pool,
// shared pro-rata over 1% of TVL assumed actively farming, $500 deposit.
function farmEconomics(p: P, expected: number) {
  const ev = 0.05 * expected * (500 / Math.max(0.01 * p.tvl_usd, 500));
  const cost = gasOf(p) * 12 + 500 * 0.04 * (2 / 12);
  const hours = 6;
  const netPerHour = (ev - cost) / hours;
  return { ev: Math.round(ev), cost: Math.round(cost), hours,
    netPerHour: Math.round(netPerHour * 10) / 10,
    verdict: netPerHour >= 15 ? 'FARM' : netPerHour >= 5 ? 'WATCH' : 'SKIP' };
}

// ---------- build the board ----------
const boot = bootstrapRanks();
const rows = boardPool.map((p) => {
  const value = valueIfLaunched(p);
  const odds = odds12(p);
  const expected = value * odds;
  const econ = farmEconomics(p, expected);
  const [rankLo, rankHi] = boot.get(p.slug) || [0, 0];
  return { p, value: Math.round(value), odds, expected: Math.round(expected),
    econ, rankLo, rankHi, watch: watchlist.has(p.slug),
    verify: p.tvl_usd >= FLOOR && !watchlist.has(p.slug) };
}).sort((a, b) => b.expected - a.expected)
  .map((r, i) => ({ ...r, rank: i + 1 }));

const noToken = protocols.filter((p) => !hasToken(p));
const excludedReasons: Record<string, number> = {};
for (const p of noToken) {
  const reason = scopeReason(p);
  if (reason) excludedReasons[reason] = (excludedReasons[reason] || 0) + 1;
}
const vVal = valueValidation(VALUE_TERMS);
const oVal = oddsValidation(ODDS_TERMS);
const terms = termsTable();

const meta = {
  asOf: snap.as_of, floor: FLOOR,
  total: protocols.length, tokenLive: protocols.length - noToken.length,
  noToken: noToken.length, board: rows.length,
  watchCovered: rows.filter((r) => r.watch).length,
  watchTotal: watchlist.size,
  belowFloor: rows.filter((r) => r.p.tvl_usd < FLOOR).length,
  verifyCount: rows.filter((r) => r.verify).length,
  excluded: noToken.length - rows.length, excludedReasons,
  peersAll: peersAll.length, peersClean: peers.length,
  oddsUniverse: oddsUniverse.length,
  value: vVal, odds: oVal, terms: terms.rows,
  totalExpected: rows.reduce((t, r) => t + r.expected, 0),
  farmCount: rows.filter((r) => r.econ.verdict === 'FARM').length,
};

mkdirSync(join(OUT, 'dashboard'), { recursive: true });
mkdirSync(join(OUT, 'screenshots'), { recursive: true });
cpSync(join(HERE, 'dashboard'), join(OUT, 'dashboard'), { recursive: true });
cpSync(join(HERE, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });

const board = { rows: rows.map((r) => ({
  slug: r.p.slug, name: r.p.name, rank: r.rank,
  implied_value_usd: Math.max(1, r.expected),
  value_if_launched_usd: r.value, odds_12m: Math.round(r.odds * 1000) / 1000,
  farm_steps: farmSteps(r.p),
})) };
writeFileSync(join(OUT, 'board.json'), JSON.stringify(board));

const data = { meta, rows: rows.map((r) => [
  r.rank, r.p.slug, r.p.name, r.p.category || 'None', r.p.chains[0] || '-',
  r.p.chains.length, r.p.tvl_usd, r.p.change_7d,
  Math.round((ageYears(r.p) ?? -1) * 10) / 10, r.watch ? 1 : 0, r.verify ? 1 : 0,
  r.value, Math.round(r.odds * 1000) / 1000, r.expected, r.rankLo, r.rankHi,
  r.econ.verdict, r.econ.netPerHour, r.econ.ev, r.econ.cost,
]) };
writeFileSync(join(OUT, 'dashboard', 'data.js'),
  'window.RADAR=' + JSON.stringify(data) + ';\n');
writeFileSync(join(OUT, 'dossier.json'),
  buildDossier(OUT, { text_max_bytes: 65536 }));
console.log(`ZENITH board=${rows.length} watch=${meta.watchCovered}/${meta.watchTotal} ` +
  `valueCVx=${vVal.cvX.toFixed(2)} valueWFx=${vVal.wfX.toFixed(2)} ` +
  `oddsAUC=${oVal.cvAuc.toFixed(3)}/${oVal.wfAuc.toFixed(3)} ` +
  `brier=${oVal.cvBrier.toFixed(3)}/${oVal.wfBrier.toFixed(3)}`);
