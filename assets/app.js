'use strict';
/* 貝多不動產・桃園成交行情（純靜態：SQLite → JSON → GitHub Pages）
 * 行政區頁模組順序（對標行政區儀表板）：
 *   Hero + 雙市場 KPI → 篩選（行政區／市場／期間／單價·總價）→ 自動市場總結 → 四格統計
 *   → 逐筆成交 → 五分頁（行情總覽／成交趨勢／產品結構／預售建案／人口與所得）
 *   → 本區建案索引 → 全區磁磚牆＋地圖 → JSON-LD（靜態頁由 tools/build-pages.mjs 產生）
 */

// 站台根目錄：行政區靜態頁（/district/<slug>/）會先設定 window.BEIDO_BASE='../../'
const ROOT_URL = new URL(window.BEIDO_BASE || './', location.href).href;
const asset = rel => new URL(rel, ROOT_URL).href;
const DATA_URL = 'beido-market-data.json';

const SLUGS = {
  '中壢區':'zhongli', '八德區':'bade', '大園區':'dayuan', '大溪區':'daxi', '平鎮區':'pingzhen',
  '復興區':'fuxing', '新屋區':'xinwu', '桃園區':'taoyuan', '楊梅區':'yangmei', '蘆竹區':'luzhu',
  '觀音區':'guanyin', '龍潭區':'longtan', '龜山區':'guishan'
};
const SLUG_TO_DISTRICT = Object.fromEntries(Object.entries(SLUGS).map(([k, v]) => [v, k]));
const districtPositions = {
  '大園區':[30,17], '蘆竹區':[54,15], '龜山區':[77,22], '觀音區':[14,35],
  '中壢區':[39,35], '桃園區':[66,39], '新屋區':[13,57], '平鎮區':[39,54],
  '八德區':[66,58], '楊梅區':[25,74], '大溪區':[56,75], '龍潭區':[40,88], '復興區':[82,80]
};
const SAMPLE_MIN = BeidoSummary.SAMPLE_MIN;
const DTABS = [
  {k:'overview', t:'行情總覽'}, {k:'trend', t:'成交趨勢'}, {k:'structure', t:'產品結構'},
  {k:'projects', t:'預售建案'}, {k:'people', t:'人口與所得'}
];

let DATA = null, PROJECTS = null, POPULATION = null, GEO = null, GEO_PROJ = null;
const PROJECT_CACHE = {};
let REDIRECT = {};
const SNAP = {};
const PRESALE = {};
const state = { market: 'presale', month: '', district: '', project: null, range: 24, rankBy: 'price', cityTab: 'rank', projectView: '', projectChip: 'all', projectRows: 50, metric: 'unit', dtab: 'overview', projSort: 'count', presaleRows: 30, mapSel: '', shangquan: 'qingpu', sqSel: '' };

const fmt = new Intl.NumberFormat('zh-TW');
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>'"]/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));
const n = value => value == null ? '—' : fmt.format(Math.round(value));
const one = value => value == null ? '—' : Number(value).toFixed(1);
const isNum = v => typeof v === 'number' && Number.isFinite(v);
const monthLabel = value => value ? `${value.slice(0,4)} 年 ${Number(value.slice(5))} 月` : '—';
const MARKET_SHORT = { presale: '預售', resale: '中古' };
const PENDING_NAME = name => esc(String(name).replace(/\?/g, '□'));
const stripTags = html => String(html).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const REDUCED = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
const COMPACT = window.matchMedia ? matchMedia('(max-width: 680px)') : { matches: false };
const scrollMode = () => REDUCED.matches ? 'auto' : 'smooth';
const PRESALE_PAGE = 30;

function changeMarkup(value, label = '較上月') {
  if (value == null) return `<span class="change flat">樣本不足，暫不比較</span>`;
  const cls = value > 0 ? 'up' : value < 0 ? 'down' : 'flat';
  const arrow = value > 0 ? '↑' : value < 0 ? '↓' : '→';
  return `<span class="change ${cls}">${arrow} ${Math.abs(value).toFixed(1)}% ${label}</span>`;
}

function kpi(label, value, unit, meta) {
  return `<article class="kpi" aria-label="${esc(stripTags(`${label}：${value} ${unit}。${meta || ''}`))}"><div class="kpi-label">${label}</div><div class="kpi-value">${value}<small>${unit}</small></div><div class="kpi-meta">${meta}</div></article>`;
}
// 非完整月份不顯示可能誤導的月增/年增，改中性說明
function changeOrHold(value, label, market = state.market, month = state.month) {
  return isIncomplete(month, market) ? `<span class="change flat">資料未完整，暫不比較</span>` : changeMarkup(value, label);
}
function preparing(title, body) {
  return `<div class="preparing"><span class="preparing-tag">資料準備中</span><b>${title}</b><p>${body}</p></div>`;
}

// ---------- 資料載入 ----------
function snapKey(market = state.market, month = state.month) { return market + '|' + month; }
function emptyCity() { return {city:{sample_count:0, median_unit_price:null, median_total_price:null, district_ranking:[], trailing_12:null, trailing_24:null, trailing_36:null}, districts:{}}; }
function getSnapshot(market = state.market, month = state.month) { return SNAP[snapKey(market, month)] || emptyCity(); }
function hasSnapshot(market, month) { return Boolean(SNAP[snapKey(market, month)]); }
async function ensureSnap(market = state.market, month = state.month) {
  const key = snapKey(market, month);
  if (SNAP[key]) return SNAP[key];
  if (!DATA.markets[market].meta.available_months.includes(month)) { SNAP[key] = emptyCity(); return SNAP[key]; }
  try {
    const response = await fetch(asset(`data/snapshots/${market}/${month}.json`), {cache:'no-store'});
    SNAP[key] = response.ok ? await response.json() : emptyCity();
  } catch (_) { SNAP[key] = emptyCity(); }
  return SNAP[key];
}
const ensureSnapshot = () => ensureSnap();
async function ensurePresale(district) {
  if (!district || PRESALE[district]) return;
  try {
    const response = await fetch(asset(`data/presale_projects/${SLUGS[district]}.json`), {cache:'no-store'});
    PRESALE[district] = response.ok ? await response.json() : {district, projects:[]};
  } catch (_) { PRESALE[district] = {district, projects:[]}; }
}
let REDIRECT_LOADED = false;
async function ensureRedirect() {
  if (REDIRECT_LOADED) return; REDIRECT_LOADED = true;
  try { const r = await fetch(asset('data/projects/redirect.json'), {cache:'no-store'}); REDIRECT = r.ok ? await r.json() : {}; } catch (_) { REDIRECT = {}; }
  if (state.project && REDIRECT[state.project]) state.project = REDIRECT[state.project];
}
// 建案索引（155KB）：行政區頁捲到該區塊才載入
let PROJECTS_LOADING = null;
function ensureProjectsIndex() {
  if (PROJECTS || PROJECTS_LOADING) return PROJECTS_LOADING;
  PROJECTS_LOADING = fetch(asset('data/projects/index.json'), {cache:'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null)
    .then(j => { PROJECTS = j || {districts:{}}; return PROJECTS; });
  return PROJECTS_LOADING;
}
const otherMarket = () => state.market === 'presale' ? 'resale' : 'presale';
function marketMonth(market) {
  if (market === state.market) return state.month;
  const meta = DATA.markets[market].meta;
  return meta.available_months.includes(state.month) ? state.month : meta.complete_month;
}
const yearAgo = month => BeidoSummary.addMonths(month, -12);
async function ensureViewData() {
  const tasks = [ensureSnap()];
  if (state.district) {
    tasks.push(ensureSnap(otherMarket(), marketMonth(otherMarket())));
    // 延遲載入：預售建案檔只在「預售建案」分頁才抓；去年快照只在「人口與所得」分頁才抓
    if (state.dtab === 'projects') tasks.push(ensurePresale(state.district), ensureSnap('presale', marketMonth('presale')));
    if (state.dtab === 'people') tasks.push(ensureSnap(state.market, yearAgo(state.month)));
  } else if (state.cityTab === 'people') tasks.push(ensureSnap(state.market, yearAgo(state.month)));
  if (state.project && !REDIRECT_LOADED) tasks.push(ensureRedirect());
  await Promise.all(tasks);
}

function marketLabel(market = state.market) { return DATA.markets[market].label; }
function marketMeta(market = state.market) { return DATA.markets[market].meta || DATA.meta; }
// 月份狀態改用 coverage 六種 enum：complete / local_source_gap / official_pending / mixed / backfilling / unpublished
function monthStatus(value = state.month, market = state.market) {
  const ms = marketMeta(market).month_status;
  if (ms && ms[value]) return ms[value];
  const meta = marketMeta(market);   // 後備(舊資料格式)
  if ((meta.coverage_gap_months || meta.incomplete_months || []).includes(value)) return 'local_source_gap';
  if ((meta.not_published_months || []).includes(value)) return 'official_pending';
  return 'complete';
}
function isIncomplete(value = state.month, market = state.market) { return monthStatus(value, market) !== 'complete'; }
function isUnavailable(value = state.month, market = state.market) { return ['official_pending','unpublished'].includes(monthStatus(value, market)); }
function sampleDisplay(value) { return (isUnavailable() || !value) ? '—' : n(value); }
function statusLabel(value = state.month, market = state.market) {
  return ({complete:'資料已覆蓋', local_source_gap:'本站來源缺口', official_pending:'官方陸續登錄中', mixed:'部分缺口·部分待發布', backfilling:'動態回補·待對帳', unpublished:'尚未發布'})[monthStatus(value, market)] || '資料已覆蓋';
}
function statusSentence() {
  const status = monthStatus();
  if (status === 'local_source_gap') return '<span class="status-gap">本月官方已可查，但本站尚未回補這段來源，數字不完整、暫不與完整月份比較</span>';
  if (status === 'official_pending') return '<span class="status-gap">官方依每旬時程陸續登錄中，本月尚未完整發布，0 筆不代表沒有成交</span>';
  if (status === 'mixed') return '<span class="status-gap">本月部分窗口本站缺口、部分官方尚未發布，數字不完整</span>';
  if (status === 'backfilling') return '<span class="status-live">本月以官方動態查詢回補，數字接近完整；待官方季度封存發布後再權威對帳</span>';
  return '本月為完整登錄觀察期';
}

// 依「日曆月」取期間（序列可能缺月，不可用索引切片）
function selectedSeries(district = '') {
  const source = district
    ? DATA.markets[state.market].series.districts[district] || []
    : DATA.markets[state.market].series.city;
  const { start } = BeidoSummary.windowRange(state.month, state.range);
  return source.filter(item => item.month >= start && item.month <= state.month);
}

// ---------- 圖表 ----------
function niceStep(span, ticks = 4) {
  const raw = Math.max(span, 1e-6) / ticks, p = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / p;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * p;
}
function lineChart(series, label, metric = state.metric, desc = '') {
  if (!series.length) return `<div class="empty-state"><strong>尚無趨勢資料</strong>請改選其他月份。</div>`;
  const key = metric === 'total' ? 'median_total_price' : 'median_unit_price';
  const unit = metric === 'total' ? '萬元' : '萬／坪';
  const valFmt = metric === 'total' ? n : one;
  const compact = COMPACT.matches;
  const width = compact ? 380 : 920, height = compact ? 300 : 340, left = compact ? 40 : 58, right = compact ? 40 : 64, top = 28, bottom = compact ? 48 : 56;
  const innerW = width - left - right, innerH = height - top - bottom;
  const prices = series.map(item => item[key]).filter(value => value != null);
  const volumes = series.map(item => item.sample_count || 0);
  if (!prices.length) return `<div class="empty-state"><strong>這段期間沒有足夠的樣本</strong>仍可切換其他月份或返回全市。</div>`;
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const step = niceStep((hi - lo) || hi * 0.1 || 1);
  const minPrice = Math.max(0, Math.floor((lo - step * 0.5) / step) * step);
  const maxPrice = Math.ceil((hi + step * 0.5) / step) * step;
  const priceH = innerH * 0.58;
  const volBottom = top + innerH, volTop = top + innerH * 0.70, volH = volBottom - volTop;
  const niceCeil = x => { if (x <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(x))); const r = x / p; const s = r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10; return s * p; };
  const volMax = niceCeil(Math.max(...volumes, 1));
  const xstep = series.length > 1 ? innerW / (series.length - 1) : innerW;
  const x = index => left + (series.length > 1 ? index * xstep : innerW / 2);
  const yPrice = value => top + (maxPrice - value) / Math.max(1e-6, maxPrice - minPrice) * priceH;
  const yVolume = value => volBottom - value / volMax * volH;
  const barWidth = Math.max(compact ? 3 : 5, Math.min(24, innerW / Math.max(series.length, 1) * .55));
  const points = series.map((item, index) => item[key] == null ? null : [x(index), yPrice(item[key]), item]).filter(Boolean);
  const line = points.map((point, index) => `${index ? 'L' : 'M'}${point[0].toFixed(1)},${point[1].toFixed(1)}`).join(' ');
  const grid = [0, .25, .5, .75, 1].map(fraction => {
    const y = top + fraction * priceH;
    const price = maxPrice - fraction * (maxPrice - minPrice);
    return `<line class="chart-grid-line" x1="${left}" x2="${width-right}" y1="${y}" y2="${y}"/><text class="chart-axis-label" x="${left-10}" y="${y+3}" text-anchor="end">${metric==='total'?n(price):price.toFixed(step % 1 ? 1 : 0)}</text>`;
  }).join('');
  const volGrid = [0, .5, 1].map(fraction => {
    const vol = volMax * fraction;
    const y = yVolume(vol);
    return `<line class="chart-grid-line" x1="${left}" x2="${width-right}" y1="${y}" y2="${y}"/><text class="chart-axis-label" x="${width-right+9}" y="${y+3}" text-anchor="start">${n(vol)}</text>`;
  }).join('');
  const bars = series.map((item, index) => {
    const y = yVolume(item.sample_count || 0);
    const incomplete = monthStatus(item.month) !== 'complete' ? ' incomplete' : '';
    return `<rect class="chart-volume${incomplete}" x="${x(index)-barWidth/2}" y="${y}" width="${barWidth}" height="${volBottom-y}"><title>${item.month}｜${item.sample_count} 件</title></rect>`;
  }).join('');
  const dots = points.map(point => `<circle class="chart-point${point[2].month===state.month?' selected':''}" cx="${point[0]}" cy="${point[1]}" r="${point[2].month===state.month?5:3}"><title>${point[2].month}｜${valFmt(point[2][key])} ${unit}</title></circle>`).join('');
  const labelEvery = compact ? (series.length <= 12 ? 3 : series.length <= 24 ? 6 : 9) : (series.length <= 12 ? 1 : series.length <= 24 ? 3 : 4);
  const labels = series.map((item, index) => index % labelEvery === 0 || index === series.length - 1
    ? `<text class="chart-axis-label" x="${x(index)}" y="${height-24}" text-anchor="middle">${item.month.slice(2).replace('-', '/')}</text>` : '').join('');
  const selectedX = x(series.length - 1);
  const rows = series.map(item => `<tr><th scope="row">${item.month}</th><td>${n(item.sample_count)}</td><td>${one(item.median_unit_price)}</td><td>${n(item.median_total_price)}</td></tr>`).join('');
  const latest = points.length ? points[points.length - 1][2] : null;
  const autoDesc = `${series[0].month} 至 ${series[series.length-1].month} 共 ${series.length} 個月，${metric==='total'?'總價':'單價'}中位數介於 ${valFmt(lo)}～${valFmt(hi)} ${unit}${latest ? `，最新 ${latest.month} 為 ${valFmt(latest[key])} ${unit}` : ''}；完整數值見下方數據表。`;
  return `<svg class="chart-svg${compact?' compact':''}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chartTitle chartDesc">
    <title id="chartTitle">${esc(label)}的成交量與${metric==='total'?'總價':'單價'}趨勢圖</title><desc id="chartDesc">${esc(desc ? desc + autoDesc : autoDesc)}</desc>
    ${grid}${volGrid}${compact ? `<text class="chart-axis-label" x="${left-10}" y="${top-12}" text-anchor="end">${unit}</text><text class="chart-axis-label" x="${width-right+9}" y="${volTop-8}" text-anchor="start">件</text>` : `<text class="chart-axis-label" x="18" y="${top+priceH/2}" transform="rotate(-90 18 ${top+priceH/2})">${unit}</text><text class="chart-axis-label" x="${width-13}" y="${(volTop+volBottom)/2}" transform="rotate(-90 ${width-13} ${(volTop+volBottom)/2})">件數</text>`}
    ${bars}<line class="chart-selected-line" x1="${selectedX}" x2="${selectedX}" y1="${top}" y2="${volBottom}"/>
    <path class="chart-line" d="${line}"/>${dots}${labels}
  </svg><div class="chart-legend"><span class="legend-key">${metric==='total'?'總價':'單價'}中位數（左軸）</span><span class="legend-key volume">成交件數（右軸）</span><span>虛線柱＝資料回補中</span></div>
  <details class="chart-table"><summary>查看圖表數據表</summary><table><caption class="sr-only">${esc(label)}逐月數據</caption><thead><tr><th>月份</th><th>成交件數</th><th>中位單價</th><th>中位總價</th></tr></thead><tbody>${rows}</tbody></table></details>`;
}

function chartPanel(title, subtitle, district = '') {
  const ranges = [12,24,36].map(value => `<button type="button" data-range="${value}" class="${state.range===value?'is-active':''}">${value}M</button>`).join('');
  return `<div class="data-panel"><div class="panel-head"><div><h3>${title}</h3><p>${subtitle}</p></div><div class="range-switch" aria-label="趨勢期間">${ranges}</div></div><div class="chart-wrap">${lineChart(selectedSeries(district), title)}</div></div>`;
}

// ---------- 全市 ----------
function cityInsight(city) {
  if (monthStatus() === 'local_source_gap') return `${monthLabel(state.month)}官方已可查詢，但本站尚未回補這段來源批次；畫面保留月份位置，但不把不完整資料當成完整量能。`;
  if (monthStatus() === 'official_pending' || monthStatus() === 'unpublished') return `${marketLabel()}官方依每旬時程陸續登錄；${monthLabel(state.month)}尚未完整發布，0 筆不可解讀為沒有成交。`;
  if (monthStatus() === 'mixed') return `${monthLabel(state.month)}部分窗口本站缺口、部分官方尚未發布，本月數字僅供參考、不與完整月份比較。`;
  const ranking = city.district_ranking || [];
  if (!ranking.length) return '這個月份尚無足夠的行政區成交樣本。';
  const top = ranking[0];
  const active = ranking.filter(item => item.sample_count >= SAMPLE_MIN);
  const hot = [...active].sort((a,b) => b.sample_count-a.sample_count)[0] || top;
  const movement = city.year_over_year == null ? '目前樣本仍不足以做年比較' : `較去年同期${city.year_over_year>=0?'增加':'減少'} ${Math.abs(city.year_over_year).toFixed(1)}%`;
  return `${monthLabel(state.month)}，${marketLabel()}單價中位數為 <strong>${one(city.median_unit_price)} 萬／坪</strong>，${movement}；${hot.district}以 ${n(hot.sample_count)} 件成為本月交易最集中的行政區。`;
}

function rankingPanel(city) {
  const items = [...(city.district_ranking || [])];
  items.sort(state.rankBy === 'volume'
    ? (a,b) => b.sample_count-a.sample_count
    : (a,b) => (b.median_unit_price||0)-(a.median_unit_price||0));
  const maximum = Math.max(...items.map(item => state.rankBy === 'volume' ? item.sample_count : item.median_unit_price || 0), 1);
  const rows = items.map((item,index) => {
    const value = state.rankBy === 'volume' ? item.sample_count : item.median_unit_price;
    return `<button class="rank-row linked-district" data-district="${item.district}" type="button"><span class="rank-no">${String(index+1).padStart(2,'0')}</span><span class="rank-main"><span class="rank-name">${item.district}</span><span class="rank-track" aria-hidden="true"><span class="rank-fill" style="display:block;width:${Math.max(2,value/maximum*100)}%"></span></span></span><span class="rank-value">${state.rankBy==='volume'?n(value):one(value)}<small>${state.rankBy==='volume'?'件':'萬／坪'}</small></span></button>`;
  }).join('');
  return `<div class="data-panel"><div class="panel-head"><div><h3>行政區排行</h3><p>${monthLabel(state.month)}・點擊進入區域分析</p></div><div class="rank-switch"><button type="button" data-rank="price" class="${state.rankBy==='price'?'is-active':''}">單價</button><button type="button" data-rank="volume" class="${state.rankBy==='volume'?'is-active':''}">量能</button></div></div><div class="ranking">${rows || '<div class="empty-state">本月尚無排行資料</div>'}</div></div>`;
}

// 色階：單價越高越深（淺藍灰 → 深墨藍）；t 為 null 代表資料稀少，給中性灰
function priceFill(t) {
  if (t == null) return '#dfe3e2';
  const a = [214, 226, 236], b = [15, 35, 57];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function districtMap(city) {
  if (!GEO) return districtMapCircles(city);
  const lookup = Object.fromEntries((city.district_ranking || []).map(i => [i.district, i]));
  const prices = Object.values(lookup).map(i => i.median_unit_price).filter(v => v > 0);
  const pmin = prices.length ? Math.min(...prices) : 0;
  const pmax = prices.length ? Math.max(...prices) : 1;
  const norm = v => (v > 0) ? (pmax > pmin ? (v - pmin) / (pmax - pmin) : 0.5) : null;
  const areas = Object.values(GEO.districts).map(g => {
    const it = lookup[g.name] || { sample_count: 0, median_unit_price: null };
    const t = norm(it.median_unit_price);
    const cur = g.name === state.district ? ' is-current' : '';
    const priceTxt = it.median_unit_price ? `${one(it.median_unit_price)} 萬／坪` : '資料稀少';
    const lbl = `${g.name}・${priceTxt}・${n(it.sample_count || 0)} 件`;
    return `<path class="geo-area linked-district${cur}" data-district="${g.name}" d="${g.path}" fill="${priceFill(t)}" tabindex="0" role="button" aria-label="${esc('進入 ' + lbl)}"><title>${esc(lbl)}</title></path>`;
  }).join('');
  const labels = Object.values(GEO.districts).map(g => {
    const it = lookup[g.name] || {};
    const t = norm(it.median_unit_price);
    const cls = (t != null && t > 0.5) ? ' on-dark' : '';
    const price = it.median_unit_price ? `<tspan class="geo-price" x="${g.cx}" dy="1.25em">${one(it.median_unit_price)}</tspan>` : '';
    return `<text class="geo-label${cls}" x="${g.cx}" y="${g.cy}" text-anchor="middle" data-district="${g.name}">${g.name.replace('區', '')}${price}</text>`;
  }).join('');
  const glows = Object.values(GEO.districts).map(g => `<path class="geo-glow-path" data-glow="${g.name}" d="${g.path}"/>`).join('');
  return `<div class="geo-map-wrap"><svg class="geo-map" viewBox="${GEO.viewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="桃園市十三區房價地圖，顏色越深代表單價越高"><g class="geo-areas">${areas}</g><g class="geo-labels" aria-hidden="true">${labels}</g><g class="geo-glow" aria-hidden="true">${glows}</g></svg>${geoLegend(pmin, pmax)}</div>`;
}

function geoLegend(pmin, pmax) {
  if (!(pmax > pmin)) return '';
  const stops = [0, .25, .5, .75, 1].map(t => `<i style="background:${priceFill(t)}"></i>`).join('');
  return `<div class="geo-legend"><span class="geo-legend-cap">${marketLabel()}單價中位・${monthLabel(state.month)}</span><div class="geo-legend-bar">${stops}</div><div class="geo-legend-ends"><b>${one(pmin)} 萬</b><b>${one(pmax)} 萬</b></div><p class="geo-legend-note">顏色越深＝單價越高・灰色為資料稀少・滑過亮藍、點擊進入該區完整分析</p></div>`;
}

// ── 地圖縮放／平移（SVG viewBox，不需套件）──
let meVB = null, meFull = null, meDragged = false;
function meVBStr() { return `${meVB.x} ${meVB.y} ${meVB.w} ${meVB.h}`; }
function meClamp() {
  const ar = meFull.w / meFull.h;
  meVB.w = Math.min(meFull.w, Math.max(meFull.w / 8, meVB.w)); meVB.h = meVB.w / ar;
  meVB.x = Math.max(meFull.x, Math.min(meVB.x, meFull.x + meFull.w - meVB.w));
  meVB.y = Math.max(meFull.y, Math.min(meVB.y, meFull.y + meFull.h - meVB.h));
}
function meApply(svg) {
  svg.setAttribute('viewBox', meVBStr());
  svg.style.touchAction = (meVB.w < meFull.w - 0.5) ? 'none' : 'auto';   // 放大後才鎖頁面捲動以利拖曳
  svg.classList.toggle('is-zoomed', meVB.w < meFull.w - 0.5);
}
function meZoomAt(svg, cx, cy, factor) {
  const r = svg.getBoundingClientRect();
  const fx = (cx - r.left) / r.width, fy = (cy - r.top) / r.height;
  const px = meVB.x + fx * meVB.w, py = meVB.y + fy * meVB.h;
  meVB.w *= factor; meVB.h *= factor; meClamp();
  meVB.x = px - fx * meVB.w; meVB.y = py - fy * meVB.h; meClamp();
  meApply(svg);
}
function setupMapZoom() {
  const svg = $('.me-map'); if (!svg) return;
  const [fx, fy, fw, fh] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  meFull = { x: fx, y: fy, w: fw, h: fh };
  if (!meVB) meVB = { ...meFull };
  meApply(svg);
  svg.addEventListener('wheel', e => { e.preventDefault(); meZoomAt(svg, e.clientX, e.clientY, e.deltaY < 0 ? 0.82 : 1 / 0.82); }, { passive: false });
  let drag = false, lx = 0, ly = 0;
  svg.addEventListener('pointerdown', e => { drag = true; meDragged = false; lx = e.clientX; ly = e.clientY; svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly) > 3) meDragged = true;
    const r = svg.getBoundingClientRect();
    meVB.x -= (e.clientX - lx) / r.width * meVB.w; meVB.y -= (e.clientY - ly) / r.height * meVB.h;
    lx = e.clientX; ly = e.clientY; meClamp(); svg.setAttribute('viewBox', meVBStr());
  });
  const end = () => { drag = false; setTimeout(() => meDragged = false, 0); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  $$('.me-zoom-ctl [data-zoom]').forEach(b => b.addEventListener('click', () => {
    const r = svg.getBoundingClientRect();
    if (b.dataset.zoom === 'reset') { meVB = { ...meFull }; meApply(svg); }
    else meZoomAt(svg, r.left + r.width / 2, r.top + r.height / 2, b.dataset.zoom === 'in' ? 0.7 : 1 / 0.7);
  }));
}

// 首頁地圖探索：左地圖＋右數據欄，點區更新右欄（不跳頁）
function mapExplorer(city) {
  if (!GEO) return '';
  const lookup = Object.fromEntries((city.district_ranking || []).map(i => [i.district, i]));
  const prices = Object.values(lookup).map(i => i.median_unit_price).filter(v => v > 0);
  const pmin = prices.length ? Math.min(...prices) : 0;
  const pmax = prices.length ? Math.max(...prices) : 1;
  const norm = v => (v > 0) ? (pmax > pmin ? (v - pmin) / (pmax - pmin) : 0.5) : null;
  const areas = Object.values(GEO.districts).map(g => {
    const it = lookup[g.name] || {};
    const t = norm(it.median_unit_price);
    const sel = g.name === state.mapSel ? ' is-sel' : '';
    const lbl = `${g.name}・${it.median_unit_price ? one(it.median_unit_price) + ' 萬/坪' : '資料稀少'}`;
    return `<path class="me-area${sel}" data-me="${g.name}" d="${g.path}" fill="${priceFill(t)}" tabindex="0" role="button" aria-label="${esc('選擇 ' + lbl)}"><title>${esc(lbl)}</title></path>`;
  }).join('');
  const labels = Object.values(GEO.districts).map(g => {
    const it = lookup[g.name] || {};
    const t = norm(it.median_unit_price);
    const cls = (t != null && t > 0.5) ? ' on-dark' : '';
    const price = it.median_unit_price ? `<tspan class="geo-price" x="${g.cx}" dy="1.25em">${one(it.median_unit_price)}</tspan>` : '';
    return `<text class="geo-label${cls}" x="${g.cx}" y="${g.cy}" text-anchor="middle">${g.name.replace('區', '')}${price}</text>`;
  }).join('');
  const glows = Object.values(GEO.districts).map(g => `<path class="geo-glow-path" data-glow="${g.name}" d="${g.path}"/>`).join('');
  return `<section class="section map-explorer-section" aria-label="地圖探索">
    <div class="section-heading-row"><div><p class="section-kicker">Explore / 地圖探索</p><h2>打開地圖，看懂桃園房價</h2></div><p class="section-deck">顏色越深代表單價中位越高。點任一行政區，右側即時顯示該區行情與最近成交。</p></div>
    <div class="map-explorer">
      <div class="me-map-wrap"><div class="me-map-box"><svg class="geo-map me-map" viewBox="${GEO.viewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="桃園市十三區房價地圖，可滾輪縮放、拖曳平移"><g class="geo-areas">${areas}</g><g class="geo-labels" aria-hidden="true">${labels}</g><g class="geo-glow" aria-hidden="true">${glows}</g></svg><div class="me-zoom-ctl"><button type="button" data-zoom="in" aria-label="放大">＋</button><button type="button" data-zoom="out" aria-label="縮小">－</button><button type="button" data-zoom="reset" aria-label="重設視野">⟲</button></div></div>${geoLegend(pmin, pmax)}</div>
      <aside class="me-panel" id="mePanel">${mapPanel(city)}</aside>
    </div>
  </section>`;
}

function mapPanel(city) {
  const sel = state.mapSel;
  if (!sel) {
    return `<div class="me-pan-inner me-empty">
      <p class="me-hint">◀ 點地圖上任一行政區</p>
      <p class="me-eyebrow">${marketLabel()}・桃園市・${monthLabel(state.month)}</p>
      <div class="me-big">${one(city.median_unit_price)}<small>萬／坪</small></div>
      <p class="me-sub">全市中位單價・本月 ${n(city.sample_count)} 件成交</p>
      <p class="me-note">點各區比較房價差異；上方可切換預售／中古與月份，地圖配色會跟著變。</p>
    </div>`;
  }
  const z = (getSnapshot().districts || {})[sel] || {};
  const mix = (z.trailing_24 || {}).type_mix || [];
  const seen = new Set(); const projs = [];
  for (const t of (z.recent_transactions || [])) {
    const p = t.project || '';
    if (!p || seen.has(p)) continue; seen.add(p);
    projs.push({ name: p, unit: t.unit_price, date: t.date });
    if (projs.length >= 5) break;
  }
  const chip = (label, v) => v == null ? '' : `<span class="me-chip ${v > 0 ? 'up' : v < 0 ? 'down' : 'flat'}">${label} ${v > 0 ? '▲' : v < 0 ? '▼' : ''}${Math.abs(v).toFixed(1)}%</span>`;
  const mixBars = mix.slice(0, 4).map(m => `<div class="me-mix-row"><span>${m.label}</span><span class="me-mix-track"><i style="width:${Math.max(3, m.percentage)}%"></i></span><b>${m.percentage.toFixed(0)}%</b></div>`).join('');
  const projRows = projs.length ? projs.map(p => `<li class="me-proj"><span class="me-proj-n">${esc(p.name)}</span><span class="me-proj-v">${one(p.unit)}<small> 萬</small></span></li>`).join('') : '<li class="me-proj muted">本月尚無成交建案</li>';
  return `<div class="me-pan-inner">
    <div class="me-head"><div><p class="me-eyebrow">${marketLabel()}・${monthLabel(state.month)}</p><h3 class="me-title">${sel}</h3></div><button type="button" class="me-enter" data-me-enter="${sel}">完整分析 →</button></div>
    <div class="me-big">${one(z.median_unit_price)}<small>萬／坪</small></div>
    <div class="me-chips">${chip('較上月', z.month_over_month)}${chip('較去年', z.year_over_year)}${z.versus_city != null ? `<span class="me-chip ${z.versus_city > 0 ? 'up' : 'down'}">${z.versus_city > 0 ? '高於' : '低於'}全市 ${Math.abs(z.versus_city).toFixed(1)}%</span>` : ''}</div>
    <div class="me-stat-row"><div><b>${n(z.sample_count || 0)}</b><small>本月件數</small></div><div><b>${n(z.median_total_price)}</b><small>總價中位（萬）</small></div></div>
    ${mixBars ? `<div class="me-block"><p class="me-block-t">房型分布（近24月）</p>${mixBars}</div>` : ''}
    <div class="me-block"><p class="me-block-t">最近成交建案</p><ul class="me-proj-list">${projRows}</ul></div>
    <button type="button" class="me-enter wide" data-me-enter="${sel}">進入 ${sel} 看全部建案與逐筆成交 →</button>
  </div>`;
}

function selectMapDistrict(name) {
  state.mapSel = (state.mapSel === name) ? '' : name;
  const panel = $('#mePanel'); if (panel) panel.innerHTML = mapPanel(getSnapshot().city);
  $$('.me-area').forEach(p => p.classList.toggle('is-sel', p.dataset.me === state.mapSel));
  bindMeEnter();
}

function bindMeEnter() {
  $$('[data-me-enter]').forEach(b => b.addEventListener('click', () => navigate({district: b.dataset.meEnter})));
}

function bindMapExplorer() {
  $$('.me-area').forEach(el => {
    el.addEventListener('click', () => { if (meDragged) return; selectMapDistrict(el.dataset.me); });
    el.addEventListener('mouseenter', () => syncDistrictHover(el.dataset.me, true));
    el.addEventListener('mouseleave', () => syncDistrictHover(el.dataset.me, false));
    el.addEventListener('focus', () => syncDistrictHover(el.dataset.me, true));
    el.addEventListener('blur', () => syncDistrictHover(el.dataset.me, false));
  });
  bindMeEnter();
  setupMapZoom();
}

// ── 商圈地圖（B 風格：道路線＋建案點，點建案看行情）──
const SHANGQUAN = { qingpu: { name: '青埔', bbox: { minx: 268400, miny: 2764000, maxx: 274400, maxy: 2770000 } } };
let SQ_GEO = null, SQ_LOADING = null, SQ_TRIED = {}, sqPidMeta = null;

// 商圈點色階：淺底專用（中藍→深夜藍，低價也看得見）
function sqPinFill(t) {
  if (t == null) return '#9aa6b2';
  const a = [120, 174, 208], b = [12, 30, 56];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * Math.max(0, Math.min(1, t))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}
function sqBuildMeta() {
  if (sqPidMeta || !PROJECTS) return sqPidMeta;
  sqPidMeta = {};
  for (const arr of Object.values(PROJECTS.districts || {})) for (const p of arr) sqPidMeta[p.pid] = p;
  return sqPidMeta;
}
function sqBuildings(id) {
  if (!GEO_PROJ) return [];
  const b = SHANGQUAN[id].bbox;   // 用緊框聚焦商圈核心（OSM 框會延伸太廣）
  return Object.entries(GEO_PROJ).filter(([, v]) => v.x >= b.minx && v.x <= b.maxx && v.y >= b.miny && v.y <= b.maxy)
    .map(([pid, v]) => ({ pid, ...v }));
}
function ensureShangquanData() {
  const id = state.shangquan || 'qingpu';
  if (PROJECTS && SQ_TRIED[id]) return;
  if (SQ_LOADING) return;
  SQ_LOADING = Promise.all([
    ensureProjectsIndex(),
    fetch(asset(`data/geo/shangquan_${id}.json`), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
  ]).then(([, sq]) => { if (sq) SQ_GEO = sq; SQ_TRIED[id] = true; SQ_LOADING = null; sqPidMeta = null; render(); });
}

function shangquanMap() {
  const id = state.shangquan || 'qingpu';
  if (!GEO_PROJ || !PROJECTS || !SQ_TRIED[id]) { ensureShangquanData(); return '<div class="empty-state">商圈地圖載入中…</div>'; }
  const meta = sqBuildMeta() || {};
  const b = SHANGQUAN[id].bbox;
  const W = b.maxx - b.minx, H = b.maxy - b.miny;
  const px = x => +(x - b.minx).toFixed(1), py = y => +(b.maxy - y).toFixed(1);
  const builds = sqBuildings(id);
  const prices = builds.map(x => (meta[x.pid] || {}).med).filter(v => v > 0).sort((a, b) => a - b);
  const q = f => prices.length ? prices[Math.min(prices.length - 1, Math.floor(prices.length * f))] : 0;
  const pmin = q(0.10), pmax = q(0.85) || 1;   // 穩健範圍，離群值夾到兩端
  const norm = v => (v > 0) ? (pmax > pmin ? Math.max(0, Math.min(1, (v - pmin) / (pmax - pmin))) : 0.5) : null;
  let roads = '', poi = '';
  if (SQ_GEO && SQ_GEO.id === id) {
    roads = (SQ_GEO.roads || []).map(r => `<polyline class="sq-road cls-${r.cls}" points="${r.pts.map(p => px(p[0]) + ',' + py(p[1])).join(' ')}"/>`).join('')
      + (SQ_GEO.rail || []).map(r => `<polyline class="sq-rail" points="${r.pts.map(p => px(p[0]) + ',' + py(p[1])).join(' ')}"/>`).join('');
    poi = (SQ_GEO.poi || []).map(p => `<g class="sq-poi type-${p.type}"><circle cx="${px(p.x)}" cy="${py(p.y)}" r="3.5"/><text x="${px(p.x) + 6}" y="${py(p.y) + 4}">${esc(p.name || '')}</text></g>`).join('');
  }
  const pins = builds.map(bd => {
    const m = meta[bd.pid] || {}; const cnt = (m.ps || 0) + (m.rs || 0);
    const r = (6 + Math.min(12, Math.sqrt(cnt) / 2.2)).toFixed(1);
    const sel = bd.pid === state.sqSel ? ' is-sel' : '';
    return `<circle class="sq-pin${sel}" data-sq="${bd.pid}" cx="${px(bd.x)}" cy="${py(bd.y)}" r="${r}" fill="${sqPinFill(norm(m.med))}"><title>${esc(bd.name)}${m.med ? ' ' + one(m.med) + '萬' : ''}</title></circle>`;
  }).join('');
  const legend = prices.length ? `<div class="sq-legend"><span>單價</span><i style="background:${sqPinFill(0)}"></i><i style="background:${sqPinFill(.5)}"></i><i style="background:${sqPinFill(1)}"></i><span>${one(pmin)}→${one(pmax)}萬</span></div>` : '';
  return `<div class="sq-wrap">
    <div class="sq-map-box"><svg class="sq-map" viewBox="0 0 ${W.toFixed(0)} ${H.toFixed(0)}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${SHANGQUAN[id].name}商圈建案地圖"><g class="sq-roads">${roads}</g><g class="sq-poi-layer">${poi}</g><g class="sq-pins">${pins}</g></svg>${roads ? '' : '<p class="sq-nomap">道路底圖準備中，先顯示建案點位</p>'}${legend}</div>
    <aside class="sq-panel" id="sqPanel">${sqPanel()}</aside>
  </div>`;
}
function sqPanel() {
  const id = state.shangquan || 'qingpu'; const meta = sqBuildMeta() || {}; const pid = state.sqSel;
  if (!pid || !meta[pid]) {
    return `<div class="me-pan-inner sq-empty"><p class="me-hint">◀ 點地圖上任一建案</p><p class="me-eyebrow">${SHANGQUAN[id].name}商圈</p><div class="me-big">${sqBuildings(id).length}<small>個建案</small></div><p class="me-sub">點越深＝單價越高・點大小＝成交量</p><p class="me-note">點一棟看成交行情與生命週期。道路與生活機能底圖整合中。</p></div>`;
  }
  const m = meta[pid];
  return `<div class="me-pan-inner"><div class="me-head"><div><p class="me-eyebrow">${m.district || ''}・建案</p><h3 class="me-title">${esc(m.name)}</h3></div></div>
    <div class="me-big">${one(m.med)}<small>萬／坪</small></div>
    <div class="me-stat-row"><div><b>${n(m.ps)}</b><small>預售筆數</small></div><div><b>${n(m.rs)}</b><small>中古筆數</small></div></div>
    <p class="me-note">最近登錄 ${m.last || '—'}</p>
    <button type="button" class="me-enter wide" data-sq-enter="${pid}">看 ${esc(m.name)} 完整實登與生命週期 →</button></div>`;
}
function selectSqPin(pid) {
  state.sqSel = (state.sqSel === pid) ? '' : pid;
  const p = $('#sqPanel'); if (p) p.innerHTML = sqPanel();
  $$('.sq-pin').forEach(c => c.classList.toggle('is-sel', c.dataset.sq === state.sqSel));
  $$('[data-sq-enter]').forEach(b => b.addEventListener('click', () => { location.href = '/project/' + b.dataset.sqEnter + '/'; }));
}
function bindShangquan() {
  $$('.sq-pin').forEach(c => c.addEventListener('click', () => selectSqPin(c.dataset.sq)));
  $$('[data-sq-enter]').forEach(b => b.addEventListener('click', () => { location.href = '/project/' + b.dataset.sqEnter + '/'; }));
}

// ══════ 統一主地圖：全市著色 → 放大見社區，單一連續縮放 ══════
let MM_VIEW = null, MM_FULL = null, MM_ROADS = null, MM_WATER = null, MM_ZONES = null, MM_DBBOX = null, MM_LOADING = null, MM_TRIED = false, MM_ANIM = null;
const MM_FEAT = new Set(['青埔', '航空城', '藝文特區', '中路特區', '經國特區', '小檜溪', 'A7體大', '中壢車站', '桃園車站', '大竹', '龍岡', '觀音工業區', '林口特定區']);
function mmProj() { const b = GEO.base_twd97; return { ox: X => +(X - b.x).toFixed(1), oy: Y => +(b.y - Y).toFixed(1) }; }
function mmDistrictBBox() {
  if (MM_DBBOX) return MM_DBBOX;
  MM_DBBOX = {};
  for (const g of Object.values(GEO.districts)) {
    const nums = (g.path.match(/-?\d+\.?\d*/g) || []).map(Number);
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (let i = 0; i < nums.length; i += 2) { a = Math.min(a, nums[i]); c = Math.max(c, nums[i]); b = Math.min(b, nums[i + 1]); d = Math.max(d, nums[i + 1]); }
    MM_DBBOX[g.name] = { minx: a, miny: b, maxx: c, maxy: d };
  }
  return MM_DBBOX;
}
function ensureMainMap() {
  if (MM_TRIED && PROJECTS) return;
  if (MM_LOADING) return;
  const g = rel => fetch(asset(rel), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  MM_LOADING = Promise.all([
    ensureProjectsIndex(), g('data/geo/roads_taoyuan.json'), g('data/geo/shangquan_qingpu.json'), g('data/geo/water_taoyuan.json'), g('data/geo/zones_taoyuan.json')
  ]).then(([, cityR, qp, water, zones]) => {
    MM_ROADS = { roads: [], rail: [] };
    for (const src of [cityR, qp]) if (src) { MM_ROADS.roads.push(...(src.roads || [])); MM_ROADS.rail.push(...(src.rail || [])); }
    MM_WATER = water; MM_ZONES = zones;
    MM_TRIED = true; MM_LOADING = null; sqPidMeta = null; render();
  });
}

function mainMap() {
  if (!GEO || !GEO_PROJ) return '<div class="empty-state">地圖載入中…</div>';
  if (!PROJECTS || !MM_TRIED) { ensureMainMap(); }
  const { ox, oy } = mmProj();
  if (!MM_FULL) { const [x, y, w, h] = GEO.viewBox.split(/\s+/).map(Number); MM_FULL = { x, y, w, h }; }
  if (!MM_VIEW) MM_VIEW = { ...MM_FULL };
  const city = getSnapshot().city;
  const lookup = Object.fromEntries((city.district_ranking || []).map(i => [i.district, i]));
  const dp = Object.values(lookup).map(i => i.median_unit_price).filter(v => v > 0);
  const dmin = dp.length ? Math.min(...dp) : 0, dmax = dp.length ? Math.max(...dp) : 1;
  const dnorm = v => (v > 0) ? (dmax > dmin ? (v - dmin) / (dmax - dmin) : 0.5) : null;
  const districts = Object.values(GEO.districts).map(g => {
    const it = lookup[g.name] || {}; const sel = g.name === state.mapSel ? ' is-sel' : '';
    return `<path class="mm-area${sel}" data-mmd="${g.name}" d="${g.path}" fill="${priceFill(dnorm(it.median_unit_price))}"><title>${esc(g.name)}${it.median_unit_price ? ' ' + one(it.median_unit_price) + '萬' : ''}</title></path>`;
  }).join('');
  const glows = Object.values(GEO.districts).map(g => `<path class="geo-glow-path" data-glow="${g.name}" d="${g.path}"/>`).join('');
  const dlabels = Object.values(GEO.districts).map(g => {
    const it = lookup[g.name] || {}; const t = dnorm(it.median_unit_price); const cls = (t != null && t > 0.5) ? ' on-dark' : '';
    return `<text class="mm-dlabel${cls}" x="${g.cx}" y="${g.cy}" text-anchor="middle">${g.name.replace('區', '')}${it.median_unit_price ? `<tspan class="mm-dprice" x="${g.cx}" dy="1.25em">${one(it.median_unit_price)} 萬/坪</tspan>` : ''}</text>`;
  }).join('');
  let roads = '', roadLabels = '';
  if (MM_ROADS) {
    roads = (MM_ROADS.roads || []).map(r => `<polyline class="mm-road cls-${r.cls}" points="${r.pts.map(p => ox(p[0]) + ',' + oy(p[1])).join(' ')}"/>`).join('')
      + (MM_ROADS.rail || []).map(r => `<polyline class="mm-rail" points="${r.pts.map(p => ox(p[0]) + ',' + oy(p[1])).join(' ')}"/>`).join('');
    const seen = new Set();
    roadLabels = (MM_ROADS.roads || []).filter(r => r.name && ['motorway', 'trunk', 'primary'].includes(r.cls)).map(r => {
      if (seen.has(r.name)) return ''; seen.add(r.name);
      const mid = r.pts[Math.floor(r.pts.length / 2)];
      return `<text class="mm-rlabel" x="${ox(mid[0])}" y="${oy(mid[1])}">${esc(r.name)}</text>`;
    }).join('');
  }
  let water = '';
  if (MM_WATER) {
    const polyPts = poly => poly.map(p => ox(p[0]) + ',' + oy(p[1])).join(' ');
    water = (MM_WATER.parks || []).map(p => `<polygon class="mm-park" points="${polyPts(p.poly)}"/>`).join('')
      + (MM_WATER.water || []).map(p => `<polygon class="mm-waterbody" points="${polyPts(p.poly)}"/>`).join('')
      + (MM_WATER.waterways || []).filter(r => r.name).map(r => `<polyline class="mm-river" points="${r.pts.map(p => ox(p[0]) + ',' + oy(p[1])).join(' ')}"><title>${esc(r.name)}</title></polyline>`).join('');
  }
  let zones = '', zlabels = '';
  if (MM_ZONES) {
    zones = (MM_ZONES.zones || []).map(z => {
      if (z.poly && z.poly.length) return `<polygon class="mm-zone" points="${z.poly.map(p => ox(p[0]) + ',' + oy(p[1])).join(' ')}"/>`;
      if (z.cx && z.r) return `<circle class="mm-zone" cx="${ox(z.cx)}" cy="${oy(z.cy)}" r="${z.r}"/>`;
      return '';
    }).join('');
    zlabels = (MM_ZONES.zones || []).map(z => {
      const nm = z.short || z.name;
      return `<text class="mm-zlabel${MM_FEAT.has(nm) ? ' feat' : ''}" x="${ox(z.cx)}" y="${oy(z.cy)}">${esc(nm)}</text>`;
    }).join('');
  }
  const meta = sqBuildMeta() || {};
  const bv = Object.entries(GEO_PROJ);
  const bp = bv.map(([pid]) => (meta[pid] || {}).med).filter(v => v > 0).sort((a, b) => a - b);
  const bq = f => bp.length ? bp[Math.min(bp.length - 1, Math.floor(bp.length * f))] : 0;
  const bmin = bq(0.1), bmax = bq(0.9) || 1;
  const bnorm = v => (v > 0) ? (bmax > bmin ? Math.max(0, Math.min(1, (v - bmin) / (bmax - bmin))) : 0.5) : null;
  const pins = bv.map(([pid, v]) => {
    const m = meta[pid] || {}; const sel = pid === state.sqSel ? ' is-sel' : '';
    return `<circle class="mm-pin${sel}" data-sq="${pid}" cx="${ox(v.x)}" cy="${oy(v.y)}" fill="${sqPinFill(bnorm(m.med))}"><title>${esc(v.name)}${m.med ? ' ' + one(m.med) + '萬' : ''}</title></circle>`;
  }).join('');
  const vb = `${MM_VIEW.x} ${MM_VIEW.y} ${MM_VIEW.w} ${MM_VIEW.h}`;
  return `<section class="section mainmap-section" aria-label="桃園房價主地圖">
    <div class="section-heading-row"><div><p class="section-kicker">Map / 桃園房價地圖</p><h2>看懂桃園房價</h2></div><p class="section-deck">顏色越深＝單價中位越高。滾輪放大、拖曳移動；放大後會浮現每一棟建案，點建案看成交行情。</p></div>
    <div class="mm-layout">
      <div class="mm-map-box"><svg class="mm" viewBox="${vb}" preserveAspectRatio="xMidYMid meet">
        <g class="mm-districts">${districts}</g>
        <g class="mm-glow" aria-hidden="true">${glows}</g>
        <g class="mm-water" aria-hidden="true">${water}</g>
        <g class="mm-zones" aria-hidden="true">${zones}</g>
        <g class="mm-roads" aria-hidden="true">${roads}</g>
        <g class="mm-pins">${pins}</g>
        <g class="mm-rlabels" aria-hidden="true">${roadLabels}</g>
        <g class="mm-dlabels" aria-hidden="true">${dlabels}</g>
        <g class="mm-zlabels" aria-hidden="true">${zlabels}</g>
      </svg>
      <div class="mm-zoom-ctl"><button type="button" data-mz="in" aria-label="放大">＋</button><button type="button" data-mz="out" aria-label="縮小">－</button><button type="button" data-mz="reset" aria-label="回全市">⟲</button></div>
      ${geoLegend(dmin, dmax)}</div>
      <aside class="mm-panel" id="mmPanel">${mainPanel()}</aside>
    </div>
  </section>`;
}
function mainPanel() {
  const meta = sqBuildMeta() || {};
  if (state.sqSel && meta[state.sqSel]) return mmBuildingCard(state.sqSel, PROJECT_CACHE[state.sqSel]);
  return mapPanel(getSnapshot().city);
}
function mmBuildingCard(pid, detail) {
  const m = (sqBuildMeta() || {})[pid] || {}; const g = (GEO_PROJ || {})[pid] || {};
  let extra = '';
  if (detail) {
    const s = detail.summary || {};
    const rows = [
      s.presale_med ? ['預售中位', one(s.presale_med) + ' 萬'] : null,
      s.resale_med ? ['中古中位', one(s.resale_med) + ' 萬'] : null,
      s.growth != null ? ['預售→轉售', (s.growth > 0 ? '+' : '') + s.growth + '%'] : null,
      s.hand_n ? ['已交屋', n(s.hand_n) + ' 筆'] : null
    ].filter(Boolean);
    extra = `<div class="mm-card-grid">${rows.map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>`;
    const rec = (detail.resale || []).concat(detail.presale || []).filter(r => r.date).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0];
    if (rec) extra += `<p class="mm-card-rec">最近成交 ${rec.date}${rec.addr ? '・' + esc(rec.addr) : ''}${rec.unit ? '・' + one(rec.unit) + ' 萬/坪' : ''}</p>`;
  } else extra = '<p class="me-note muted">載入建案詳情…</p>';
  return `<div class="me-pan-inner"><div class="me-head"><div><p class="me-eyebrow">${m.district || g.district || ''}・建案</p><h3 class="me-title">${esc(m.name || g.name || '')}</h3></div></div>
    <div class="me-big">${one(m.med)}<small>萬／坪</small></div>
    <div class="me-stat-row"><div><b>${n(m.ps)}</b><small>預售筆數</small></div><div><b>${n(m.rs)}</b><small>中古筆數</small></div></div>
    ${extra}
    <button type="button" class="me-enter wide" data-sq-enter="${pid}">看 ${esc(m.name || '')} 完整實登與生命週期 →</button></div>`;
}

function mmApply(svg) {
  svg.setAttribute('viewBox', `${MM_VIEW.x} ${MM_VIEW.y} ${MM_VIEW.w} ${MM_VIEW.h}`);
  const scale = MM_FULL.w / MM_VIEW.w;
  svg.classList.toggle('zoom-far', scale < 3);
  svg.classList.toggle('zoom-mid', scale >= 3 && scale < 9);
  svg.classList.toggle('zoom-near', scale >= 9);
  const r = svg.getBoundingClientRect();
  const pxPerU = r.width / MM_VIEW.w;
  svg.style.setProperty('--pr', (5.5 / (pxPerU || 1)) + 'px');
  svg.style.setProperty('--lf', (13 / (pxPerU || 1)) + 'px');
  svg.style.touchAction = scale > 1.05 ? 'none' : 'auto';
}
function mmClamp() {
  MM_VIEW.w = Math.min(MM_FULL.w, Math.max(MM_FULL.w / 60, MM_VIEW.w));
  MM_VIEW.h = MM_VIEW.w * (MM_FULL.h / MM_FULL.w);
  MM_VIEW.x = Math.max(MM_FULL.x - MM_VIEW.w * .15, Math.min(MM_VIEW.x, MM_FULL.x + MM_FULL.w - MM_VIEW.w * .85));
  MM_VIEW.y = Math.max(MM_FULL.y - MM_VIEW.h * .15, Math.min(MM_VIEW.y, MM_FULL.y + MM_FULL.h - MM_VIEW.h * .85));
}
function mmAnimate(target) {
  const svg = $('.mm'); if (!svg) return;
  if (MM_ANIM) cancelAnimationFrame(MM_ANIM);
  const from = { ...MM_VIEW }, t0 = performance.now(), dur = 520;
  const ease = t => 1 - Math.pow(1 - t, 3);
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = ease(k);
    MM_VIEW = { x: from.x + (target.x - from.x) * e, y: from.y + (target.y - from.y) * e, w: from.w + (target.w - from.w) * e, h: from.h + (target.h - from.h) * e };
    mmApply(svg);
    if (k < 1) MM_ANIM = requestAnimationFrame(step); else MM_ANIM = null;
  };
  MM_ANIM = requestAnimationFrame(step);
}
function mmZoomToDistrict(name) {
  const bb = mmDistrictBBox()[name]; if (!bb) return;
  const pad = 0.12, bw = (bb.maxx - bb.minx), bh = (bb.maxy - bb.miny);
  let w = Math.max(bw, bh * (MM_FULL.w / MM_FULL.h)) * (1 + pad * 2);
  let h = w * (MM_FULL.h / MM_FULL.w);
  if (h < bh * (1 + pad * 2)) { h = bh * (1 + pad * 2); w = h * (MM_FULL.w / MM_FULL.h); }
  mmAnimate({ x: (bb.minx + bb.maxx) / 2 - w / 2, y: (bb.miny + bb.maxy) / 2 - h / 2, w, h });
}
function mmSelectDistrict(name) {
  state.mapSel = name; state.sqSel = '';
  const p = $('#mmPanel'); if (p) p.innerHTML = mainPanel();
  $$('.mm-area').forEach(a => a.classList.toggle('is-sel', a.dataset.mmd === name));
  bindMmEnter();
  mmZoomToDistrict(name);
}
function mmSelectPin(pid) {
  state.sqSel = (state.sqSel === pid) ? '' : pid;
  const p = $('#mmPanel'); if (p) p.innerHTML = mainPanel();
  $$('.mm-pin').forEach(c => c.classList.toggle('is-sel', c.dataset.sq === state.sqSel));
  bindMmEnter();
  if (state.sqSel && !PROJECT_CACHE[pid]) {
    fetch(asset(`data/projects/${pid}.json`), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => {
      if (!d) return; PROJECT_CACHE[pid] = d;
      if (state.sqSel === pid) { const pp = $('#mmPanel'); if (pp) { pp.innerHTML = mmBuildingCard(pid, d); bindMmEnter(); } }
    }).catch(() => {});
  }
}
function bindMmEnter() {
  $$('#mmPanel [data-me-enter]').forEach(b => b.addEventListener('click', () => navigate({ district: b.dataset.meEnter })));
  $$('#mmPanel [data-sq-enter]').forEach(b => b.addEventListener('click', () => { location.href = '/project/' + b.dataset.sqEnter + '/'; }));
}
function setupMainMap() {
  const svg = $('.mm'); if (!svg) return;
  mmApply(svg);
  svg.addEventListener('wheel', e => {
    e.preventDefault();
    const r = svg.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    const px = MM_VIEW.x + fx * MM_VIEW.w, py = MM_VIEW.y + fy * MM_VIEW.h, f = e.deltaY < 0 ? 0.82 : 1 / 0.82;
    MM_VIEW.w *= f; mmClamp(); MM_VIEW.x = px - fx * MM_VIEW.w; MM_VIEW.y = py - fy * MM_VIEW.h; mmClamp(); mmApply(svg);
  }, { passive: false });
  let drag = false, lx = 0, ly = 0, moved = false, rect = null, raf = null;
  const applyVB = () => { if (raf) return; raf = requestAnimationFrame(() => { raf = null; svg.setAttribute('viewBox', `${MM_VIEW.x} ${MM_VIEW.y} ${MM_VIEW.w} ${MM_VIEW.h}`); }); };
  svg.addEventListener('pointerdown', e => { drag = true; moved = false; lx = e.clientX; ly = e.clientY; rect = svg.getBoundingClientRect(); svg.setPointerCapture(e.pointerId); });
  svg.addEventListener('pointermove', e => {
    if (!drag) return;
    if (Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly) > 3) moved = true;
    MM_VIEW.x -= (e.clientX - lx) / rect.width * MM_VIEW.w; MM_VIEW.y -= (e.clientY - ly) / rect.height * MM_VIEW.h;
    lx = e.clientX; ly = e.clientY; mmClamp(); applyVB();
  });
  const end = () => { drag = false; setTimeout(() => { svg._moved = moved; moved = false; }, 0); };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  $$('.mm-area').forEach(a => {
    a.addEventListener('click', () => { if (svg._moved) return; mmSelectDistrict(a.dataset.mmd); });
    a.addEventListener('mouseenter', () => syncDistrictHover(a.dataset.mmd, true));
    a.addEventListener('mouseleave', () => syncDistrictHover(a.dataset.mmd, false));
  });
  $$('.mm-pin').forEach(c => c.addEventListener('click', () => { if (svg._moved) return; mmSelectPin(c.dataset.sq); }));
  $$('.mm-zoom-ctl [data-mz]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.mz === 'reset') { state.mapSel = ''; state.sqSel = ''; const p = $('#mmPanel'); if (p) p.innerHTML = mainPanel(); mmAnimate({ ...MM_FULL }); }
    else { const cx = MM_VIEW.x + MM_VIEW.w / 2, cy = MM_VIEW.y + MM_VIEW.h / 2, f = b.dataset.mz === 'in' ? 0.6 : 1 / 0.6; let w = MM_VIEW.w * f; const sv = { ...MM_VIEW, w }; MM_VIEW = sv; mmClamp(); MM_VIEW.x = cx - MM_VIEW.w / 2; MM_VIEW.y = cy - MM_VIEW.h / 2; mmClamp(); mmAnimate({ ...MM_VIEW }); } }));
  bindMmEnter();
}

// ══════ MapLibre GL 主地圖（WebGL，取代 SVG）══════
let MAP = null, MAP_READY = false, DISTRICTS_GJ = null;
const GJ = id => asset('data/geo/geojson/' + id + '.geojson');

function mapHostHTML() {
  return `<section class="section mainmap-section" aria-label="桃園房價主地圖">
    <div class="section-heading-row"><div><p class="section-kicker">Map / 桃園房價地圖</p><h2>看懂桃園房價</h2></div><p class="section-deck">顏色越深＝單價中位越高。滑動、縮放看各區、生活圈與每一棟建案；點建案看成交行情。</p></div>
    <div class="mm-layout"><div class="mm-map-box"><div id="mlmap" class="mlmap"></div><div id="mmLegend" class="geo-legend"></div></div>
    <aside class="mm-panel" id="mmPanel">${mainPanel()}</aside></div></section>`;
}
function ensureMapHost() {
  const host = $('#mapHost'); if (!host) return;
  if (!host.dataset.init) { host.innerHTML = mapHostHTML(); host.dataset.init = '1'; bindMmEnter(); initMapLibre(); }
}
function initMapLibre() {
  if (MAP || !window.maplibregl) return;
  MAP = new maplibregl.Map({
    container: 'mlmap',
    style: { version: 8, glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf', sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#c6d0d9' } }] },
    center: [121.11, 24.99], zoom: 9.9, minZoom: 8.5, maxZoom: 17.5,
    maxBounds: [[120.80, 24.52], [121.60, 25.25]], attributionControl: false, dragRotate: false, pitchWithRotate: false
  });
  MAP.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  window.MAP = MAP;
  MAP.on('load', async () => {
    try { DISTRICTS_GJ = await fetch(GJ('districts')).then(r => r.json()); } catch (_) { DISTRICTS_GJ = { type: 'FeatureCollection', features: [] }; }
    MAP.addSource('districts', { type: 'geojson', data: DISTRICTS_GJ });
    ['zones', 'water', 'roads', 'buildings'].forEach(id => MAP.addSource(id, { type: 'geojson', data: GJ(id) }));
    mapAddLayers(); mapBindInteractions(); MAP_READY = true; updateDistrictColors();
  });
}
function mapAddLayers() {
  const F = ['Noto Sans Regular'], FB = ['Noto Sans Bold'];
  const L = (o) => MAP.addLayer(o);
  L({ id: 'district-fill', type: 'fill', source: 'districts', paint: { 'fill-color': ['coalesce', ['get', 'pcolor'], '#b9c4cf'], 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 1, 12.5, 0.9, 14, 0.35] } });
  L({ id: 'district-outline', type: 'line', source: 'districts', paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 13, 1.6], 'line-opacity': 0.7 } });
  L({ id: 'park-fill', type: 'fill', source: 'water', filter: ['==', ['get', 'kind'], 'park'], minzoom: 11, paint: { 'fill-color': '#9ec49a', 'fill-opacity': 0.5 } });
  L({ id: 'water-fill', type: 'fill', source: 'water', filter: ['==', ['get', 'kind'], 'water'], minzoom: 10, paint: { 'fill-color': '#9fc2de', 'fill-opacity': 0.85 } });
  L({ id: 'river-line', type: 'line', source: 'water', filter: ['==', ['get', 'kind'], 'river'], minzoom: 11.5, paint: { 'line-color': '#7fa8c9', 'line-width': ['interpolate', ['linear'], ['zoom'], 11, 0.5, 15, 2.2] } });
  L({ id: 'zone-fill', type: 'fill', source: 'zones', minzoom: 10, paint: { 'fill-color': '#b7965b', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 10, 0.05, 13, 0.14] } });
  L({ id: 'zone-outline', type: 'line', source: 'zones', minzoom: 10, paint: { 'line-color': '#9c7b3c', 'line-width': 1.4, 'line-dasharray': [3, 2], 'line-opacity': 0.75 } });
  L({ id: 'road-line', type: 'line', source: 'roads', filter: ['==', ['get', 'kind'], 'road'], minzoom: 10, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['match', ['get', 'cls'], 'motorway', '#efb54a', 'trunk', '#f3c468', 'primary', '#f6d784', '#ffffff'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, ['match', ['get', 'cls'], 'motorway', 1.6, 'trunk', 1.3, 'primary', 1, 0.4], 15, ['match', ['get', 'cls'], 'motorway', 6, 'trunk', 5, 'primary', 4, 2.2]] } });
  L({ id: 'rail-line', type: 'line', source: 'roads', filter: ['==', ['get', 'kind'], 'rail'], minzoom: 11, paint: { 'line-color': '#8a94a0', 'line-width': 1.2, 'line-dasharray': [3, 2] } });
  L({ id: 'building-circle', type: 'circle', source: 'buildings', minzoom: 12, paint: { 'circle-color': ['case', ['==', ['get', 'med'], null], '#9aa6b2', ['interpolate', ['linear'], ['get', 'med'], 22, '#84b4d4', 42, '#43719f', 75, '#11243a']], 'circle-radius': ['interpolate', ['linear'], ['zoom'], 12, 2.2, 14, 4.5, 17, 9], 'circle-stroke-color': '#fff', 'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 12, 0.4, 15, 1.1], 'circle-opacity': ['interpolate', ['linear'], ['zoom'], 11.8, 0, 12.4, 1] } });
  L({ id: 'zone-label', type: 'symbol', source: 'zones', minzoom: 9.5, maxzoom: 15, layout: { 'text-field': ['get', 'short'], 'text-font': FB, 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 14, 15], 'text-max-width': 6, 'symbol-sort-key': 1 }, paint: { 'text-color': '#6e551f', 'text-halo-color': 'rgba(255,253,248,.92)', 'text-halo-width': 1.6 } });
  L({ id: 'road-label', type: 'symbol', source: 'roads', filter: ['all', ['==', ['get', 'kind'], 'road'], ['in', ['get', 'cls'], ['literal', ['motorway', 'trunk', 'primary', 'secondary']]]], minzoom: 13, layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': F, 'text-size': 11 }, paint: { 'text-color': '#37434d', 'text-halo-color': '#c6d0d9', 'text-halo-width': 1.6 } });
  L({ id: 'building-label', type: 'symbol', source: 'buildings', minzoom: 15, layout: { 'text-field': ['get', 'name'], 'text-font': F, 'text-size': 11, 'text-offset': [0, 1], 'text-anchor': 'top', 'text-optional': true }, paint: { 'text-color': '#1a2a3a', 'text-halo-color': '#fff', 'text-halo-width': 1.4 } });
  L({ id: 'district-label', type: 'symbol', source: 'districts', maxzoom: 12, layout: { 'text-field': ['coalesce', ['get', 'plabel'], ['get', 'name']], 'text-font': FB, 'text-size': ['interpolate', ['linear'], ['zoom'], 9, 13, 11.5, 18], 'text-max-width': 8, 'symbol-sort-key': 0 }, paint: { 'text-color': '#16324f', 'text-halo-color': 'rgba(255,255,255,.85)', 'text-halo-width': 1.8 } });
}
function updateDistrictColors() {
  if (!MAP_READY || !DISTRICTS_GJ) return;
  const ranking = (getSnapshot().city.district_ranking) || [];
  const lookup = Object.fromEntries(ranking.map(i => [i.district, i]));
  const prices = ranking.map(i => i.median_unit_price).filter(v => v > 0);
  const pmin = prices.length ? Math.min(...prices) : 0, pmax = prices.length ? Math.max(...prices) : 1;
  const norm = v => (v > 0) ? (pmax > pmin ? (v - pmin) / (pmax - pmin) : 0.5) : null;
  const feats = DISTRICTS_GJ.features.map(f => {
    const it = lookup[f.properties.name] || {};
    return { type: 'Feature', geometry: f.geometry, properties: { name: f.properties.name, slug: f.properties.slug, pcolor: priceFill(norm(it.median_unit_price)), plabel: f.properties.name.replace('區', '') + (it.median_unit_price ? '\n' + one(it.median_unit_price) + ' 萬/坪' : '') } };
  });
  const src = MAP.getSource('districts'); if (src) src.setData({ type: 'FeatureCollection', features: feats });
  const lg = $('#mmLegend');
  if (lg && prices.length) lg.innerHTML = `<span class="geo-legend-cap">${marketLabel()}單價中位・${monthLabel(state.month)}</span><div class="geo-legend-bar"><i style="background:${priceFill(0)}"></i><i style="background:${priceFill(.33)}"></i><i style="background:${priceFill(.66)}"></i><i style="background:${priceFill(1)}"></i></div><div class="geo-legend-ends"><b>${one(pmin)} 萬</b><b>${one(pmax)} 萬</b></div><p class="geo-legend-note">顏色越深＝單價越高・放大看生活圈與每棟建案</p>`;
}
function mapBoundsOf(geom) {
  let a = 180, b = 90, c = -180, d = -90;
  const walk = x => { if (typeof x[0] === 'number') { a = Math.min(a, x[0]); c = Math.max(c, x[0]); b = Math.min(b, x[1]); d = Math.max(d, x[1]); } else x.forEach(walk); };
  walk(geom.coordinates); return [[a, b], [c, d]];
}
function mapClickDistrict(name) {
  if (MAP.getZoom() > 12.3) return;
  state.mapSel = name; state.sqSel = '';
  const f = DISTRICTS_GJ.features.find(x => x.properties.name === name);
  if (f) MAP.fitBounds(mapBoundsOf(f.geometry), { padding: 50, duration: 700, maxZoom: 13.2 });
  const p = $('#mmPanel'); if (p) { p.innerHTML = mainPanel(); bindMmEnter(); }
}
function mapClickBuilding(pid) {
  state.sqSel = pid;
  const p = $('#mmPanel'); if (p) { p.innerHTML = mmBuildingCard(pid, PROJECT_CACHE[pid]); bindMmEnter(); }
  if (!PROJECT_CACHE[pid]) fetch(asset(`data/projects/${pid}.json`), { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => {
    if (!d) return; PROJECT_CACHE[pid] = d; if (state.sqSel === pid) { const pp = $('#mmPanel'); if (pp) { pp.innerHTML = mmBuildingCard(pid, d); bindMmEnter(); } }
  }).catch(() => {});
}
function mapBindInteractions() {
  MAP.on('click', 'building-circle', e => { if (e.features[0]) mapClickBuilding(e.features[0].properties.pid); });
  MAP.on('click', 'district-fill', e => { if (e.features[0]) mapClickDistrict(e.features[0].properties.name); });
  for (const ly of ['building-circle', 'district-fill']) {
    MAP.on('mouseenter', ly, () => MAP.getCanvas().style.cursor = 'pointer');
    MAP.on('mouseleave', ly, () => MAP.getCanvas().style.cursor = '');
  }
}

function districtMapCircles(city) {
  const lookup = Object.fromEntries((city.district_ranking || []).map(item => [item.district,item]));
  const maxCount = Math.max(...Object.values(lookup).map(item => item.sample_count), 1);
  const nodes = DATA.meta.districts.filter(d=>d).map(district => {
    const item = lookup[district] || {sample_count:0,median_unit_price:null};
    const pos = districtPositions[district] || [50,50];
    const size = 62 + Math.sqrt(item.sample_count/maxCount)*46;
    const current = district === state.district ? ' is-current' : '';
    return `<button type="button" class="district-node linked-district${current}" data-district="${district}" style="--x:${pos[0]}%;--y:${pos[1]}%;--size:${size}px" aria-label="查看${district}行情，本月 ${item.sample_count?n(item.sample_count)+' 件':'無成交'}"><b>${district.replace('區','')}</b><small>${item.sample_count?n(item.sample_count)+' 件':'無成交'}</small></button>`;
  }).join('');
  return `<div class="district-stage" aria-label="桃園行政區相對位置索引">${nodes}</div><div class="map-disclaimer">圓點大小代表本月成交量・相對位置索引，非行政界線地圖・點圓點進入該區分析</div>`;
}

function districtGrid(city) {
  const lookup = Object.fromEntries((city.district_ranking || []).map(item => [item.district,item]));
  const ordered = [...DATA.meta.districts].filter(d=>d).sort((a,b)=>(lookup[b]?.sample_count||0)-(lookup[a]?.sample_count||0));
  const list = ordered.map(district => {
    const item = lookup[district] || {sample_count:0,median_unit_price:null};
    return `<button type="button" class="linked-district" data-district="${district}"><b>${district}</b><span>${one(item.median_unit_price)} 萬</span><small>${n(item.sample_count)} 件</small></button>`;
  }).join('');
  return `<div class="district-list wide">${list}</div>`;
}

function cityTransactions() {
  const snap = getSnapshot().districts || {};
  let rows = [];
  DATA.meta.districts.filter(d=>d).forEach(d => (snap[d]?.recent_transactions || []).forEach(t => rows.push({...t, district:d})));
  rows.sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  rows = rows.slice(0, 50);
  const body = rows.map(t => `<tr><td data-l="登錄日">${t.date||''}</td><td data-l="行政區"><button type="button" class="tx-dist linked-district" data-district="${t.district}">${t.district}</button></td><td data-l="建案／社區" class="c-head">${esc(t.project||'—')}</td><td data-l="型態">${esc(t.type||'')}</td><td data-l="單價" class="num">${one(t.unit_price)}</td><td data-l="總價" class="num">${n(t.total_price)}</td><td data-l="坪數" class="num">${one(t.ping)}</td></tr>`).join('');
  return `<div class="data-panel"><div class="panel-head"><div><h3>全市最新成交</h3><p>${marketLabel()}・${monthLabel(state.month)}・彙整各區最新登錄，取最近 50 筆</p></div></div><div class="tx-scroll"><table class="tx-table m-cards-table"><thead><tr><th>登錄日</th><th>行政區</th><th>建案／社區</th><th>型態</th><th>單價</th><th>總價</th><th>坪數</th></tr></thead><tbody>${body || '<tr><td colspan="7">本月尚無成交資料</td></tr>'}</tbody></table></div><p class="tx-note">點行政區可看該區完整逐筆與各建案生命週期。</p></div>`;
}

function summaryFor(district, market = state.market, month = marketMonth(market)) {
  return BeidoSummary.build(BeidoSummary.context({
    market, district: district || null, window: state.range, month, data: DATA,
    snapshot: getSnapshot(market, month),
    presaleFile: district ? PRESALE[district] : undefined,
    population: district ? POPULATION : undefined
  }));
}
function summaryBlock(s, kicker) {
  return `<section class="auto-summary" aria-label="自動市場總結"><p class="section-kicker">${kicker}</p><h2 class="auto-q">${esc(s.question)}</h2><p class="auto-text">${esc(s.text)}</p><p class="auto-foot">依實價登錄期間統計以固定規則產生・數字與下方圖表同源・非個別物件估價</p></section>`;
}

function renderCity() {
  const city = getSnapshot().city;
  const incompleteText = statusSentence();
  const s = summaryFor(null);
  $('#cityView').innerHTML = `
    <section class="section" aria-labelledby="cityTitle">
      <div class="section-heading-row"><div><p class="section-kicker">Market Snapshot / ${state.month}</p><h2 id="cityTitle">桃園市成交快照</h2></div><p class="section-deck">${incompleteText}。單價採去車位後的中位數，避免少數極端交易扭曲市場中心。</p></div>
      <div class="kpi-grid">
        ${kpi('成交單價中位數', one(city.median_unit_price), '萬／坪', changeOrHold(city.year_over_year,'較去年同期'))}
        ${kpi(isIncomplete()?'目前資料筆數':'本月成交件數', sampleDisplay(city.sample_count), isUnavailable()?'':'件', isUnavailable()?'不可解讀為零成交':changeOrHold(city.month_over_month,'單價較上月'))}
        ${kpi('成交總價中位數', n(city.median_total_price), '萬元', `樣本 ${n(city.sample_count)} 件`)}
        ${kpi('近 12 月樣本', n((city.trailing_12||{}).sample_count), '件', `全市行情基礎`)}
      </div>
      <p class="editorial-read">${cityInsight(city)}</p>
    </section>
    <div class="section">${summaryBlock(s, `Auto Summary / 近 ${state.range} 月`)}</div>
    <section class="section city-nav-section" aria-label="成交行情入口">
      <div class="city-tabs">${cityTabMenu()}</div>
    </section>
    <section class="section" id="cityTabZone">${cityTabContent(city)}</section>`;
}

function cityTabMenu() {
  const tabs = [
    {k:'rank', n:'01', t:'房價排行', d:'各區單價高低與本月熱區'},
    {k:'grid', n:'02', t:'桃園13區房市', d:'逐區點入看價格、人口、建案'},
    {k:'tx',   n:'03', t:'逐筆成交', d:'查詢最新完整實登'},
    {k:'people', n:'04', t:'人口×房價', d:'各區人口與房價年增交叉'}
  ];
  return tabs.map(x => `<button type="button" class="city-tab ${state.cityTab===x.k?'is-active':''}" data-citytab="${x.k}" aria-pressed="${state.cityTab===x.k}"><span class="ct-no" aria-hidden="true">${x.n}</span><span class="ct-body"><b>${x.t}</b><small>${x.d}</small></span></button>`).join('');
}

function cityTabContent(city) {
  if (state.cityTab === 'grid')
    return `<div class="section-heading-row"><div><p class="section-kicker">Districts / 13</p><h2>桃園十三區，不是一個市場</h2></div><p class="section-deck">各區產品組成與熱度差異很大。點任一區，價格趨勢、分位、人口與成交明細會沿用目前市場與月份。</p></div>${districtGrid(city)}`;
  if (state.cityTab === 'map')
    return `<div class="section-heading-row"><div><p class="section-kicker">Map / 地圖看數據</p><h2>地圖上的房價深淺</h2></div><p class="section-deck">依行政區界著色，顏色越深代表單價中位越高；滑過會亮起淺藍，點下去看該區完整分析。</p></div><div class="district-layout single map">${districtMap(city)}</div>`;
  if (state.cityTab === 'shangquan')
    return `<div class="section-heading-row"><div><p class="section-kicker">Shangquan / 商圈地圖</p><h2>青埔商圈・每一棟建案</h2></div><p class="section-deck">高鐵特區逐棟建案地圖，點越深＝單價越高、點越大＝成交越多。點任一棟看成交行情，再進完整生命週期。</p></div><div class="district-layout sq">${shangquanMap()}</div>`;
  if (state.cityTab === 'tx')
    return `<div class="section-heading-row"><div><p class="section-kicker">Transactions / 逐筆成交</p><h2>全市最新逐筆成交</h2></div><p class="section-deck">彙整各區最新登錄，切換月份後停在你選定的觀察點。</p></div>${cityTransactions()}`;
  if (state.cityTab === 'people')
    return `<div class="section-heading-row"><div><p class="section-kicker">Population × Price</p><h2>人口規模與房價年增</h2></div><p class="section-deck">把居住需求的底盤（人口、戶數）與房價變化放在同一張表；房價年增以近 12 月中位單價對比前一年同期 12 月計算。</p></div>${crossPanel('')}`;
  return `<div class="section-heading-row"><div><p class="section-kicker">Ranking / 房價排行</p><h2>價格與量能，不分開看</h2></div><p class="section-deck">柱狀看成交量、折線看單價中位數；右側依單價或量能排出各區順位。</p></div><div class="analysis-grid">${chartPanel('桃園市月度走勢', `${marketLabel()}・截至 ${monthLabel(state.month)}`)}${rankingPanel(city)}</div>`;
}

// ---------- 人口 × 房價交叉（WP2） ----------
function crossRows() {
  const now = getSnapshot(), prev = getSnapshot(state.market, yearAgo(state.month));
  const havePrev = hasSnapshot(state.market, yearAgo(state.month));
  const pops = (POPULATION && POPULATION.districts) || {};
  return DATA.meta.districts.filter(d => d).map(d => {
    const t = (now.districts[d] || {}).trailing_12, tp = (prev.districts[d] || {}).trailing_12;
    const p = pops[d] || {};
    const yoy = havePrev && t && tp && isNum(t.p50_unit_price) && isNum(tp.p50_unit_price) && t.sample_count >= SAMPLE_MIN && tp.sample_count >= SAMPLE_MIN
      ? (t.p50_unit_price / tp.p50_unit_price - 1) * 100 : null;
    // 產品組成位移：任一型態占比變動 >15 個百分點，年增可能來自產品差異而非同質漲跌
    const share = (x, label) => ((x && x.type_mix || []).find(m => m.label === label) || {}).percentage || 0;
    const labels = new Set([...((t && t.type_mix) || []), ...((tp && tp.type_mix) || [])].map(m => m.label));
    const shift = yoy != null && [...labels].some(l => Math.abs(share(t, l) - share(tp, l)) > 15);
    return { d, pop: p.pop, hh: p.households, n12: t ? t.sample_count : 0, perK: t && p.pop ? t.sample_count / p.pop * 1000 : null, p50: t ? t.p50_unit_price : null, yoy, shift, ready: havePrev };
  });
}
function crossPanel(current) {
  const rows = crossRows();
  if (!rows.some(r => r.ready)) return `<div class="data-panel"><div class="empty-state"><strong>載入對照資料中…</strong></div></div>`;
  const maxYoy = Math.max(...rows.map(r => Math.abs(r.yoy || 0)), 1);
  const body = rows.sort((a, b) => (b.yoy ?? -999) - (a.yoy ?? -999)).map(r => {
    const bar = r.yoy == null ? '<span class="muted">樣本不足</span>'
      : `<span class="yoy-wrap"><span class="diverge" aria-hidden="true"><span class="diverge-fill ${r.yoy >= 0 ? 'up' : 'down'}" style="width:${Math.abs(r.yoy)/maxYoy*50}%"></span></span><b class="change ${r.yoy>0?'up':r.yoy<0?'down':'flat'}">${r.yoy>0?'+':''}${r.yoy.toFixed(1)}%</b></span>${r.shift ? '<i class="tag warn" title="產品型態占比較去年變動超過 15 個百分點">組成變動大</i>' : ''}`;
    return `<tr class="${r.d===current?'is-current':''}"><td class="c-head"><button type="button" class="tx-dist linked-district" data-district="${r.d}"${r.d===current?' aria-current="true"':''}>${r.d}</button></td><td data-l="現住人口" class="num">${n(r.pop)}</td><td data-l="戶數" class="num col-hh">${n(r.hh)}</td><td data-l="近12月成交" class="num">${n(r.n12)}</td><td data-l="每千人成交" class="num">${r.perK==null?'—':r.perK.toFixed(1)}</td><td data-l="中位單價" class="num">${one(r.p50)}</td><td data-l="房價年增" class="yoy-cell c-wide">${bar}</td><td data-l="人口年增" class="num muted">準備中</td></tr>`;
  }).join('');
  const period = (POPULATION && POPULATION.meta && POPULATION.meta.period) || '';
  return `<div class="data-panel"><div class="panel-head"><div><h3>人口年增 vs 房價年增</h3><p>${marketLabel()}・近 12 月（截至 ${monthLabel(state.month)}）vs 前一年同期・人口截至 ${period}</p></div></div>
    <div class="transaction-wrap"><table class="tx-table cross-table m-cards-table"><caption class="sr-only">各行政區人口與房價年增對照</caption><thead><tr><th>行政區</th><th>現住人口</th><th class="col-hh">戶數</th><th>近12月成交</th><th>每千人成交</th><th>中位單價</th><th>房價年增</th><th>人口年增</th></tr></thead><tbody>${body}</tbody></table></div>
    <p class="tx-note">「組成變動大」表示該區成交的建物型態占比較去年同期位移超過 15 個百分點，年增數字可能主要反映產品差異。人口年增需要逐月戶籍人口序列，目前站內只有單期（${period}）資料，欄位標示「準備中」，補齊後即可直接對照。</p></div>`;
}

// ---------- 行政區：共用面板 ----------
function comparisonBars(rows) {
  const maximum = Math.max(...rows.map(r => r.value || 0), 1);
  return rows.map(r => `<div><div class="compare-line-head"><span>${r.label}</span><b>${r.fmt(r.value)} ${r.unit}</b></div><div class="compare-track" aria-hidden="true"><div class="compare-fill ${r.gold?'gold':''}" style="width:${(r.value||0)/maximum*100}%"></div></div></div>`).join('');
}
function comparisonPanel(snapshot, district) {
  const t = snapshot['trailing_' + state.range];
  const cityT = getSnapshot().city['trailing_' + state.range];
  const total = state.metric === 'total';
  const unit = total ? '萬元' : '萬／坪', f = total ? n : one;
  const pv = t ? (total ? t.p50_total_price : t.p50_unit_price) : null;
  const pc = total ? (cityT && cityT.p50_total_price) : (t && t.city_median_unit_price);
  const mv = total ? snapshot.median_total_price : snapshot.median_unit_price;
  const mc = total ? getSnapshot().city.median_total_price : snapshot.city_median_unit_price;
  const rel = (a, b) => (isNum(a) && isNum(b) && b > 0) ? (a / b - 1) * 100 : null;
  const pr = rel(pv, pc), mr = rel(mv, mc);
  const say = (r, what) => r == null ? `${what}樣本不足，暫不比較。` : `${what}${district}${total?'總價':'單價'}中位數${Math.abs(r) < 0.05 ? '與全市持平' : `${r>0?'高於':'低於'}全市 ${Math.abs(r).toFixed(1)}%`}。`;
  return `<div class="data-panel compare-panel"><div class="compare-copy"><p class="section-kicker">City Benchmark</p><h3>與桃園市同期比較</h3><p>${say(pr, `近 ${state.range} 個月，`)}${say(isIncomplete() ? null : mr, '單月看，')}這是市場樣本比較，不等同於個別住宅估價。</p></div>
    <div class="compare-bars"><p class="compare-cap">近 ${state.range} 個月中位${total?'總價':'單價'}</p>${comparisonBars([{label:district, value:pv, unit, fmt:f, gold:true},{label:'桃園市', value:pc, unit, fmt:f}])}
    <p class="compare-cap">${monthLabel(state.month)}單月</p>${comparisonBars([{label:district, value:mv, unit, fmt:f, gold:true},{label:'桃園市', value:mc, unit, fmt:f}])}</div></div>`;
}

function percentilePanel(snapshot) {
  const t = snapshot['trailing_' + state.range];
  if (!t || t.p50_unit_price == null) return `<div class="data-panel"><div class="empty-state"><strong>分位樣本不足</strong>近 ${state.range} 月至少需要 4 筆有效單價。</div></div>`;
  const min = Math.max(0, t.p25_unit_price - (t.p75_unit_price-t.p25_unit_price)*.5);
  const max = t.p75_unit_price + (t.p75_unit_price-t.p25_unit_price)*.5 || t.p75_unit_price+1;
  const pos = value => 6 + (value-min)/Math.max(1e-6, max-min)*88;
  return `<div class="data-panel distribution"><h3>主力價位帶</h3><p>近 ${state.range} 個月中間一半的成交落在 P25 至 P75，P50 是典型成交位置。</p><div class="percentile-scale" aria-hidden="true"><div class="percentile-line"></div><div class="percentile-point" style="left:${pos(t.p25_unit_price)}%"><span><b>${one(t.p25_unit_price)}</b><small>P25 萬／坪</small></span></div><div class="percentile-point median" style="left:${pos(t.p50_unit_price)}%"><span><b>${one(t.p50_unit_price)}</b><small>P50 萬／坪</small></span></div><div class="percentile-point" style="left:${pos(t.p75_unit_price)}%"><span><b>${one(t.p75_unit_price)}</b><small>P75 萬／坪</small></span></div></div><table class="triplet-table"><thead><tr><th>統計項目</th><th>P25</th><th>P50</th><th>P75</th></tr></thead><tbody><tr><th scope="row">成交單價（萬／坪）</th><td>${one(t.p25_unit_price)}</td><td class="median-cell">${one(t.p50_unit_price)}</td><td>${one(t.p75_unit_price)}</td></tr><tr><th scope="row">成交總價（萬）</th><td>${n(t.p25_total_price)}</td><td class="median-cell">${n(t.p50_total_price)}</td><td>${n(t.p75_total_price)}</td></tr><tr><th scope="row">建物坪數（坪）</th><td>${one(t.p25_ping)}</td><td class="median-cell">${one(t.p50_ping)}</td><td>${one(t.p75_ping)}</td></tr></tbody></table></div>`;
}

function mixBars(rows, cap = 8) {
  const max = Math.max(...rows.map(r => r.percentage || 0), 1);
  return rows.slice(0, cap).map((item, i) => `<div class="mix-row"><div class="mix-row-head"><span>${esc(item.label)}</span><span>${n(item.count)} 件・${one(item.percentage)}%</span></div><div class="mix-track" aria-hidden="true"><div class="mix-fill${i===0?' lead':''}" style="width:${(item.percentage||0)/max*100}%"></div></div></div>`).join('');
}
function mixPanel(snapshot, which = 'type') {
  const t = snapshot['trailing_' + state.range] || {};
  const rows = [...((which === 'type' ? t.type_mix : t.floor_mix) || [])].sort((a, b) => b.count - a.count);
  const title = which === 'floor' ? '樓層分布' : state.market === 'presale' ? '格局（房數）分布' : '建物型態';
  const deck = which === 'floor' ? '依成交樓層分低／中／高層；「其他」為透天或樓層欄位無法判讀者。' : '近期成交組成，協助辨認價格變化是否來自產品差異。';
  return `<div class="data-panel mix-panel"><h3>${title}</h3><p>近 ${state.range} 個月・${deck}</p>${mixBars(rows) || '<div class="empty-state">尚無產品組成資料</div>'}</div>`;
}

// P25–P75 價位帶（單價／總價／坪數）
function rangeBand(label, p25, p50, p75, scaleMax, f, unit) {
  if (!isNum(p50)) return `<div class="band-row"><div class="band-head"><span>${label}</span><span>樣本不足</span></div></div>`;
  const pos = v => Math.max(0, Math.min(100, v / scaleMax * 100));
  return `<div class="band-row"><div class="band-head"><span>${label}</span><span><b>${f(p50)}</b> ${unit}・P25 ${f(p25)}／P75 ${f(p75)}</span></div><div class="band-track" aria-hidden="true"><span class="band-iqr" style="left:${pos(p25)}%;width:${pos(p75)-pos(p25)}%"></span><span class="band-mid" style="left:${pos(p50)}%"></span></div></div>`;
}
function bandsPanel(snapshot) {
  const t = snapshot['trailing_' + state.range];
  const cityT = getSnapshot().city['trailing_' + state.range];
  if (!t || !isNum(t.p50_unit_price)) return `<div class="data-panel mix-panel"><h3>價位帶分布</h3><div class="empty-state">近 ${state.range} 個月樣本不足</div></div>`;
  const sc = (a, b) => Math.max(a || 0, b || 0) * 1.15;
  return `<div class="data-panel mix-panel"><h3>價位帶分布</h3><p>近 ${state.range} 個月・粗線為中間一半成交（P25–P75），刻線為中位數；下列為全市同期對照。</p>
    ${rangeBand('單價・本區', t.p25_unit_price, t.p50_unit_price, t.p75_unit_price, sc(t.p75_unit_price, cityT && cityT.p75_unit_price), one, '萬／坪')}
    ${cityT ? rangeBand('單價・全市', cityT.p25_unit_price, cityT.p50_unit_price, cityT.p75_unit_price, sc(t.p75_unit_price, cityT.p75_unit_price), one, '萬／坪') : ''}
    ${rangeBand('總價・本區', t.p25_total_price, t.p50_total_price, t.p75_total_price, sc(t.p75_total_price, cityT && cityT.p75_total_price), n, '萬')}
    ${cityT ? rangeBand('總價・全市', cityT.p25_total_price, cityT.p50_total_price, cityT.p75_total_price, sc(t.p75_total_price, cityT.p75_total_price), n, '萬') : ''}
    ${rangeBand('坪數・本區', t.p25_ping, t.p50_ping, t.p75_ping, sc(t.p75_ping, cityT && cityT.p75_ping), one, '坪')}
    ${cityT ? rangeBand('坪數・全市', cityT.p25_ping, cityT.p50_ping, cityT.p75_ping, sc(t.p75_ping, cityT.p75_ping), one, '坪') : ''}</div>`;
}

function populationKpis(district) {
  const p = POPULATION && POPULATION.districts && POPULATION.districts[district];
  if (!p) return preparing('人口資料', '本區尚無戶籍人口資料。');
  const period = (POPULATION.meta && POPULATION.meta.period) || '';
  return `<div class="kpi-grid">
    ${kpi('現住人口', n(p.pop), '人', `截至 ${period}`)}
    ${kpi('戶數', n(p.households), '戶', '設籍戶數')}
    ${kpi('戶量', Number(p.ppl_per_hh).toFixed(2), '人／戶', '每戶平均人口')}
    ${kpi('里數', n(p.villages), '里', '行政里別')}
  </div>`;
}

function transactionsPanel(snapshot, district) {
  const rows = snapshot.recent_transactions || [];
  const body = rows.map(row => `<tr><td data-l="日期">${esc(row.date)}</td><td data-l="社區" class="tx-main"><span class="project-name">${esc(row.project)}</span><span class="address">${esc(row.address)}</span></td><td data-l="格局">${row.rooms==null?'—':row.rooms>8?'<span class="muted">格局待校正</span>':`${row.rooms} 房`}<span class="address">${esc(row.type)}</span></td><td data-l="樓層">${esc(row.floor||'—')}</td><td data-l="萬／坪" class="numeric">${one(row.unit_price)}</td><td data-l="總價萬" class="numeric">${n(row.total_price)}</td><td data-l="坪數" class="numeric">${one(row.ping)}</td></tr>`).join('');
  return `<section class="section tight"><div class="section-heading-row"><div><p class="section-kicker">Transactions</p><h2>${monthLabel(state.month)}逐筆成交</h2></div><p class="section-deck">${district}${marketLabel()}本月最新登錄（最多 8 筆），用來對照上方統計。單價已扣除車位。</p></div><div class="data-panel">${body?`<div class="transaction-wrap"><table class="transactions tx-cards"><thead><tr><th>日期</th><th>社區／門牌</th><th>格局</th><th>樓層</th><th style="text-align:right">萬／坪</th><th style="text-align:right">總價萬</th><th style="text-align:right">坪數</th></tr></thead><tbody>${body}</tbody></table></div>`:`<div class="empty-state"><strong>本月沒有可顯示的成交</strong>可切換其他月份查看。</div>`}</div></section>`;
}

function projectsPanel(district) {
  if (!PROJECTS) return `<section class="section" id="projectIndex" data-lazy="projects"><div class="section-heading-row"><div><p class="section-kicker">Project Index</p><h2>本區建案索引</h2></div><p class="section-deck">捲動到此處時載入本區建案清單。</p></div><div class="data-panel"><div class="empty-state">載入建案索引中…</div></div></section>`;
  if (!PROJECTS.districts || !PROJECTS.districts[district]) return '';
  const list = PROJECTS.districts[district];
  const rows = list.slice(0, 80).map(p => `<button class="linked-project project-row" type="button" data-pid="${p.pid}"><span class="no">◦</span><span><b>${p.name.includes('?')?PENDING_NAME(p.name):esc(p.name)}</b><small>${p.ps?`預售 ${p.ps}`:''}${p.ps&&p.rs?'・':''}${p.rs?`成屋 ${p.rs}`:''}　最近 ${p.last||'—'}</small></span><span class="value">${one(p.med)} 萬／坪</span></button>`).join('');
  return `<section class="section"><div class="section-heading-row"><div><p class="section-kicker">Project Index</p><h2>本區建案索引（${list.length}）</h2></div><p class="section-deck">點任一建案，看它從預售、交屋到中古轉售的完整實價登錄歷史。列表依登錄量排序，最多顯示 80 案。</p></div><div class="data-panel project-list scrolly">${rows}</div></section>`;
}

// ---------- 預售建案實價登錄清單（WP7） ----------
function presaleProjectsPanel(district) {
  const file = PRESALE[district];
  const pm = marketMonth('presale');
  if (!file) return `<div class="data-panel"><div class="empty-state"><strong>載入建案資料中…</strong></div></div>`;
  const list = BeidoSummary.aggregateProjects(file, pm, state.range);
  const t = (getSnapshot('presale', pm).districts[district] || {})['trailing_' + state.range];
  const listSum = list.reduce((a, p) => a + p.count, 0);
  if (!list.length) return `<div class="data-panel"><div class="empty-state"><strong>近 ${state.range} 個月沒有預售簽約登錄</strong>${district}在這段期間沒有可列出的預售建案。</div></div>`;
  const sorted = [...list].sort(state.projSort === 'latest' ? (a, b) => b.latest.localeCompare(a.latest) || b.count - a.count
    : state.projSort === 'price' ? (a, b) => (b.median ?? -1) - (a.median ?? -1) : (a, b) => b.count - a.count || b.latest.localeCompare(a.latest));
  const max = Math.max(...list.map(p => p.count), 1);
  const shown = sorted.slice(0, state.presaleRows || PRESALE_PAGE);
  const body = shown.map((p, i) => {
    const nm = p.pending ? `${PENDING_NAME(p.name)} <span class="name-tag" title="實登原始名稱含無法辨識字元，正規化校正中">名稱校正中</span>` : esc(p.name);
    const merged = p.names && p.names.length > 1 ? `<small class="merged" title="${esc(p.names.join('、'))}">已合併 ${p.names.length} 個實登登錄名稱</small>` : '';
    return `<tr><td class="num rank">${i + 1}</td><td><button type="button" class="proj-link linked-project" data-pid="${p.pid}">${nm}</button>${merged}</td><td class="num"><span class="cnt-bar" aria-hidden="true"><span style="width:${p.count/max*100}%"></span></span>${n(p.count)}</td><td class="num">${p.latest}</td><td class="num">${one(p.median)}</td></tr>`;
  }).join('');
  const diff = t && t.sample_count !== listSum
    ? `<p class="tx-note">清單合計 ${n(listSum)} 筆／期間預售成交 ${n(t.sample_count)} 筆：差額為官方動態查詢回補、尚未歸戶到建案的簽約，待季度封存後補齊。</p>` : `<p class="tx-note">清單合計 ${n(listSum)} 筆，與上方近 ${state.range} 個月預售成交數一致（已排除解約）。</p>`;
  const sortBtn = (k, label) => `<button type="button" data-psort="${k}" class="${state.projSort===k?'is-active':''}">${label}</button>`;
  return `<div class="data-panel"><div class="panel-head"><div><h3>預售建案實價登錄</h3><p>${district}・近 ${state.range} 個月（截至 ${monthLabel(pm)}）・${list.length} 個建案</p></div><div class="rank-switch">${sortBtn('count','成交量')}${sortBtn('latest','最新成交')}${sortBtn('price','中位單價')}</div></div>
    <div class="tx-scroll"><table class="tx-table presale-table"><caption class="sr-only">${district}近 ${state.range} 個月預售建案實價登錄清單</caption><thead><tr><th class="num">#</th><th>建案名稱</th><th class="num">成交量</th><th class="num">最新成交日</th><th class="num">中位單價（萬／坪）</th></tr></thead><tbody>${body}</tbody></table></div>${sorted.length > shown.length ? `<div class="more-wrap"><button type="button" class="load-more" id="morePresale">顯示更多（${shown.length}／${sorted.length}）</button></div>` : ''}${diff}
    <p class="tx-note">預售屋為簽約當下的實價登錄，屋況尚未完工；與中古屋（成屋）成交分開統計。建案名已依建商正式字形校正並合併同案異名。</p></div>`;
}

// ---------- 全區磁磚牆 + 地圖彈窗 ----------
function tileWall(current) {
  const snap = getSnapshot();
  const total = state.metric === 'total';
  const tiles = DATA.meta.districts.filter(d => d).map(d => {
    const z = snap.districts[d] || {};
    const v = total ? z.median_total_price : z.median_unit_price;
    const tags = [];
    if (isIncomplete()) tags.push(['登錄中', 'warn']);
    if (!z.sample_count) tags.push(['本月無成交', 'mute']);
    else if (z.sample_count < SAMPLE_MIN) tags.push(['樣本不足', 'mute']);
    else if (isNum(z.versus_city) && !total) tags.push([`${z.versus_city >= 0 ? '高於' : '低於'}全市 ${Math.abs(z.versus_city).toFixed(1)}%`, z.versus_city >= 0 ? 'up' : 'down']);
    if (d === current) tags.unshift(['本區', 'cur']);
    return `<button type="button" class="tile linked-district${d===current?' is-current':''}" data-district="${d}"${d===current?' aria-current="page"':''} aria-label="${esc(`${d}，${total?'總價':'單價'}中位 ${total ? n(v) : one(v)} ${total?'萬':'萬／坪'}，${n(z.sample_count||0)} 件，${tags.map(x=>x[0]).join('、')}`)}"><b>${d}</b><span class="tile-v">${total ? n(v) : one(v)}<small>${total ? '萬' : '萬／坪'}</small></span><small class="tile-n">${n(z.sample_count || 0)} 件</small><span class="tile-tags">${tags.map(([t, c]) => `<i class="tag ${c}">${t}</i>`).join('')}</span></button>`;
  }).join('');
  return `<section class="section"><div class="section-heading-row"><div><p class="section-kicker">All Districts</p><h2>桃園 13 區一覽</h2></div><div class="wall-actions"><p class="section-deck">${marketLabel()}・${monthLabel(state.month)}單月中位${total?'總價':'單價'}與樣本數。點任一區切換。</p><button type="button" class="ghost-button" id="openMap">地圖檢視</button></div></div><div class="tile-wall">${tiles}</div></section>
  <dialog class="map-dialog" id="mapDialog" aria-label="桃園行政區地圖"><div class="map-dialog-head"><b>地圖看數據・${marketLabel()} ${monthLabel(state.month)}</b><button type="button" class="map-close" id="closeMap" aria-label="關閉地圖">×</button></div><div class="district-layout single">${districtMap(snap.city)}</div></dialog>`;
}

// ---------- 建案專頁（沿用） ----------
function projBadge(kind) {
  const c = {'預售簽約':'#3f6bb0','預售解約':'#a95536','首次移轉·疑似交屋':'#6a5a8c','中古轉售':'#39766f','換約':'#a6771a','成屋登錄':'#8a836f'}[kind] || '#8a836f';
  return `<span class="kind-badge" style="background:${c}1a;color:${c}">${kind}</span>`;
}
function shortAddr(a) { return String(a||'').replace(/^桃園市[^區]*區/, ''); }

function projRow(x) {
  let extra = '';
  if (x.ev === 'resale_transfer' && x.punit) {
    const cu = (x.unit - x.punit) / x.punit * 100, ct = x.ptotal ? (x.total - x.ptotal) / x.ptotal * 100 : null;
    extra = `<span class="change ${cu>0?'up':'down'}">單價${cu>0?'+':''}${cu.toFixed(1)}%</span>${ct!=null?` <span class="change ${ct>0?'up':'down'}">總價${ct>0?'+':''}${ct.toFixed(1)}%</span>`:''} <small class="muted">前手${x.pdate||''}</small>`;
  }
  const rt = x.src ? ' <span class="rt-badge">即時</span>' : '';
  const rm = parseInt(x.layout||'', 10); const layout = (rm > 8) ? '<span class="muted">格局待校正</span>' : esc(x.layout||'');
  return `<tr><td>${projBadge(x.kindLabel)}${rt}</td><td>${x.date||''}</td><td>${esc(shortAddr(x.addr))}</td><td>${layout}</td><td>${esc(x.floor||'')}</td><td class="numeric">${one(x.deed)}</td><td class="numeric">${x.park?n(x.park):'—'}</td><td class="numeric">${one(x.unit)}</td><td class="numeric">${n(x.total)}</td><td>${extra}</td></tr>`;
}

async function renderProject() {
  const pid = state.project;
  if (!PROJECT_CACHE[pid]) $('#projectView').innerHTML = `<button class="district-back" type="button" id="backToDistrict">返回${state.district||'全市'}</button><div class="district-title-row"><div><p class="section-kicker">Project Dossier</p><h2 class="page-h">載入建案資料…</h2></div></div>`;
  $('#backToDistrict')?.addEventListener('click', () => navigate({project:null}));
  let det = PROJECT_CACHE[pid];
  if (!det) { try { det = await (await fetch(asset(`data/projects/${pid}.json`), {cache:'no-store'})).json(); PROJECT_CACHE[pid] = det; } catch (_) { $('#projectView').innerHTML = '<div class="empty-state">建案資料載入失敗。</div>'; return; } }
  if (state.project !== pid) return;
  const s = det.summary;
  const presaleEv = det.presale.map(r => ({...r, ev: r.term ? 'presale_termination' : 'presale_contract', kindLabel: r.term ? '預售解約' : '預售簽約'}));
  const completedEv = det.resale.map(r => ({...r, ev: r.flag==='交屋'?'first_registration':r.flag==='轉售'?'resale_transfer':r.flag==='換約'?'contract_assignment':'unknown_completed', kindLabel: r.flag==='交屋'?'首次移轉·疑似交屋':r.flag==='轉售'?'中古轉售':r.flag==='換約'?'換約':'成屋登錄'}));
  const nSign = presaleEv.filter(x=>x.ev==='presale_contract').length, nTerm = presaleEv.filter(x=>x.ev==='presale_termination').length;
  const nFirst = completedEv.filter(x=>x.ev==='first_registration').length, nResale = completedEv.filter(x=>x.ev==='resale_transfer').length;
  const hasPre = det.presale.length > 0, hasCom = det.resale.length > 0;
  let view = state.projectView || (hasPre ? 'presale' : 'completed');
  if (view==='presale' && !hasPre) view='completed';
  if (view==='completed' && !hasCom) view='presale';
  const rows = view==='presale' ? presaleEv : completedEv;
  const chipDefs = view==='presale'
    ? [['all','全部'],['presale_contract','有效簽約'],['presale_termination','解約']]
    : [['all','全部'],['first_registration','首次移轉·疑似交屋'],['resale_transfer','中古轉售'],['contract_assignment','換約'],['unknown_completed','未分類']];
  const chip = chipDefs.some(c=>c[0]===state.projectChip) ? state.projectChip : 'all';
  const filtered = (chip==='all' ? rows : rows.filter(x=>x.ev===chip)).slice().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
  const total = filtered.length, limit = state.projectRows || 50, shown = filtered.slice(0, limit);
  const body = shown.map(projRow).join('');
  const growth = s.growth!=null ? `<span class="change ${s.growth>0?'up':'down'}">${s.growth>0?'+':''}${s.growth}%</span>` : '—';
  const tabs = `<div class="proj-tabs" role="tablist">
    <button class="proj-tab ${view==='presale'?'is-active':''}" role="tab" aria-selected="${view==='presale'}" data-pv="presale" ${!hasPre?'disabled':''}>預售簽約（${det.presale.length}）</button>
    <button class="proj-tab ${view==='completed'?'is-active':''}" role="tab" aria-selected="${view==='completed'}" data-pv="completed" ${!hasCom?'disabled':''}>交屋後實登（${det.resale.length}）</button></div>`;
  const chips = `<div class="proj-chips">${chipDefs.map(c=>{const cn=c[0]==='all'?rows.length:rows.filter(x=>x.ev===c[0]).length;return `<button class="proj-chip ${chip===c[0]?'is-active':''}" data-pc="${c[0]}">${c[1]}（${cn}）</button>`;}).join('')}</div>`;
  const more = total>limit ? `<div class="load-more-wrap"><button class="load-more" id="loadMore">載入更多（已顯示 ${shown.length}／${total}）</button></div>` : `<p class="tx-note">共 ${total} 筆</p>`;
  const title = det.name.includes('?') ? PENDING_NAME(det.name) : esc(det.name);
  $('#projectView').innerHTML = `<button class="district-back" type="button" id="backToDistrict">返回${state.district||'全市'}</button>
    <div class="district-title-row"><div><p class="section-kicker">Project Dossier / ${det.district}</p><h2 class="page-h">${title}</h2>${(det.source_names&&det.source_names.length)?`<p class="source-names">實登原始登錄名：${det.source_names.map(esc).join('、')}（已依建商正式字形校正）</p>`:''}</div><p>${det.district}・分開呈現「預售簽約」與「交屋後實登」——同一戶的預售與日後首次移轉是不同官方事件，不相加成「成交總數」。</p></div>
    <section class="section tight"><div class="kpi-grid">
      ${kpi('有效預售簽約', n(nSign), '筆', s.presale_med?`均 ${one(s.presale_med)} 萬／坪`:'')}
      ${kpi('預售解約', n(nTerm), '筆', '撤銷／解約')}
      ${kpi('首次移轉·疑似交屋', n(nFirst), '筆', '非等於建商正式交屋')}
      ${kpi('中古轉售', n(nResale), '筆', s.resale_med?`均 ${one(s.resale_med)} 萬／坪・對前手 ${growth}`:'')}
    </div></section>
    <section class="section"><div class="section-heading-row"><div><p class="section-kicker">Lifecycle</p><h2>逐筆登錄</h2></div><p class="section-deck">兩大頁籤互斥：預售簽約看新約；交屋後實登看首次移轉與真中古轉售（附前手漲跌）。「首次移轉／疑似交屋」不等於建商正式交屋。</p></div>
      ${tabs}${chips}
      <div class="data-panel"><div class="transaction-wrap"><table class="transactions"><thead><tr><th>記號</th><th>成交日</th><th>門牌</th><th>格局</th><th>樓層</th><th style="text-align:right">權狀坪</th><th style="text-align:right">車位萬</th><th style="text-align:right">萬／坪</th><th style="text-align:right">總價萬</th><th>轉售對前手</th></tr></thead><tbody>${body}</tbody></table></div>${more}</div></section>`;
  $('#backToDistrict')?.addEventListener('click', () => navigate({project:null}));
  $$('[data-pv]').forEach(b => b.addEventListener('click', () => { if (!b.disabled) navigate({projectView:b.dataset.pv, projectChip:'all', projectRows:50}); }));
  $$('[data-pc]').forEach(b => b.addEventListener('click', () => { state.projectChip = b.dataset.pc; state.projectRows = 50; renderProject(); }));
  $('#loadMore')?.addEventListener('click', () => { state.projectRows = (state.projectRows||50) + 100; renderProject(); });
}

// ---------- 行政區頁 ----------
function marketCard(market, district) {
  const month = marketMonth(market);
  const z = getSnapshot(market, month).districts[district] || {};
  const active = market === state.market;
  const mom = isIncomplete(month, market) ? '<span class="change flat">登錄中，暫不比較</span>' : changeMarkup(z.month_over_month, '較上月');
  return `<button type="button" class="m-card${active?' is-active':''}" data-market-card="${market}" aria-pressed="${active}"><span class="m-card-label">${marketLabel(market)}均價</span><span class="m-card-v">${one(z.median_unit_price)}<small>萬／坪</small></span><span class="m-card-meta">${mom}</span><span class="m-card-meta muted">${monthLabel(month)}・${n(z.sample_count || 0)} 件</span></button>`;
}

function districtTabContent(snapshot, district, s) {
  const note = text => `<p class="tab-note">${esc(text || '')}</p>`;
  const t = snapshot['trailing_' + state.range] || {};
  if (state.dtab === 'trend')
    return note(s.notes.trend) + chartPanel(`${district}月度走勢`, `${marketLabel()}・近 ${state.range} 個月・截至 ${monthLabel(state.month)}`, district);
  if (state.dtab === 'structure')
    return note(s.notes.structure) + `<div class="detail-grid">${bandsPanel(snapshot)}${mixPanel(snapshot, 'type')}${mixPanel(snapshot, 'floor')}<div class="data-panel mix-panel"><h3>更細的產品切面</h3><p>以下切面需要逐筆資料的級距彙整，本站將在資料管線補上後開放。</p>${preparing('單價／總價／坪數級距分布', '各級距的筆數、占比與該級距中位數。')}${preparing(state.market === 'resale' ? '屋齡與格局分布' : '屋齡分布（預售不適用）', state.market === 'resale' ? '中古屋屋齡級距與房數格局。' : '預售屋尚未完工，不計屋齡；格局分布見左側。')}</div></div>`;
  if (state.dtab === 'projects')
    return note(s.notes.projects) + presaleProjectsPanel(district);
  if (state.dtab === 'people') {
    const period = (POPULATION && POPULATION.meta && POPULATION.meta.period) || '';
    return note(s.notes.population) + populationKpis(district)
      + `<div class="prep-grid">${preparing('戶籍人口趨勢（近 N 月）', `目前站內為單期戶籍統計（${period}），逐月序列補齊後顯示折線。`)}${preparing('高齡人口比率', '65 歲以上人口占比，需年齡別人口統計。')}${preparing('人口年增', '需前一年同月戶籍人口。')}${preparing('所得（中位數／平均）', '綜稅所得資料準備中，補齊後顯示中位與平均所得。')}</div>`
      + `<div class="spacer"></div>${crossPanel(district)}`;
  }
  // overview
  return note(s.notes.overview) + `<div class="period-kpis">
      ${kpi(`近 ${state.range} 月中位單價`, one(t.p50_unit_price), '萬／坪', `P25 ${one(t.p25_unit_price)}・P75 ${one(t.p75_unit_price)}`)}
      ${kpi(`近 ${state.range} 月中位總價`, n(t.p50_total_price), '萬元', `P25 ${n(t.p25_total_price)}・P75 ${n(t.p75_total_price)}`)}
      ${kpi('中位建物坪數', one(t.p50_ping), '坪', `P25 ${one(t.p25_ping)}・P75 ${one(t.p75_ping)}`)}
    </div><div class="detail-grid">${percentilePanel(snapshot)}${comparisonPanel(snapshot, district)}</div>`;
}

function renderDistrict() {
  const district = state.district;
  const snapshot = getSnapshot().districts[district];
  if (!snapshot) { state.district=''; render(); return; }
  const s = summaryFor(district);
  const t = snapshot['trailing_' + state.range] || {};
  const nWin = t.sample_count || 0;
  const pop = POPULATION && POPULATION.districts && POPULATION.districts[district];
  const seg = (attr, items, cur) => `<div class="seg">${items.map(([v, l]) => `<button type="button" ${attr}="${v}" class="${cur===v?'is-active':''}" aria-pressed="${cur===v}">${l}</button>`).join('')}</div>`;
  $('#districtView').innerHTML = `
    <nav class="crumbs" aria-label="麵包屑"><a href="${asset('')}" id="crumbCity">桃園市</a><span>／</span><span aria-current="page">${district}</span></nav>
    <div class="m-cards">${marketCard('resale', district)}${marketCard('presale', district)}
      <div class="m-card static"><span class="m-card-label">現住人口</span><span class="m-card-v">${pop ? n(pop.pop) : '—'}<small>人</small></span><span class="m-card-meta">${pop ? `${n(pop.households)} 戶・戶量 ${Number(pop.ppl_per_hh).toFixed(2)}` : '資料準備中'}</span><span class="m-card-meta muted">${pop ? `截至 ${POPULATION.meta.period}` : ''}</span></div></div>
    <div class="district-controls" role="group" aria-label="行政區篩選">
      <div class="dc-group"><span class="dc-label">行政區</span>
        <select id="districtSelect" class="dc-select">${DATA.meta.districts.filter(d=>d).map(d=>`<option value="${d}" ${d===district?'selected':''}>${d}</option>`).join('')}</select></div>
      <div class="dc-group"><span class="dc-label">市場</span>${seg('data-dmarket', [['resale','中古屋'],['presale','預售屋']], state.market)}</div>
      <div class="dc-group"><span class="dc-label">期間</span>${seg('data-range', [[12,'近 12 月'],[24,'近 24 月'],[36,'近 36 月']].map(([v,l])=>[v,l]), state.range)}</div>
      <div class="dc-group"><span class="dc-label">指標</span>${seg('data-metric', [['unit','單價'],['total','總價']], state.metric)}</div>
      <button type="button" class="dc-share" id="shareDistrict">分享本區</button>
    </div>
    <p class="status-line">${marketLabel()}・${monthLabel(state.month)}・${statusLabel()}。本頁所有比較沿用相同市場、月份與期間，不會在切換時偷換資料口徑。</p>
    ${summaryBlock(s, `Auto Summary / ${district}`)}
    <div class="stat4" aria-label="期間四格統計">
      ${kpi('有效成交數', n(nWin), '筆', `近 ${state.range} 個月`)}
      ${kpi('月均件數', nWin ? one(nWin / state.range) : '0', '筆／月', nWin ? `占全市 ${one(t.share_of_city)}%` : `近 ${state.range} 個月無成交`)}
      ${kpi('單價中位', one(t.p50_unit_price), '萬／坪', nWin ? `全市 ${one(t.city_median_unit_price)}` : '樣本不足')}
      ${kpi('總價中位', n(t.p50_total_price), '萬元', nWin ? `坪數中位 ${one(t.p50_ping)} 坪` : '樣本不足')}
    </div>
    <details class="month-kpis"><summary>${monthLabel(state.month)}單月數據</summary><div class="kpi-grid">
      ${kpi('本月單價中位數', one(snapshot.median_unit_price), '萬／坪', changeOrHold(snapshot.year_over_year,'較去年同期'))}
      ${kpi(isIncomplete()?'目前資料筆數':'本月成交件數', sampleDisplay(snapshot.sample_count), isUnavailable()?'':'件', isUnavailable()?'不可解讀為零成交':changeOrHold(snapshot.month_over_month,'單價較上月'))}
      ${kpi('本月總價中位數', n(snapshot.median_total_price), '萬元', `樣本 ${n(snapshot.sample_count)} 件`)}
      ${kpi('與全市單月比較', snapshot.versus_city == null ? '—' : `${snapshot.versus_city > 0 ? '+' : ''}${one(snapshot.versus_city)}`, snapshot.versus_city == null ? '' : '%', `全市 ${one(snapshot.city_median_unit_price)} 萬／坪`)}
    </div></details>
    ${transactionsPanel(snapshot, district)}
    <section class="section tight d-tabs-section" id="dtabs">
      <div class="d-tabs" role="tablist" aria-label="區域分析分頁">${DTABS.map(x => `<button type="button" role="tab" id="tab-${x.k}" aria-controls="dtab-panel" aria-selected="${state.dtab===x.k}" tabindex="${state.dtab===x.k?0:-1}" class="d-tab${state.dtab===x.k?' is-active':''}" data-dtab="${x.k}">${x.t}</button>`).join('')}</div>
      <div class="d-tab-panel" id="dtab-panel" role="tabpanel" tabindex="0" aria-labelledby="tab-${state.dtab}">${districtTabContent(snapshot, district, s)}</div>
    </section>
    ${projectsPanel(district)}
    ${tileWall(district)}`;
}

// ---------- 事件 ----------
function bindRenderedEvents() {
  $$('[data-range]').forEach(button => button.addEventListener('click', () => navigate({range: Number(button.dataset.range)}, true)));
  $$('[data-rank]').forEach(button => button.addEventListener('click', () => { state.rankBy = button.dataset.rank; render(); }));
  $$('[data-metric]').forEach(button => button.addEventListener('click', () => navigate({metric: button.dataset.metric}, true)));
  $$('[data-dmarket]').forEach(button => button.addEventListener('click', () => { if (button.dataset.dmarket !== state.market) navigate({market: button.dataset.dmarket}, true); }));
  $$('[data-market-card]').forEach(button => button.addEventListener('click', () => { if (button.dataset.marketCard !== state.market) navigate({market: button.dataset.marketCard}, true); }));
  $$('[data-psort]').forEach(button => button.addEventListener('click', () => { state.projSort = button.dataset.psort; state.presaleRows = PRESALE_PAGE; render(); $(`[data-psort="${button.dataset.psort}"]`)?.focus(); }));
  $$('[data-dtab]').forEach(button => button.addEventListener('click', () => navigate({dtab: button.dataset.dtab}, true)));
  const tabs = $$('[data-dtab]');
  tabs.forEach((button, i) => button.addEventListener('keydown', e => {
    const k = e.key, idx = k === 'ArrowRight' ? (i + 1) % tabs.length : k === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : k === 'Home' ? 0 : k === 'End' ? tabs.length - 1 : -1;
    if (idx < 0) return;
    e.preventDefault();
    const next = tabs[idx].dataset.dtab;
    navigate({dtab: next}, true).then(() => $(`[data-dtab="${next}"]`)?.focus());
  }));
  $('#morePresale')?.addEventListener('click', () => { state.presaleRows = (state.presaleRows || PRESALE_PAGE) + 50; render(); $('.presale-table tbody tr:nth-child(' + (state.presaleRows - 49) + ') .proj-link')?.focus(); });
  // 建案索引：進入視窗才載入
  const lazy = $('[data-lazy="projects"]');
  if (lazy) {
    const go = () => ensureProjectsIndex().then(() => { if (state.district && !state.project) { const y = scrollY; render(); scrollTo(0, y); } });
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { io.disconnect(); go(); } }, {rootMargin: '400px'}); io.observe(lazy); }
    else go();
  }
  $$('.linked-district').forEach(element => {
    element.addEventListener('click', () => { $('#mapDialog')?.open && $('#mapDialog').close(); navigate({district: element.dataset.district}); });
    element.addEventListener('mouseenter', () => syncDistrictHover(element.dataset.district, true));
    element.addEventListener('mouseleave', () => syncDistrictHover(element.dataset.district, false));
    element.addEventListener('focus', () => syncDistrictHover(element.dataset.district, true));
    element.addEventListener('blur', () => syncDistrictHover(element.dataset.district, false));
  });
  $('#backToCity')?.addEventListener('click', () => navigate({district:''}));
  $('#crumbCity')?.addEventListener('click', e => { e.preventDefault(); navigate({district:''}); });
  $$('.linked-project').forEach(el => el.addEventListener('click', () => { location.href = '/project/' + el.dataset.pid + '/'; }));
  $('#districtSelect')?.addEventListener('change', event => navigate({district: event.target.value}));
  $('#shareDistrict')?.addEventListener('click', sharePage);
  $('#openMap')?.addEventListener('click', () => { const d = $('#mapDialog'); if (d && d.showModal) { d.showModal(); $('#closeMap')?.focus(); } });
  $('#closeMap')?.addEventListener('click', () => $('#mapDialog')?.close());
  $('#mapDialog')?.addEventListener('close', () => { const b = $('#openMap'); if (b && document.contains(b)) b.focus(); });
  $('#mapDialog')?.addEventListener('click', e => { if (e.target.id === 'mapDialog') e.target.close(); });
  $$('[data-citytab]').forEach(button => button.addEventListener('click', () => { navigate({cityTab: button.dataset.citytab}, true); const nav = $('.city-nav-section'); if (nav) window.scrollTo({top: nav.offsetTop - 80, behavior:scrollMode()}); }));
}

function syncDistrictHover(district, active) {
  $$(`.linked-district[data-district="${CSS.escape(district)}"]`).forEach(element => element.classList.toggle('is-linked',active));
  $$(`.geo-glow-path[data-glow="${CSS.escape(district)}"]`).forEach(element => element.classList.toggle('on',active));
}

function updateHero() {
  const snapshot = state.district ? (getSnapshot().districts[state.district] || {}) : getSnapshot().city;
  $('#heroMonth').textContent = monthLabel(state.month);
  const status = monthStatus();
  $('#heroStatus').innerHTML = status === 'complete' ? '● 資料已覆蓋・可比較量能'
    : status === 'local_source_gap' ? '<span class="status-gap">● 本站來源缺口</span>・資料不完整'
    : status === 'mixed' ? '<span class="status-gap">● 部分缺口·部分待發布</span>・不完整'
    : status === 'backfilling' ? '<span class="status-live">● 動態回補</span>・待官方對帳'
    : '<span class="status-gap">● 官方陸續登錄中</span>・不可判讀為零成交';
  $('#heroMarket').textContent = marketLabel();
  $('#heroScope').textContent = state.district || '桃園市';
  $('#heroSamples').textContent = isUnavailable() ? '—' : `${n(snapshot.sample_count)} 件`;
  $('#heroUpdated').textContent = String(DATA.meta.updated_at).slice(0,10);
  $('#headerFreshness').textContent = `資料更新 ${String(DATA.meta.updated_at).slice(0,10)}`;
  const d = state.project ? '' : state.district;
  document.body.dataset.view = state.project ? 'project' : d ? 'district' : 'city';
  $('#heroTitle').innerHTML = d ? `${d}<em>房價行情</em>` : state.project ? `${state.district || '桃園市'}<em>建案實價登錄</em>` : '看懂一座城市，<br>從每一筆<em>成交</em>開始。';
  $('#heroEyebrow').textContent = d ? `Taoyuan · ${SLUGS[d].toUpperCase()} District` : 'Beedoo Market Desk · Taoyuan';
  $('#heroLede').textContent = d
    ? `${d}預售屋與中古屋的實價登錄行情：均價、成交量、主力價位、建案與人口，一頁看懂。`
    : '不替市場下結論，先把量、價、時間與區域差異整理清楚。從桃園全市一路深入行政區，讓判斷有跡可循。';
  document.title = d ? `${d}房價行情｜預售屋・中古屋實價登錄｜貝多不動產` : '桃園成交行情｜貝多不動產';
}

function updateControls() {
  $$('[data-market]', $('#marketSwitch')).forEach(button => {
    const active = button.dataset.market === state.market;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  });
  const avail = [...marketMeta().available_months];
  const years = [...new Set(avail.map(m => m.slice(0,4)))].sort().reverse();
  const curYear = state.month.slice(0,4);
  $('#yearSelect').innerHTML = years.map(y => `<option value="${y}">${y} 年</option>`).join('');
  $('#yearSelect').value = curYear;
  const ymonths = avail.filter(m => m.slice(0,4) === curYear).sort().reverse();
  $('#monthSelect').innerHTML = ymonths.map(value => {
    const suffix = ({local_source_gap:'（本站缺口）', official_pending:'（官方登錄中）', mixed:'（部分缺口）', backfilling:'（動態回補）', unpublished:'（未發布）'})[monthStatus(value)] || '';
    return `<option value="${value}">${Number(value.slice(5))} 月${suffix}</option>`;
  }).join('');
  $('#monthSelect').value = state.month;
}

// 行政區使用獨立網址 /district/<slug>/（利於 SEO），其餘狀態放 query
function updateUrl(replace = false) {
  const url = new URL(state.district ? `district/${SLUGS[state.district]}/` : './', ROOT_URL);
  url.searchParams.set('market', state.market);
  url.searchParams.set('month', state.month);
  if (state.project) url.searchParams.set('project', state.project);
  if (state.project && state.projectView) url.searchParams.set('pv', state.projectView);
  if (!state.district && state.cityTab && state.cityTab !== 'rank') url.searchParams.set('tab', state.cityTab);
  if (state.district && state.dtab && state.dtab !== 'overview') url.searchParams.set('dtab', state.dtab);
  if (state.range && state.range !== 24) url.searchParams.set('range', state.range);
  if (state.metric === 'total') url.searchParams.set('metric', 'total');
  (replace ? history.replaceState : history.pushState).call(history, {...state}, '', url);
}

async function navigate(patch, replace = false) {
  if ('project' in patch) { state.projectView = ''; state.projectChip = 'all'; state.projectRows = 50; }
  if ('district' in patch || 'range' in patch || 'month' in patch) state.presaleRows = PRESALE_PAGE;
  Object.assign(state, patch);
  if (!marketMeta().available_months.includes(state.month)) state.month = marketMeta().complete_month;
  updateUrl(replace);
  await ensureViewData();
  render();
  if (patch.district !== undefined) document.querySelector('#main').scrollIntoView({behavior:scrollMode(),block:'start'});
  if ('project' in patch && patch.project) window.scrollTo({top:0,behavior:scrollMode()});   // 點入建案從頂部開始
}

function render() {
  updateControls(); updateHero();
  const projectMode = Boolean(state.project);
  const districtMode = !projectMode && Boolean(state.district);
  $('#cityView').hidden = projectMode || Boolean(state.district);
  $('#districtView').hidden = projectMode || !state.district;
  $('#projectView').hidden = !projectMode;
  if (projectMode) renderProject();
  else if (districtMode) renderDistrict();
  else renderCity();
  const cityMode = !projectMode && !districtMode;
  const host = $('#mapHost');
  if (host) {
    host.hidden = !cityMode;
    if (cityMode) {
      ensureMapHost();
      if (MAP) requestAnimationFrame(() => MAP.resize());
      updateDistrictColors();
      const p = $('#mmPanel'); if (p) { p.innerHTML = mainPanel(); bindMmEnter(); }
    }
  }
  $$('th:not([scope])').forEach(th => th.setAttribute('scope', th.closest('thead') ? 'col' : 'row'));
  $$('.rank-switch button, .range-switch button').forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains('is-active'))));
  bindRenderedEvents();
  $('#liveRegion').textContent = `${state.district||'桃園市'}，${marketLabel()}，${monthLabel(state.month)}資料已更新`;
}

function setupControls() {
  $('#marketSwitch').addEventListener('click', event => {
    const button = event.target.closest('[data-market]');
    if (button && button.dataset.market !== state.market) navigate({market:button.dataset.market});
  });
  $('#monthSelect').addEventListener('change', event => navigate({month:event.target.value}));
  $('#yearSelect').addEventListener('change', event => {
    const ms = marketMeta().available_months.filter(m => m.slice(0,4) === event.target.value).sort();
    if (ms.length) navigate({month: ms[ms.length-1]});
  });
  $('#shareButton').addEventListener('click', sharePage);
  $('#brandHome').addEventListener('click', event => { event.preventDefault(); navigate({district:'', project:null}); window.scrollTo({top:0,behavior:scrollMode()}); });
  window.addEventListener('popstate', async () => { readUrlState(); await ensureViewData(); render(); });
}

async function sharePage(event) {
  const button = event && event.currentTarget || $('#shareButton');
  const original = button.textContent;
  try {
    await navigator.clipboard.writeText(location.href);
    button.textContent = '網址已複製';
  } catch (_) {
    window.prompt('複製這個網址', location.href);
  }
  setTimeout(() => button.textContent = original, 1800);
}

function readUrlState() {
  const params = new URLSearchParams(location.search);
  const market = params.get('market');
  const selectedMonth = params.get('month');
  const slug = (location.pathname.match(/\/district\/([a-z]+)\/?(?:index\.html)?$/) || [])[1];
  const district = SLUG_TO_DISTRICT[slug] || params.get('district');   // 舊式 ?district= 連結仍可用
  state.market = DATA.markets[market] ? market : (window.BEIDO_DEFAULT_MARKET || 'presale');
  state.month = marketMeta().available_months.includes(selectedMonth) ? selectedMonth : marketMeta().complete_month;
  state.district = DATA.meta.districts.includes(district) && district ? district : '';
  const project = params.get('project');
  state.project = project ? (REDIRECT[project] || project) : null;   // 舊流水PID → 新穩定ID 轉址
  const pv = params.get('pv'); state.projectView = ['presale','completed'].includes(pv) ? pv : '';
  const tab = params.get('tab');
  state.cityTab = ['rank','grid','map','shangquan','tx','people'].includes(tab) ? tab : 'rank';
  const dtab = params.get('dtab');
  state.dtab = DTABS.some(x => x.k === dtab) ? dtab : 'overview';
  const range = Number(params.get('range'));
  state.range = [12,24,36].includes(range) ? range : 24;
  state.metric = params.get('metric') === 'total' ? 'total' : 'unit';
}

async function loadData() {
  $('#loading').hidden = false; $('#error').hidden = true; $('#app').hidden = true;
  try {
    const response = await fetch(asset(DATA_URL), {cache:'no-store'});
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    DATA = await response.json();
    const side = async (rel, fallback) => { try { const r = await fetch(asset(rel), {cache:'no-store'}); return r.ok ? await r.json() : fallback; } catch (_) { return fallback; } };
    POPULATION = await side('data/population.json', DATA.population || null) || DATA.population || null;
    GEO = await side('data/geo/taoyuan_districts.json', null);
    GEO_PROJ = await side('data/geo/projects_geo.json', null);
    readUrlState();
    if (state.project) await ensureRedirect();
    setupControls(); updateUrl(true); await ensureViewData(); render();
    // 斷點切換時重繪圖表（手機版窄圖）
    const onBp = () => { if (!$('#app').hidden) render(); };
    COMPACT.addEventListener ? COMPACT.addEventListener('change', onBp) : COMPACT.addListener && COMPACT.addListener(onBp);
    $('#loading').hidden = true; $('#app').hidden = false;
    const ssr = $('#ssr'); if (ssr) ssr.hidden = true;
  } catch (error) {
    $('#loading').hidden = true; $('#error').hidden = false;
    $('#errorMessage').textContent = `無法讀取資料（${error.message}）。請稍後重新載入。`;
  }
}

try {
  if (REDUCED.matches || sessionStorage.getItem('beido-intro-played') || window.BEIDO_BASE) $('#brandIntro').classList.add('is-skipped');
  else sessionStorage.setItem('beido-intro-played','1');
} catch (_) { $('#brandIntro').classList.add('is-skipped'); }
$('#retryButton').addEventListener('click', loadData);
loadData();
