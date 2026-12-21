#!/usr/bin/env python3
"""Downloads 5 years of daily prices and recent quarterly results for the listed companies in listed.mjs.

Run this on YOUR computer (not on the DEDRO servers). It writes two plain files that load.mjs reads:
  data/real/prices.csv   symbol,date,close,volume
  data/real/results.csv  symbol,quarter_end,revenue_cr,net_profit_cr,eps,source

Source: Yahoo Finance through the open-source `yfinance` package. Yahoo's terms allow personal, non-commercial
use only, so these files are for TESTING DEDRO ONLY: never publish them, never sell them, never ship them in the app.
When DEDRO goes public, replace them with licensed data (NSE/BSE data licence, or a data vendor).
Yahoo usually returns only the last 4-5 quarters of results, not 20. Rows that are missing are simply left out;
nothing is invented. For the full 20 quarters use the companies' own filings on bseindia.com / nseindia.com
(respect their terms: download the files by hand, do not scrape).

Usage:  pip install yfinance pandas
        python3 fetch-real.py            (about 10-20 minutes for 224 companies)
"""
import csv, os, re, sys, time
import yfinance as yf

here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, 'listed.mjs'), encoding='utf-8').read()
symbols = sorted(set(re.findall(r"^([A-Z0-9&\-]{2,20})\|", src, re.M)))
if not symbols:
    sys.exit('Could not read symbols from listed.mjs')
out = os.path.join(here, 'data', 'real'); os.makedirs(out, exist_ok=True)
CR = 1e7  # 1 crore = 10 million rupees

def row_val(df, names, col):
    for n in names:
        if n in df.index:
            v = df.loc[n, col]
            if v == v:  # not NaN
                return float(v)
    return None

with open(os.path.join(out, 'prices.csv'), 'w', newline='') as pf, open(os.path.join(out, 'results.csv'), 'w', newline='') as rf:
    pw, rw = csv.writer(pf), csv.writer(rf)
    pw.writerow(['symbol', 'date', 'close', 'volume']); rw.writerow(['symbol', 'quarter_end', 'revenue_cr', 'net_profit_cr', 'eps', 'source'])
    ok = bad = 0
    for i, s in enumerate(symbols, 1):
        try:
            t = yf.Ticker(s + '.NS')
            h = t.history(period='5y', interval='1d', auto_adjust=False)
            for d, r in h.iterrows():
                if r['Close'] == r['Close']:
                    pw.writerow([s, d.strftime('%Y-%m-%d'), round(float(r['Close']), 2), int(r['Volume'] or 0)])
            q = t.quarterly_income_stmt
            for col in (q.columns if q is not None else []):
                rev = row_val(q, ['Total Revenue', 'Operating Revenue'], col); npf = row_val(q, ['Net Income', 'Net Income Common Stockholders'], col)
                eps = row_val(q, ['Diluted EPS', 'Basic EPS'], col)
                if rev is None and npf is None: continue
                rw.writerow([s, col.strftime('%Y-%m-%d'), '' if rev is None else round(rev / CR, 2), '' if npf is None else round(npf / CR, 2), '' if eps is None else round(eps, 2), 'Yahoo Finance via yfinance (testing only)'])
            ok += 1
        except Exception as e:
            bad += 1; print(f'  skipped {s}: {e}')
        if i % 20 == 0: print(f'{i}/{len(symbols)} done'); pf.flush(); rf.flush()
        time.sleep(0.5)  # be gentle with the service
print(f'Finished: {ok} companies ok, {bad} skipped. Files are in {out}')
