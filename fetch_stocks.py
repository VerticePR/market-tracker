"""Nightly: S&P 1500, every US-listed company over MIN_CAP, extras and tracker ETFs -> site/stocks/.  Resumable."""
import io, json, math, os, re, time, datetime as dt
import numpy as np, pandas as pd, requests, yfinance as yf

OUT = 'site/stocks'
os.makedirs(OUT + '/h', exist_ok=True)
NY = 'America/New_York'
BUDGET = 100 * 60          # seconds allowed for fundamentals in one run
MIN_CAP = 2_000_000_000    # add every US-listed stock (ADRs too) worth at least this
SPEC_CAP, SPEC_VOL = 100_000_000, 1_000_000   # ...and smaller ones trading this many shares a day
EXCHANGES = {'NMS': 'Nasdaq', 'NGM': 'Nasdaq', 'NCM': 'Nasdaq', 'NYQ': 'NYSE', 'ASE': 'NYSE American'}

def load(p, default):
    try: return json.load(open(p))
    except Exception: return default

def num(x, k=4):
    try:
        x = float(x)
        return round(x, k) if math.isfinite(x) else None
    except (TypeError, ValueError):
        return None

def listed(min_cap, min_volume=0):
    """Common stocks and ADRs on Nasdaq and NYSE over these limits, from Yahoo's screener."""
    Q = yf.EquityQuery
    rules = [Q('eq', ['region', 'us']), Q('gte', ['intradaymarketcap', min_cap]), Q('is-in', ['exchange', *EXCHANGES])]
    if min_volume: rules.append(Q('gte', ['avgdailyvol3m', min_volume]))
    query = Q('and', rules)
    out, offset = {}, 0
    while offset < 10000:
        res = yf.screen(query, offset=offset, size=250, sortField='intradaymarketcap', sortAsc=False)
        quotes = res.get('quotes') or []
        for x in quotes:
            s, name = x.get('symbol'), x.get('longName') or x.get('shortName') or ''
            # leave out preferred shares and company bonds, which carry the parent's size
            if not s or x.get('quoteType') != 'EQUITY' or re.search(r'-P[A-Z]?$', s) \
                    or re.search(r'\b(Notes|Debentures?|Preferred)\b', name): continue
            out[s] = {'n': name or s, 'ex': EXCHANGES.get(x.get('exchange')), 'cap': num(x.get('marketCap'), 0)}
        offset += len(quotes)
        if not quotes or offset >= res.get('total', 0): break
    return out

def universe():
    old = load(OUT + '/universe.json', {})
    uni = {}
    for index, page in (('S&P 500', '500'), ('S&P 400', '400'), ('S&P 600', '600')):
        try:
            r = requests.get(f'https://en.wikipedia.org/wiki/List_of_S%26P_{page}_companies',
                             headers={'User-Agent': 'market-tracker (personal use)'}, timeout=60)
            r.raise_for_status()
            t = next(t for t in pd.read_html(io.StringIO(r.text)) if 'Symbol' in t.columns)
            for _, row in t.iterrows():
                uni[str(row['Symbol']).strip().replace('.', '-')] = {'n': str(row.get('Security', '')), 'idx': index}
        except Exception as e:
            print('list failed', index, e)
            uni.update({s: v for s, v in old.items() if v.get('idx') == index})
    if len(uni) < 100: raise SystemExit('could not read the S&P lists')
    try:
        big = listed(MIN_CAP)
        if len(big) < 500: raise ValueError(f'only {len(big)} results')
        busy = listed(SPEC_CAP, SPEC_VOL)
        print('US-listed over the size limit:', len(big), 'smaller but heavily traded:', len(set(busy) - set(big)))
        # keep smaller names added on earlier nights, so a quiet week does not drop them
        big = {**{s: v for s, v in old.items() if v.get('ex')}, **busy, **big}
    except Exception as e:
        print('market screen failed, keeping the last list', e)
        big = {s: v for s, v in old.items() if v.get('ex')}
    for s, v in big.items():
        e = uni.setdefault(s, {'n': v['n'], 'idx': 'US-listed'})
        e['ex'], e['cap'] = v.get('ex'), v.get('cap')
    for tab in load('site/config.json', {}).values():
        for g in tab:
            for i in g['items']:
                uni.setdefault(i['s'], {'n': i['n'], 'idx': 'ETF / index'})
    if os.path.exists('extra_tickers.txt'):
        for line in open('extra_tickers.txt'):
            s = line.split('#')[0].strip().upper()
            if s: uni.setdefault(s, {'n': s, 'idx': 'Added'})
    json.dump(uni, open(OUT + '/universe.json', 'w'))
    return uni

def early_close(d):
    """NYSE shuts at 1 pm: July 3, December 24 and the Friday after Thanksgiving."""
    return d.weekday() < 5 and ((d.month, d.day) in ((7, 3), (12, 24))
                               or (d.month == 11 and d.weekday() == 4 and 23 <= d.day <= 29))

def fname(s): return s.replace('^', '_')

def technicals(sym, df, intra):
    df = df.dropna(subset=['Close'])
    if len(df) < 2: return None
    c = df['Close']                                   # split-adjusted
    last = float(c.iloc[-1]); day = df.index[-1]
    sma = {n: c.rolling(n).mean() for n in (20, 50, 200)}
    wk = c.resample('W-FRI').last().dropna()
    w200 = wk.rolling(200).mean()
    w200d = w200.reindex(c.index, method='bfill')     # each day takes its own week's value
    full = pd.DataFrame({'c': c, 's20': sma[20], 's50': sma[50], 's200': sma[200], 'w200': w200d})
    def back(**kw):
        s = c[c.index <= day - pd.DateOffset(**kw)]
        return None if s.empty else last / s.iloc[-1] - 1
    prior_year = c[c.index.year < day.year]
    delta = c.diff()
    up = delta.clip(lower=0).ewm(alpha=1/14, min_periods=14).mean()
    dn = (-delta.clip(upper=0)).ewm(alpha=1/14, min_periods=14).mean()
    year = df[df.index > day - pd.DateOffset(years=1)]
    hi52, lo52 = year['High'].max(), year['Low'].min()
    ath, atl = df['High'].max(), df['Low'].min()
    vs = lambda x: None if x is None or not math.isfinite(x) or x == 0 else num(last / x - 1)
    r = {'price': num(last), 'date': day.strftime('%Y-%m-%d'), 'chg': num(last / c.iloc[-2] - 1),
         'vol': num(df['Volume'].iloc[-1], 0), 'avgvol': num(df['Volume'].tail(63).mean(), 0),
         'perf_w': num(back(weeks=1)), 'perf_m': num(back(months=1)), 'perf_q': num(back(months=3)),
         'perf_h': num(back(months=6)), 'perf_y': num(back(years=1)), 'perf_5y': num(back(years=5)),
         'perf_ytd': None if prior_year.empty else num(last / prior_year.iloc[-1] - 1),
         'volat': num(c.pct_change().tail(21).std()),
         'rsi': num(100 * up.iloc[-1] / (up.iloc[-1] + dn.iloc[-1]), 1) if up.iloc[-1] + dn.iloc[-1] else None,
         'sma20': vs(sma[20].iloc[-1]), 'sma50': vs(sma[50].iloc[-1]), 'sma200': vs(sma[200].iloc[-1]),
         'wma200': vs(w200.iloc[-1]), 'wma200v': num(w200.iloc[-1], 2),
         'hi52': vs(hi52), 'lo52': vs(lo52), 'ath': vs(ath), 'atl': vs(atl), 'ah': None, 'ahchg': None}
    # dividend growth: last full calendar year against the one before
    if 'Dividends' in df:
        d = df['Dividends'].groupby(df.index.year).sum()
        a, b = d.get(day.year - 1, 0), d.get(day.year - 2, 0)
        r['divgr'] = num(a / b - 1) if a and b else None
    # chart history
    def rows(f):
        return [[t.strftime('%Y-%m-%d')] + [num(v, 2) for v in vals] for t, vals in zip(f.index, f.values)]
    weekly = full.resample('W-FRI').last().dropna(subset=['c'])
    weekly = weekly[weekly.index > day - pd.DateOffset(years=10, weeks=1)]
    monthly = full.resample('ME').last().dropna(subset=['c'])
    h = {'d': rows(full[full.index > day - pd.DateOffset(years=1, weeks=1)]), 'w': rows(weekly), 'm': rows(monthly), 'i': [], 'a': []}
    for k in ('w', 'm'):
        if h[k]: h[k][-1][0] = r['date']              # never label a point with a future date
    if intra is not None and not intra.empty:
        x = intra.dropna(subset=['Close'])
        if not x.empty:
            x.index = x.index.tz_convert(NY)
            hm = np.array(x.index.strftime('%H:%M'))
            early = np.array([early_close(t) for t in x.index])
            shut = np.where(early, '13:00', '16:00')
            reg = x[(hm >= '09:30') & (hm < shut)]
            h['i'] = [[t.strftime('%Y-%m-%d %H:%M'), num(v, 2)] for t, v in reg['Close'].items()]
            late = (hm >= shut) & (hm <= np.where(early, '16:59', '20:00'))
            after = x[late & (x.index.strftime('%Y-%m-%d') == r['date'])]
            h['a'] = [[t.strftime('%Y-%m-%d %H:%M'), num(v, 2)] for t, v in after['Close'].items()]
            if not after.empty:
                r['ah'] = num(after['Close'].iloc[-1], 2)
                r['ahchg'] = num(after['Close'].iloc[-1] / last - 1)
    json.dump(h, open(f'{OUT}/h/{fname(sym)}.json', 'w'), separators=(',', ':'))
    return r

def pick(frame, sym):
    try: return frame[sym].copy()
    except Exception: return None

def prices(symbols):
    out = {}
    for i in range(0, len(symbols), 100):
        part = symbols[i:i + 100]
        try:
            daily = yf.download(part, period='max', interval='1d', auto_adjust=False, actions=True,
                                group_by='ticker', threads=True, progress=False)
            intra = yf.download(part, period='5d', interval='30m', prepost=True, auto_adjust=False,
                                group_by='ticker', threads=True, progress=False)
        except Exception as e:
            print('price batch failed', i, e); continue
        for s in part:
            try:
                df = pick(daily, s)
                if df is None: continue
                r = technicals(s, df, pick(intra, s))
                if r: out[s] = r
            except Exception as e:
                print('price failed', s, e)
        print('prices', len(out), '/', len(symbols), flush=True)
    return out

def cell(df, row, col=0):
    try:
        if isinstance(col, int): return num(df.loc[row].iloc[col], 6)
        return num(df.loc[row, col], 6)
    except Exception:
        return None

def cagr(df, row, years):
    a, b = cell(df, row, 0), cell(df, row, years)
    return num((a / b) ** (1 / years) - 1) if a and b and a > 0 and b > 0 else None

def fundamentals(sym):
    t = yf.Ticker(sym)
    i = t.info or {}
    if not (i.get('longName') or i.get('shortName')): raise ValueError('empty profile')
    g = lambda k: num(i.get(k), 6)
    def frac(k, div=100):
        v = g(k); return None if v is None else v / div
    cap, fcf = g('marketCap'), g('freeCashflow')
    r = {'n': i.get('longName') or i.get('shortName'), 'sector': i.get('sector'), 'industry': i.get('industry'),
         'country': i.get('country'), 'mcap': cap, 'divy': frac('dividendYield'),
         'rec': i.get('recommendationKey') if i.get('recommendationKey') != 'none' else None,
         'target': g('targetMeanPrice'), 'short': g('shortPercentOfFloat'), 'beta': g('beta'),
         'pe': g('trailingPE'), 'fpe': g('forwardPE'), 'peg': g('trailingPegRatio'),
         'ps': g('priceToSalesTrailing12Months'), 'pb': g('priceToBook'),
         'pfcf': num(cap / fcf, 2) if cap and fcf and fcf > 0 else None, 'evebitda': g('enterpriseToEbitda'),
         'salesq': g('revenueGrowth'), 'epsq': g('earningsGrowth'), 'roa': g('returnOnAssets'),
         'roe': g('returnOnEquity'), 'de': frac('debtToEquity'), 'gm': g('grossMargins'),
         'om': g('operatingMargins'), 'nm': g('profitMargins'), 'payout': g('payoutRatio'),
         'insown': g('heldPercentInsiders'), 'instown': g('heldPercentInstitutions')}
    if i.get('quoteType') != 'EQUITY': return r
    try:
        e = t.earnings_estimate
        r['eps_ty'], r['eps_ny'] = cell(e, '0y', 'growth'), cell(e, '+1y', 'growth')
    except Exception: pass
    try: r['eps_5n'] = cell(t.growth_estimates, 'LTG', 'stockTrend')
    except Exception: pass
    try:
        inc, bal = t.income_stmt, t.balance_sheet
        r['eps3'] = cagr(inc, 'Diluted EPS', 3)
        r['sales3'] = cagr(inc, 'Total Revenue', 3)
        ebit, tax, ic = cell(inc, 'EBIT'), cell(inc, 'Tax Rate For Calcs'), cell(bal, 'Invested Capital')
        if ebit is not None and tax is not None and ic and ic > 0: r['roic'] = num(ebit * (1 - tax) / ic)
        ltd, eq = cell(bal, 'Long Term Debt'), cell(bal, 'Stockholders Equity')
        if ltd is not None and eq and eq > 0: r['ltde'] = num(ltd / eq)
        now, before = cell(bal, 'Ordinary Shares Number', 0), cell(bal, 'Ordinary Shares Number', 1)
        if now and before: r['dil'] = num(now / before - 1)
    except Exception: pass
    try:
        p = t.insider_purchases.set_index(t.insider_purchases.columns[0])
        r['instrans'] = cell(p, '% Net Shares Purchased (Sold)', 'Shares')
    except Exception: pass
    return r

def main():
    uni = universe()
    tech = prices(sorted(uni))
    if len(tech) < len(uni) * 0.7: raise SystemExit(f'only {len(tech)} of {len(uni)} price histories')
    fund = load(OUT + '/fund.json', {})
    start, fails = time.time(), 0
    fresh = (dt.date.today() - dt.timedelta(days=5)).isoformat()
    stale = [s for s in sorted(tech, key=lambda s: (fund.get(s, {}).get('tries', 0), fund.get(s, {}).get('asof', ''))) if fund.get(s, {}).get('asof', '') < fresh]
    for n, s in enumerate(stale):
        if time.time() - start > BUDGET: break
        try:
            fund[s] = {**fundamentals(s), 'asof': dt.date.today().isoformat()}
            fails = 0
        except Exception as e:
            fails += 1; print('fundamentals failed', s, e)
            fund.setdefault(s, {})['tries'] = fund.get(s, {}).get('tries', 0) + 1
            if fails >= 25: print('stopping: Yahoo is limiting requests; the next run continues'); break
            time.sleep(min(60, 2 * fails))
        time.sleep(0.4)
        if n % 100 == 0: print('fundamentals', n, '/', len(stale), flush=True)
    json.dump(fund, open(OUT + '/fund.json', 'w'), separators=(',', ':'))
    rows = []
    for s, t in tech.items():
        f = dict(fund.get(s, {}))
        f.pop('asof', None); f.pop('tries', None)
        u = uni[s]
        extra = {k: v for k, v in (('exch', u.get('ex')), ('mcap', u.get('cap'))) if v is not None}
        rows.append({'s': s, 'idx': u['idx'], 'n': u['n'], **extra, **t, **{k: v for k, v in f.items() if v is not None}})
    json.dump({'updated': dt.datetime.now(dt.timezone.utc).isoformat(), 'count': len(rows),
               'fundamentals': sum(1 for s in tech if fund.get(s, {}).get('asof')), 'rows': rows},
              open(OUT + '/index.json', 'w'), separators=(',', ':'))
    print('done', len(rows), 'with fundamentals', sum(1 for s in tech if fund.get(s, {}).get('asof')))

main()
