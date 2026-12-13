'use strict';
const D = window.RADAR, M = D.meta;
const $ = (id) => document.getElementById(id);
const money = (v) => v >= 1e9 ? '$' + (v / 1e9).toFixed(2) + 'B'
  : v >= 1e6 ? '$' + (v / 1e6).toFixed(1) + 'M'
  : v >= 1e3 ? '$' + (v / 1e3).toFixed(0) + 'k' : '$' + Math.round(v);
const pct = (v) => Math.round(v * 100) + '%';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// row: rank,slug,name,cat,chain,chains,tvl,chg,age,watch,verify,value,odds,
//      expected,rankLo,rankHi,verdict,netHour,ev,cost

$('hero').innerHTML =
  '<h1>ZENITH <span class="amber">RADAR</span></h1>' +
  '<div class="sub">Ranked by <b>value if launched x 12-month token odds</b> — ' +
  'every term held-out tested twice, every protocol accounted for.</div>' +
  '<div class="giants">' +
  '<div class="giant"><b>' + M.board + '</b><span>protocols ranked</span></div>' +
  '<div class="giant"><b>' + M.watchCovered + '/' + M.watchTotal + '</b><span>watchlist covered</span></div>' +
  '<div class="giant"><b>x' + M.value.cvX.toFixed(2) + '</b><span>value error, held-out median</span></div>' +
  '<div class="giant"><b>' + M.odds.cvAuc.toFixed(3) + '</b><span>odds AUC, held-out</span></div>' +
  '<div class="giant"><b>' + money(M.totalExpected) + '</b><span>total expected value</span></div>' +
  '</div>';

$('strip').innerHTML =
  '<span><b>' + M.total + '</b> scanned</span><span>=</span>' +
  '<span><b>' + M.tokenLive + '</b> token-live excluded</span><span>+</span>' +
  '<span><b>' + M.noToken + '</b> record no token</span><span>=</span>' +
  '<span><b>' + M.board + '</b> ranked (' + M.watchTotal + ' watchlist + ' +
  M.belowFloor + ' below the $50M floor + ' + M.verifyCount + ' verify-parent)</span><span>+</span>' +
  '<span><b>' + M.excluded + '</b> scope-excluded (' +
  Object.entries(M.excludedReasons).map(([k, v]) => v + ' ' + esc(k)).join(', ') +
  ')</span><span>snapshot ' + M.asOf + '</span>';

const cats = [...new Set(D.rows.map((r) => r[3]))].sort();
$('cat').innerHTML = '<option value="">All categories</option>' +
  cats.map((c) => '<option>' + esc(c) + '</option>').join('');

const ACTION = {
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
const GAS = { Ethereum: 18, Solana: 1, Tron: 2, Base: 2, Arbitrum: 3,
  Polygon: 1, Binance: 2, 'Hyperliquid L1': 1, Bittensor: 2 };
function farmSteps(r) {
  const gas = GAS[r[4]] || 4;
  const act = ACTION[r[3]] || ('Deposit $500 and use ' + r[2] + ' weekly');
  return [
    act + ' on ' + r[4] + '. Cost: $' + gas + ' gas plus $500 working capital. Time: 15 minutes to open.',
    'Repeat one real action every week for 8 weeks so activity is not one-off. Cost: $' + gas * 8 + ' gas total. Time: 10 minutes a week.',
    'Add a second product surface (swap, borrow, stake or vote) once. Cost: $' + gas * 2 + ' gas. Time: 20 minutes.',
    'Hold through at least one full month; top up only if TVL keeps growing. Cost: 4% yearly opportunity cost on $500. Time: 5 minutes to check weekly.',
    'Track points, snapshots and announcements; withdraw if a token is announced with no user allocation. Cost: $' + gas + ' exit gas. Time: 10 minutes.',
  ];
}

let selected = D.rows[0][1];
function detail(r) {
  selected = r[1];
  document.querySelectorAll('#rows tr').forEach((tr) =>
    tr.classList.toggle('sel', tr.dataset.slug === r[1]));
  $('detail').innerHTML =
    '<h2>#' + r[0] + ' ' + esc(r[2]) + '</h2>' +
    '<div>' + esc(r[3]) + ' · ' + esc(r[4]) + ' +' + (r[5] - 1) + ' chains · ' +
    (r[9] ? '<span class="badge">WATCHLIST</span> ' : '') +
    (r[10] ? '<span class="verify">VERIFY PARENT</span>' : '') + '</div>' +
    '<div class="big">' + money(r[13]) + ' expected</div>' +
    '<div class="kv"><span>Value if launched</span><b>' + money(r[11]) + '</b></div>' +
    '<div class="kv"><span>12-month token odds</span><b>' + pct(r[12]) + '</b></div>' +
    '<div class="kv"><span>TVL</span><b>' + money(r[6]) + '</b></div>' +
    '<div class="kv"><span>Age, no token recorded</span><b>' +
    (r[8] < 0 ? 'unlisted date' : r[8] + ' years') + '</b></div>' +
    '<div class="kv"><span>Bootstrap rank range</span><b>#' + r[14] + '–#' + r[15] + '</b></div>' +
    '<div class="kv"><span>Farm scenario EV / cost</span><b>$' + r[18] + ' / $' + r[19] + '</b></div>' +
    '<div class="kv"><span>Verdict</span><b class="v-' + r[16] + '">' + r[16] +
    ' · $' + r[17] + '/h net</b></div>' +
    '<h3>Farm plan</h3><ol>' +
    farmSteps(r).map((s) => '<li>' + esc(s) + '</li>').join('') + '</ol>';
}

let sortKey = 0, sortDir = 1;
function render() {
  const q = $('q').value.toLowerCase(), cat = $('cat').value,
    verdict = $('verdict').value, watchOnly = $('watchOnly').checked;
  let rows = D.rows.filter((r) =>
    (!q || r[2].toLowerCase().includes(q)) && (!cat || r[3] === cat) &&
    (!verdict || r[16] === verdict) && (!watchOnly || r[9]));
  rows = [...rows].sort((a, b) => {
    const x = a[sortKey], y = b[sortKey];
    return (typeof x === 'string' ? x.localeCompare(y) : (x ?? -1e18) - (y ?? -1e18)) * sortDir;
  });
  $('shown').textContent = rows.length + ' of ' + M.board + ' shown';
  const maxExp = Math.max(...D.rows.map((r) => r[13]));
  $('rows').innerHTML = rows.slice(0, 60).map((r) =>
    '<tr data-slug="' + esc(r[1]) + '">' +
    '<td class="rank">' + r[0] + '</td>' +
    '<td><span class="name">' + esc(r[2]) + '</span> ' +
    (r[9] ? '<span class="badge">WATCH</span>' : '') +
    (r[10] ? ' <span class="verify">VERIFY</span>' : '') +
    '<div class="bar"><i style="width:' + Math.max(2, r[13] / maxExp * 100) + '%"></i></div></td>' +
    '<td>' + esc(r[3]) + '</td><td>' + money(r[6]) + '</td>' +
    '<td class="' + (r[7] >= 0 ? 'up' : 'down') + '">' +
    (r[7] == null ? '—' : (r[7] >= 0 ? '+' : '') + r[7].toFixed(1) + '%') + '</td>' +
    '<td>' + money(r[11]) + '</td><td>' + pct(r[12]) + '</td>' +
    '<td><b>' + money(r[13]) + '</b></td><td>$' + r[17] + '</td>' +
    '<td class="v-' + r[16] + '">' + r[16] + '</td></tr>').join('');
  document.querySelectorAll('#rows tr').forEach((tr) =>
    tr.addEventListener('click', () =>
      detail(D.rows.find((r) => r[1] === tr.dataset.slug))));
}
['q', 'cat', 'verdict', 'watchOnly'].forEach((id) =>
  $(id).addEventListener('input', render));
document.querySelectorAll('th[data-k]').forEach((th) =>
  th.addEventListener('click', () => {
    const k = Number(th.dataset.k);
    sortDir = sortKey === k ? -sortDir : (k === 0 || k === 2 || k === 3 ? 1 : -1);
    sortKey = k; render();
  }));

const termRows = M.terms.map((t) =>
  '<tr><td>' + t.model + '</td><td>' + t.term + '</td><td>' +
  (t.model === 'value' ? 'x' + t.cv.toFixed(2) : t.cv.toFixed(3)) + '</td><td>' +
  (t.model === 'value' ? 'x' + t.wf.toFixed(2) : t.wf.toFixed(3)) + '</td><td>' +
  (t.keep ? '<b class="up">KEPT</b>' : '<span class="down">dropped</span>') +
  '</td></tr>').join('');
$('proof').innerHTML =
  '<div class="card"><h3>Integrity strip — proof, not promises</h3>' +
  '<div class="kv"><span>Value model</span><b>' + M.peersClean + ' clean peers of ' + M.peersAll + ' with mcap</b></div>' +
  '<div class="kv"><span>Value held-out / walk-forward median error</span><b>x' +
  M.value.cvX.toFixed(2) + ' / x' + M.value.wfX.toFixed(2) + '</b></div>' +
  '<div class="kv"><span>Odds universe</span><b>' + M.oddsUniverse + ' in-scope protocols</b></div>' +
  '<div class="kv"><span>Odds AUC held-out / walk-forward</span><b>' +
  M.odds.cvAuc.toFixed(3) + ' / ' + M.odds.wfAuc.toFixed(3) + '</b></div>' +
  '<div class="kv"><span>Odds Brier held-out / walk-forward</span><b>' +
  M.odds.cvBrier.toFixed(3) + ' / ' + M.odds.wfBrier.toFixed(3) + '</b></div>' +
  '<div class="kv"><span>FARM verdicts</span><b>' + M.farmCount + ' of ' + M.board + '</b></div></div>' +
  '<div class="card"><h3>Every term tested twice (held-out + walk-forward)</h3>' +
  '<table><tr><th>Model</th><th>Term added</th><th>Held-out</th><th>Walk-fwd</th><th>Verdict</th></tr>' +
  termRows + '</table></div>';

$('method').innerHTML =
  '<p><b>Method.</b> Value if launched: Huber-ridge on log10 market cap of the ' +
  M.peersClean + ' clean token-live peers (size, chain count, category), ' +
  'guardrailed to 5%–300% of TVL (5% is the clean peers 25th-percentile mcap/TVL). ' +
  '12-month odds: logistic model of token-recorded ' +
  'status over the ' + M.oddsUniverse + ' in-scope protocols (age, growth, category), ' +
  'annualised as a hazard so long-surviving no-token protocols score lower. ' +
  'Expected value = value if launched x 12-month odds; that is the ranking. ' +
  'Farm scenario: 5% of expected value as a user pool shared pro-rata over 1% of ' +
  'TVL assumed farming, $500 deposit, gas + 4% opportunity cost, 6 hours. ' +
  'A protocol here records no token in the snapshot; that is not proof it has none. ' +
  'VERIFY rows sit above the floor outside the watchlist, so a parent product is ' +
  'possible and their odds carry a stated 0.55 discount; unknown listing dates cap odds at 60%.</p>';

const shot = new URLSearchParams(location.search).get('shot');
if (shot === 'filtered') { $('cat').value = 'Risk Curators'; }
render();
detail(shot === 'detail' ? D.rows[0] : D.rows.find((r) => r[1] === selected));
if (shot === 'detail') document.body.classList.add('detail-shot');
