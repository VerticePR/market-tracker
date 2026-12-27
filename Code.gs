const PASSCODE = '';  // <-- Type your passcode (10+ characters) between the two quotes. Change nothing else.
const ALERT_EMAILS = '';  // <-- Who gets alerts, separated by commas. Leave empty to email only yourself.
const SITE = 'https://verticepr.github.io/market-tracker/';

const INPUTS = {   // tab -> the columns a person types in, by column number
  Portfolio: { ticker: 1, date: 2, shares: 3, price: 4 },
  Sells:     { ticker: 1, date: 2, shares: 3, price: 4 },
  Watchlist: { ticker: 1, action: 3, buyAt: 4, sellAt: 5, ceo: 7, cro: 8, priority: 10, target: 11 }
};
const ACTIONS = ['', 'Buy at $', 'Buy', 'Hold', 'Sell', 'Sell at $'];
const RATINGS = ['', 'Buy-Full Position', 'Buy-Moderate', 'Buy-Starter', 'Hold-Watchlist', 'Sell-Starter', 'Sell-Moderate', 'Sell-Full Position', 'Pass'];

function doPost(e) {
  const reply = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
  const lock = LockService.getScriptLock();
  try {
    const q = JSON.parse(e.postData.contents);
    if (PASSCODE.length < 10) return reply({ error: 'Set a passcode of at least 10 characters in the script, then deploy a new version.' });
    if (q.key !== PASSCODE) { Utilities.sleep(1500); return reply({ error: 'Wrong passcode.' }); }
    lock.waitLock(20000);
    if (q.action === 'buy') add('Portfolio', trade(q));
    else if (q.action === 'sell') sell(trade(q));
    else if (q.action === 'watch') watch(q);
    SpreadsheetApp.flush();
    return reply(read());
  } catch (err) {
    return reply({ error: String(err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function ticker(v) {
  const t = String(v || '').trim().toUpperCase();
  if (!/^[A-Z0-9.:\-^]{1,15}$/.test(t)) throw new Error('Enter a valid ticker.');
  return t;
}
function positive(v, name) {
  const n = Number(v);
  if (!(n > 0) || !isFinite(n)) throw new Error(name + ' must be a number above zero.');
  return n;
}
function trade(q) {
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(q.date || '');
  if (!m) throw new Error('Enter the date.');
  return { ticker: ticker(q.ticker), date: q.date,   // typed as text so Sheets reads it in its own time zone
    shares: positive(q.shares, 'Shares'), price: positive(q.price, 'Price') };
}
const day = d => d instanceof Date ? Utilities.formatDate(d, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd') : String(d);
const tab = name => SpreadsheetApp.getActive().getSheetByName(name);
const rows = name => tab(name).getRange(2, 1, 500, 12).getValues();

function write(name, row, values) {
  Object.keys(values).forEach(k => tab(name).getRange(row, INPUTS[name][k]).setValue(values[k]));
}
function add(name, values) {
  const i = rows(name).findIndex(r => r[0] === '');
  if (i < 0) throw new Error('The ' + name + ' tab is full.');
  write(name, i + 2, values);
}
function sell(v) {
  const same = r => String(r[0]).toUpperCase() === v.ticker;
  const bought = rows('Portfolio').filter(r => same(r) && r[1] !== '' && day(r[1]) <= v.date).reduce((a, r) => a + Number(r[2]), 0);
  const sold = rows('Sells').filter(same).reduce((a, r) => a + Number(r[2]), 0);
  if (v.shares > bought - sold + 1e-6) throw new Error('You only have ' + Math.max(0, +(bought - sold).toFixed(4)) + ' shares of ' + v.ticker + ' bought on or before that date.');
  add('Sells', v);
}
function watch(q) {
  const t = ticker(q.ticker);
  if (ACTIONS.indexOf(q.act || '') < 0 || RATINGS.indexOf(q.ceo || '') < 0 || RATINGS.indexOf(q.cro || '') < 0) throw new Error('Unknown choice.');
  const price = v => v === '' || v == null ? '' : positive(v, 'Price');
  setupWatch();
  const list = rows('Watchlist');
  const i = list.findIndex(r => String(r[0]).toUpperCase() === t);
  if (q.remove) { if (i >= 0) write('Watchlist', i + 2, { ticker: '', action: '', buyAt: '', sellAt: '', ceo: '', cro: '', priority: '', target: '' }); return; }
  const priority = price(q.priority), target = q.target === '' || q.target == null ? '' : Number(q.target);
  if (priority !== '' && priority !== Math.floor(priority)) throw new Error('Priority must be a whole number.');
  if (target !== '' && !(target >= 0 && target <= 100)) throw new Error('Portfolio % must be between 0 and 100.');
  const clash = priority !== '' && list.filter(r => r[0] !== '' && String(r[0]).toUpperCase() !== t && Number(r[9]) === priority)[0];
  if (clash) throw new Error('Priority ' + priority + ' is already used by ' + clash[0] + '.');
  const values = { priority: priority, target: target, ticker: t, action: q.act || '', buyAt: price(q.buyAt), sellAt: price(q.sellAt), ceo: q.ceo || '', cro: q.cro || '' };
  if (i >= 0) write('Watchlist', i + 2, values); else add('Watchlist', values);
}
// adds the two new headings and lets the CEO and CRO lists accept "Pass"
function setupWatch() {
  const w = tab('Watchlist');
  w.getRange(1, 10).setValue('Priority');
  w.getRange(1, 11).setValue('Portfolio %');
  w.getRange('G2:H501').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(RATINGS.slice(1), true).setAllowInvalid(false).build());
}
function read() {
  const n = v => typeof v === 'number' ? v : null;
  const filled = name => rows(name).filter(r => r[0] !== '');
  return {
    buys: filled('Portfolio').map(r => ({ ticker: String(r[0]).toUpperCase(), date: day(r[1]), shares: n(r[2]), price: n(r[3]), now: n(r[5]), left: n(r[6]) })),
    sells: filled('Sells').map(r => ({ ticker: String(r[0]).toUpperCase(), date: day(r[1]), shares: n(r[2]), price: n(r[3]), cost: n(r[4]), pl: n(r[6]), plPct: n(r[7]), check: r[8] })),
    watch: filled('Watchlist').map(r => ({ ticker: String(r[0]).toUpperCase(), now: n(r[1]), act: r[2], buyAt: n(r[3]), sellAt: n(r[4]), alert: r[5], ceo: r[6], cro: r[7], priority: r[9] === '' ? null : Number(r[9]), target: r[10] === '' ? null : Number(r[10]) }))
  };
}

// ---------- Email alerts ----------
// Run setupAlerts once from this editor (pick it next to the Run button). It sends a test email.
function setupAlerts() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'checkAlerts').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkAlerts').timeBased().everyMinutes(15).create();
  mail('Market Tracker alerts are on', 'You will get an email when a watchlist stock reaches your Buy at or Sell at price.\n\n' + SITE);
}
function stopAlerts() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'checkAlerts').forEach(t => ScriptApp.deleteTrigger(t));
}
function mail(subject, body) {
  MailApp.sendEmail(ALERT_EMAILS.trim() || Session.getEffectiveUser().getEmail(), subject, body);
}
function checkAlerts() {
  const now = new Date(), ny = f => Utilities.formatDate(now, 'America/New_York', f);
  const time = ny('HH:mm');
  if (Number(ny('u')) > 5 || time < '09:30' || time > '16:15') return;   // market hours only
  const store = PropertiesService.getScriptProperties(), today = ny('yyyy-MM-dd');
  let sent = JSON.parse(store.getProperty('sent') || '{}');
  if (sent.date !== today) sent = { date: today, keys: [] };            // once a day per stock
  const hits = [];
  read().watch.forEach(w => {
    if (w.now === null) return;
    const side = w.buyAt && w.now <= w.buyAt ? 'BUY' : w.sellAt && w.now >= w.sellAt ? 'SELL' : '';
    if (side && sent.keys.indexOf(w.ticker + ' ' + side) < 0) hits.push({ side: side, w: w });
  });
  if (!hits.length) return;
  hits.sort((a, b) => (a.w.priority || 1e9) - (b.w.priority || 1e9));
  const usd = v => '$' + v.toFixed(2);
  const lines = hits.map(h => h.side + ' ' + h.w.ticker + ' at ' + usd(h.w.now) +
    ' (target ' + usd(h.side === 'BUY' ? h.w.buyAt : h.w.sellAt) + ')' +
    (h.w.priority ? ', priority ' + h.w.priority : '') +
    (h.w.target !== null ? ', portfolio ' + h.w.target + '%' : ''));
  mail('Price alert: ' + hits.map(h => h.side + ' ' + h.w.ticker).join(', '),
    lines.join('\n') + '\n\nPrices can be delayed up to 20 minutes. Check the live price before you trade.\n' + SITE);
  hits.forEach(h => sent.keys.push(h.w.ticker + ' ' + h.side));
  store.setProperty('sent', JSON.stringify(sent));
}
