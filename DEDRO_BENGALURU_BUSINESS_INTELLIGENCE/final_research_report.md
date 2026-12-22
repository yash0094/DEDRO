# Final research report: Bengaluru business data

Period: 1 January 2021 to 22 December 2026. Collected on 22 December 2026.

## The short answer

- **200 companies, 201 events, 40 funding rounds and 52 yearly numbers** were found, each with a link to its source.
- The targets (5,000 companies, 1,000 start-ups and so on) were **not reached**. The big official company file exists and is free to use, but its website does not let an automated tool open it. A person can download it in a few minutes; our tool then reads it (see `admin_review_guide.md`).
- **Nothing is public yet.** Everything waits for an admin.
- Nothing was invented. Unknown values are empty.

## Counts

| | Number | Target |
|---|---|---|
| Records found in sources | 216 | |
| Companies | 200 | 5,000 |
| Start-ups and Bengaluru-founded companies (`startups.csv`) | 191 | 1,000 |
| Funding rounds | 40 | 1,000 |
| Other events | 161 | 1,000 |
| Posts written and waiting | 106 | 2,000 |
| Yearly numbers | 52 (30 for Bengaluru, 22 for Karnataka) | 100 |
| Sources with licence notes | 42 | |

**Collected, checked, imported, approved are four different things:**

| Step | Events | Companies |
|---|---|---|
| Collected | 201 | 200 |
| Two or more sources agree | 30 | 32 |
| One source only | 169 | 168 |
| Sources disagree | 2 | 0 |
| Imported into a test database | 201 | 200 |
| Imported into your live database | 0 (you run the file) | 0 |
| Approved for members | 0 | 0 |

## Year by year

| What | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 | no date | Total |
|---|---|---|---|---|---|---|---|---|
| Funding rounds | 7 | 7 | 4 | 6 | 4 | 5 | 7 | 40 |
| Milestones (stock market, $1 billion value) | 18 | 6 | 1 | 7 | 11 | 5 | 1 | 49 |
| Companies bought | 0 | 1 | 5 | 2 | 2 | 1 | 5 | 16 |
| New products | 0 | 0 | 33 | 44 | 0 | 0 | 0 | 77 |
| New offices | 0 | 0 | 0 | 0 | 6 | 0 | 1 | 7 |
| Expansions | 0 | 0 | 0 | 0 | 1 | 0 | 1 | 2 |
| Partnerships | 0 | 0 | 0 | 1 | 0 | 0 | 0 | 1 |
| Closures | 0 | 0 | 0 | 2 | 6 | 0 | 1 | 9 |
| **All events** | 25 | 14 | 43 | 62 | 30 | 11 | 16 | 201 |
| Posts waiting for approval | 25 | 14 | 10 | 19 | 28 | 10 | 0 | 106 |
| Yearly numbers (city and state) | 6 | 4 | 4 | 7 | 21 | 10 | 0 | 52 |
| Yearly numbers for Bengaluru only | 3 | 1 | 1 | 4 | 12 | 9 | 0 | 30 |

"No date" means the source showed no clear date. Those events get no post until someone finds the date.

## Places

- Head office in Bengaluru, stated by a source: 114
- Foreign company with an office in Bengaluru: 9
- City **not confirmed**: 77. Most showed a product at the Bengaluru Tech Summit; the list does not name their city. They cannot be published until the city is found.
- Registered office from the official register: 0. Company numbers (CIN): 0. Both need the official file.

## Industries (largest)

Artificial intelligence 24, Enterprise software 23, Fintech 22, Healthcare 13, E-commerce 12, Mobility 11, Education 9, Cybersecurity 7, Logistics 7, Aerospace and defence 6, Media and entertainment 6, Retail 5.

## Money

39 of 40 funding rounds name an amount: about $564 million and ₹241 crore. These two sums cover only the rounds listed here. They are **not** Bengaluru's total. Dollars were not turned into rupees.

## Official numbers found

| Number | Value | Source |
|---|---|---|
| Recognised start-ups, Bengaluru Urban, in 2021 | 1,683 | Press Information Bureau |
| Recognised start-ups, Bengaluru Rural, in 2021 | 136 | Press Information Bureau |
| Recognised start-ups, Bengaluru district, total on 31 Oct 2024 | 13,649 | Lok Sabha answer |
| Jobs they reported | 1,63,345 | Lok Sabha answer |

19 of the 52 yearly numbers come from government pages. Karnataka numbers are marked Karnataka: a state number is never shown as a city number.

## Sources and licences

- Free to use in a product with credit: the two data.gov.in catalogues (Government Open Data License). They could not be opened from here.
- Not clear: 38 sources, mostly newspapers. We used single facts, wrote them in our own words and linked to the page. We copied no text, no pictures and no logos. **Ask a lawyer before a public launch.**
- Not allowed to copy as a database: Tracxn and Dealroom. Only one public fact from each.

## What could not be done

1. The official company register (5,000+ companies): download needed.
2. A list of recognised start-ups by name: not published as an open file.
3. 95 events need a person: no date, no city, or sources that disagree. They are in `import_errors.csv`.
4. Company websites, exact registration dates, share capital and class: these come with the official file.
5. Partnerships and expansions are thin: 1 and 9.

## Checks that were run

- The file was imported twice into a test database: nothing doubled, no admin decision was lost.
- 33 database checks: members and visitors see nothing before approval; an unconfirmed company cannot be published; merging keeps all events; every decision is logged.
- One full walk in the browser: approve, reject with a reason, search, sources, quality, then the member's view.
- The register reader was tested with made-up lines: wrong numbers, wrong years, other cities and doubles are refused with a reason, and e-mail addresses are dropped.

## Next steps

1. Run the database update, then `import_data.sql`.
2. Open Admin, then Business data. Check a post against its source and approve it.
3. Download the official register and load it.
4. Ask a lawyer about the news sources.
