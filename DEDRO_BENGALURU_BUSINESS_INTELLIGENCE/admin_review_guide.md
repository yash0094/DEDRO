# Admin guide: business data

## First time

1. In Supabase, open **SQL Editor** and run the database update (`step11_update.sql`).
2. Paste all of `import_data.sql` and press **Run**. You see five numbers. Nothing is public yet.
3. In DEDRO, open **Admin**, then **Business data**.

## Check a post (about one minute)

1. Press **Open source**. Does the page say the same company, the same event, the same date?
2. Is the link to Bengaluru clear?
3. **Approve** if all is right. Its company is published with it.
4. **Correct** if the text is not quite right. Write only what the source says, in your own words.
5. **Reject** if it is wrong. A reason is needed and is kept.

Be careful with posts marked **One source**. Look for a second one when the news is bad for a company (a closure, a dispute).

## Take something down

Open **Published**, press **Take down** and give a reason. It disappears at once. If a company asks for a correction, do this first and check afterwards.

## The other tabs

| Tab | What you do there |
|---|---|
| Companies | Search, open the source, archive a company, merge two records of the same company |
| Yearly numbers | Approve or take down single numbers |
| Sources | See the licence of each source |
| Quality | What is missing: dates, cities, company numbers; past imports |

## Load the official company register (5,000+ companies)

1. On your computer open <https://www.data.gov.in/resource/registrars-companies-roc-wise-company-master-data>.
2. Choose **Karnataka** and download the CSV file. The site may ask who you are and why; answer as yourself.
3. Note the date the page gives for the data.
4. In the DEDRO folder run:
   `node scripts/bi/register.mjs karnataka.csv --as-of 2023-11-03`
   It keeps Bengaluru companies registered since 2021 and says why each other line was left out.
5. To load them, set `DATABASE_URL` in your own terminal and add `--load`. Never paste that address into a chat.

The page said on 22 December 2026 that the data ends on **3 November 2023**. Companies registered later are not in it.
Credit line to show: "Ministry of Corporate Affairs, data.gov.in, Government Open Data License - India".

## Every three months

Look at **Quality**. Mark old lines as archived when a company has closed or moved.
