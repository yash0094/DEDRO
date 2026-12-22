# How the data was collected

## Rules we followed

1. A fact needs a page we could open or a search result that showed it. The link is stored with the fact.
2. We do not know it? It stays empty. No guesses, no averages, no "about".
3. A state number is never turned into a city number.
4. Dollars stay dollars. Rupees stay rupees.
5. A date is stored only as exactly as the source gives it: day, month or year.
6. No CAPTCHA, login or payment page was passed. Sites that refuse automated tools were left alone.
7. No personal data: people's names, e-mails, phones and director numbers were left out, even when the source listed them.
8. Every text was written new, in our own words.

## Steps

1. **Search.** News, government pages, research pages and company pages, year by year.
2. **Notes.** One line per event in `research/*.psv`, with one or two links.
3. **Build.** `node scripts/bi/build.mjs` checks each line, removes doubles, grades it and writes the CSV, JSON and import files.
4. **Import.** `import_data.sql` can run any number of times.
5. **Review.** An admin opens the source and decides.

## How a line is graded

| Grade | When |
|---|---|
| Officially verified | The number is on a government page |
| Two or more sources | Two different websites say the same |
| One source | Only one website, or two pages of the same one |
| Sources disagree | The pages contradict each other: no post is made |

## When a line gets no post

No clear date, no proof of the Bengaluru link, or sources that disagree. The line stays for a person to check.

## Finding doubles

Same company + same kind of event + same stage + same date = one event. Companies with the same name are shown to the admin, who decides whether to merge.

## Known weak points

- News favours large, funded, technology companies. Small shops and factories are missing.
- Closures are reported less often than funding.
- The start-up product lists of 2023 and 2024 do not name cities.
- The value of "$1 billion" companies comes from one news tracker for most names.
