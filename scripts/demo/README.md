# DEDRO test data

Fills DEDRO with realistic **test** data (last five years) and removes it again in one step.
Every seeded row has `is_demo = true`. Fake people cannot log in (their emails end in `@demo.dedro.invalid`, no password).

## What is real, what is made up
| Thing | Real or made up |
|---|---|
| 224 listed companies: name, NSE symbol, sector | **Real** (public facts only) |
| Their daily prices and quarterly results | **Real**, from files you download yourself (step 2) |
| Posts, pitches, jobs, quotes about listed companies | **None exist**. Nothing fake is ever attached to a real company or person |
| ~300 private companies, ~10,000 members, posts, events, pitches, wallets | **Made up**, Indian-looking names, cities, sectors, amounts |
| Member photos | Illustrated avatars (DiceBear Lorelei, CC0). No real faces |
| Company logos for made-up companies | Generated letter logos. No real logos |
| Money | Demo money only, in demo wallets, never mixed with real wallets |

## Steps (run on your own computer, in a terminal)
1. Run migration `0008_demo_data_support.sql` in the Supabase SQL Editor (file `step8_0008_demo_support.sql`). Then `cd scripts/demo && npm install`.
2. Real prices and results: `pip install yfinance pandas`, then `python3 fetch-real.py`. Yahoo allows personal, non-commercial use only: testing only, never ship or publish these files. Yahoo gives about 4–5 quarters of results, not 20; missing quarters stay empty, nothing is invented.
3. Pictures: `node images.mjs out/images` (644 small PNG files, about 2.6 MB; made on your computer, no downloads).
4. Load, in one go. Keep these private and never paste them into chat or git:
   ```
   export DATABASE_URL="postgres://..."            # Supabase > Project Settings > Database
   export SUPABASE_URL="https://<ref>.supabase.co"
   export SUPABASE_SERVICE_ROLE_KEY="..."          # only for uploading/removing the demo pictures
   node load.mjs --scale 1 --images out/images
   ```
   It stops before anything is written if the database would pass 80% of the free plan (400 MB of 500 MB), refuses to run twice, and works as one transaction (all or nothing).
5. Remove everything: `node load.mjs wipe`. It deletes only `is_demo` rows and the `demo/` files. Real people who paid a demo event or pledge are refunded first.

## Photos for posts and events (optional)
Not included, because Unsplash, Pexels, Pixabay and Wikimedia need your own free API key or a manual download. Only use images with a reusable licence, keep author and source, and list each one in `out/content-credits.json` (`image_path, source_url, author, source, licence`) before loading. Compress each below 150 KB.

## Honest limits
- The head-office city of each listed company comes from general knowledge: spot-check before any public use.
- NSE/BSE website terms forbid scraping: use their downloadable files by hand if you need full 20-quarter history.
- Fake accounts cannot log in, so the 100-user load test must use your own test logins.
