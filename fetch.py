"""Downloads prices and fund data and writes site/data/*.json.  Run by GitHub Actions."""
import json, math, os, datetime as dt
from zoneinfo import ZoneInfo
import yfinance as yf
import re, html, urllib.request, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime

cfg = json.load(open('site/config.json'))
symbols = sorted({i['s'] for tab in cfg.values() for g in tab for i in g['items']})
os.makedirs('site/data', exist_ok=True)

def num(x):
    try:
        x = float(x)
        return x if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None

def series(df, col, fmt):
    if df is None or df.empty or col not in df: return []
    s = df[col].dropna()
    return [[t.strftime(fmt), round(float(v), 4)] for t, v in s.items()]

def years_ago(d, n):
    try: return d.replace(year=d.year - n)
    except ValueError: return d.replace(year=d.year - n, day=28)

def total_return(daily, years):
    s = daily['Adj Close'].dropna()
    start = years_ago(s.index[-1], years)
    before = s[s.index <= start]
    return None if before.empty else s.iloc[-1] / before.iloc[-1] - 1

def fetch(sym):
    t = yf.Ticker(sym)
    daily = t.history(period='max', interval='1d', auto_adjust=False)
    daily = daily.dropna(subset=['Close'])
    if len(daily) < 2: raise ValueError('no price history')
    five = t.history(period='5d', interval='15m', auto_adjust=False)
    if not five.empty: five.index = five.index.tz_convert('America/New_York')
    last, prev = float(daily['Close'].iloc[-1]), float(daily['Close'].iloc[-2])
    try: info = t.info or {}
    except Exception: info = {}
    er = num(info.get('netExpenseRatio'))          # Yahoo gives percent, e.g. 0.03
    year_ago = years_ago(daily.index[-1], 1)
    d1 = daily[daily.index >= year_ago - dt.timedelta(days=7)]
    weekly = daily.resample('W-FRI').last().dropna(subset=['Adj Close'])
    monthly = daily.resample('ME').last().dropna(subset=['Adj Close'])
    w10 = weekly[weekly.index >= years_ago(weekly.index[-1], 10) - dt.timedelta(days=7)]
    today = five[five.index.date == five.index[-1].date()] if not five.empty else five
    hist = {'i1': series(today, 'Close', '%Y-%m-%d %H:%M'), 'prev': prev,
            'i5': series(five, 'Close', '%Y-%m-%d %H:%M'),
            'd': series(d1, 'Adj Close', '%Y-%m-%d'),
            'w': series(w10, 'Adj Close', '%Y-%m-%d'),
            'm': series(monthly, 'Adj Close', '%Y-%m-%d')}
    # label resampled points with a real trading date, never a future one
    lastday = daily.index[-1].strftime('%Y-%m-%d')
    for k in ('w', 'm'):
        if hist[k]: hist[k][-1][0] = lastday
    # keep an after-hours price only if it is newer than, and on the same day as, the last close
    post, pt, rt = num(info.get('postMarketPrice')), num(info.get('postMarketTime')), num(info.get('regularMarketTime'))
    if not (post and pt and rt and pt > rt and
            dt.datetime.fromtimestamp(pt, ZoneInfo('America/New_York')).strftime('%Y-%m-%d') == lastday):
        post = None
    q = {'price': last, 'chg': last / prev - 1, 'date': lastday,
         'post': post,
         'pe': num(info.get('trailingPE')), 'fpe': num(info.get('forwardPE')),
         'peg': num(info.get('trailingPegRatio')), 'er': er,
         'r5': total_return(daily, 5)}
    return q, hist

# ---------- News headlines (title, link, source and date only) ----------
FEEDS = [
    ('economy', 'Federal Reserve', 'https://www.federalreserve.gov/feeds/press_all.xml', 8),
    ('economy', 'BLS', 'https://www.bls.gov/feed/cpi.rss', 2),
    ('economy', 'BLS', 'https://www.bls.gov/feed/empsit.rss', 2),
    ('economy', 'BLS', 'https://www.bls.gov/feed/ppi.rss', 2),
    ('markets', 'CNBC', 'https://www.cnbc.com/id/10000664/device/rss/rss.html', 10),
    ('markets', 'MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_bulletins', 10),
    ('markets', 'MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories', 6),
]
SKIP = {'Enforcement Actions', 'Orders on Banking Applications'}   # routine Fed notices
ATOM = '{http://www.w3.org/2005/Atom}'

def headlines(src, url, limit):
    req = urllib.request.Request(url, headers={'User-Agent':
        'MarketTracker/1.0 (personal headline reader; https://verticepr.github.io/market-tracker/)'})
    root = ET.fromstring(urllib.request.urlopen(req, timeout=20).read())
    out = []
    for it in root.iter():
        if it.tag not in ('item', ATOM + 'entry'): continue
        atom = it.tag != 'item'
        ns = ATOM if atom else ''
        title = html.unescape(re.sub(r'\s+', ' ', it.findtext(ns + 'title') or '')).strip()
        if atom:
            link = it.find(ATOM + 'link'); link = '' if link is None else link.get('href', '')
        else:
            link = it.findtext('link') or ''
        link = link.strip()
        if not title or not link.startswith(('https://', 'http://')): continue
        if (it.findtext('category') or '').strip() in SKIP: continue
        try:
            when = (dt.datetime.fromisoformat(it.findtext(ATOM + 'published').strip()) if atom
                    else parsedate_to_datetime(it.findtext('pubDate').strip()))
            when = when.astimezone(dt.timezone.utc).isoformat()
        except Exception:
            when = ''
        out.append({'t': title, 'u': link, 's': src, 'd': when})
        if len(out) == limit: break
    if not out: raise ValueError('no headlines')
    return out

def fetch_news():
    news, failed, seen = {'economy': [], 'markets': []}, [], set()
    for group, src, url, limit in FEEDS:
        try:
            for h in headlines(src, url, limit):
                if h['t'].lower() not in seen:
                    seen.add(h['t'].lower()); news[group].append(h)
        except Exception as e:
            failed.append(src); print('NEWS FAILED', url, e)
    for v in news.values(): v.sort(key=lambda h: h['d'], reverse=True)
    json.dump({'updated': dt.datetime.now(dt.timezone.utc).isoformat(),
               'failed': sorted(set(failed)), **news}, open('site/data/news.json', 'w'))
    print('news', {k: len(v) for k, v in news.items()}, 'failed', failed)

fetch_news()

quotes, failed = {}, []
for s in symbols:
    try:
        quotes[s], hist = fetch(s)
        json.dump(hist, open(f'site/data/{s.replace("^", "_")}.json', 'w'))
    except Exception as e:
        failed.append(s); print('FAILED', s, e)

# fail the run (and keep the last good site) if most symbols are missing
if len(quotes) < len(symbols) * 0.8:
    raise SystemExit(f'only {len(quotes)} of {len(symbols)} symbols downloaded')
json.dump({'updated': dt.datetime.now(dt.timezone.utc).isoformat(), 'failed': failed, 'quotes': quotes},
          open('site/data/quotes.json', 'w'))
print('ok', len(quotes), 'failed', failed)
