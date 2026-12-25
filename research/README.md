# research/: the accuracy project

Real data and measurements that check whether the engine's answers are correct. Nothing in this folder is part of the app
or the installer.

| File | What it is |
| --- | --- |
| `PHASE-0.md` | State of the repo, test baseline, the weak points checked in the code, the search list, the measuring plan (written before any data) |
| `PHASE-2.md` | What was measured and what was not, and the ranked table of changes |
| `RULES-EVIDENCE.md` | A verdict for each of the 70 audit rules of 0.6.0, with source, link and date; the 20 rules added since; what was wrong in the old ones |
| `evidence/` | The four full research reports behind it (R1 to R4) |
| `searches.json` | The 40 approved searches, with the 12 held out for the test |
| `ai-questions.json` | The 10 questions for the paid AI visibility test |
| `autocomplete-jo-2026-12-23.json` | The Google autocomplete lists for Jordan behind the search list |
| `collect.cmd`, `collect-free.cmd`, `collect-list.cmd`, `start.mjs`, `collect.mjs`, `lib/` | The data collector. `collect-free.cmd` runs the free part without asking anything. `collect-list.cmd` only audits the clinic websites named in `checks/clinics.json`; it needs no key |
| `measure.mjs`, `measure/` | The measurements. They only read the saved data |
| `measure/known-problems.mjs` | Five engine problems found while preparing, each one shown by running the engine |
| `collect-again.cmd` | Audits the same list once more with the engine of this folder and saves it in `data-list-again/`, beside the first results: the before and after |
| `data/`, `data-list/`, `data-list-again/` | What the collector saved; the last two hold the audits of our own list, for which no Google position is known |
| `checks/`, `results/` | Verdicts and corrections made by hand, and the measured results |

`data/`, `data-list/`, `data-list-again/`, `checks/` and `results/` are not in git: they name real clinics and hold other people's pages and clients' Search
Console data.

## Collect the data (Windows)

1. In SEO MENA Engine, Settings: the Serper key must be saved. PageSpeed, Open PageRank and the Search Console sign-in are
   used when they are there; without them those parts are "not measured". The app may stay open.
2. Double-click `research\collect.cmd`. The first start installs Electron and one small package into a private folder
   (`%LOCALAPPDATA%\seomena-research`, about 300 MB), not into OneDrive. Needs Node.js 22.12 or newer.
3. Answer the questions at the start: go on without a missing key or not, and the paid part or not (its price is shown;
   only the word YES starts it).
4. Leave the window open until it says "Finished". Estimate: an hour and a half, plus 20 minutes for the paid part. Do not
   click inside the window: Windows then pauses the program. You can stop it and start it again: it keeps what it has.

What the window shows is also kept in `data/log.txt`. `collect.cmd --status` shows which keys are saved (names only) and what is collected. `--only=serps,pages` runs some steps
only (`serps`, `strength`, `searchconsole`, `pages`, `audits`, `later`, `rendered`).

## What it does

- **Searches.** 40 Google result pages from Serper with the app's own request (`gl=jo`), plus 5 repeats with the location
  set to Amman: 45 free searches. Searches that got no answer can be asked again, up to a hard limit of 50. Raw answers,
  date and source are saved.
- **Domain strength** from Open PageRank and **Search Console** for the last 90 days (read-only).
- **Ranking pages.** Each page is opened once. Social networks are listed, not opened.
- **Clinic audits.** Up to 34 clinic websites from the results, high and low in the top 10, with today's audit unchanged.
  More than the 25 needed, so wrong picks can be dropped by hand. The answers of the website are saved, so the same audit
  can be played again later without the network, also with a changed engine.
- **Five clinics for the last phase** are recorded the same way into `data/later/`, to be opened only in Phase 4.
- **Browser view.** The home page and up to 5 more pages of each audited website, after their scripts have run.
- **AI visibility** (paid, only after YES): 10 questions, 7 times each, with the models the app uses today.

How it treats the websites:

- robots.txt is read first and followed for every page, sitemap and link check, also after a redirect. In the browser view
  it also holds for every address a page leads to, and for the scripts, frames and data a page loads from its own website.
  Parts from other websites (fonts, maps) load as they do for any visitor.
- One request at a time per website, at least 1 second between requests and 1.5 seconds between audited pages, longer if
  robots.txt asks for it (up to 10 seconds). Only a redirect is followed at once. The browser view opens one page of a
  website at a time, with 2 seconds between pages. A website that refuses our crawler, or answers "too many requests" three
  times in a row, is left alone.
- A page or website that gave no answer is tried again, three times in all. What failed is said at the end.

How it treats the keys: they are read from the app's encrypted Settings and stay in memory. They are not printed, and every
file the collector writes is checked for them first. The app's own folder is only read. One file of it, `Local State`, is
copied into the private folder, because Windows needs it to open the saved keys. It is locked to your Windows user and is
of no use without the app's key file, which is not copied. Delete `%LOCALAPPDATA%\seomena-research` when the project is done.

## Measure

| Command | What it measures |
| --- | --- |
| `node research/measure.mjs scores` | today's scores against the real places on Google, keyword verdicts against who really ranks |
| `node research/measure.mjs weights` | looks for better weights of the Content Score on 28 searches and judges them on the 12 set aside. New weights are taken only if they are better there beyond chance (the 95% interval of the difference lies above 0), and on 200 other splits of the same searches too. Takes about three minutes |
| `node research/measure.mjs draw`, then `false-alarms` | draws 150 findings to check by hand, counts the verdicts |
| `node research/blind.mjs mix`, then `merge` | mixes the samples of two engines into task files that do not say which engine a finding is from, and puts the verdicts back |
| `node research/measure.mjs replay`, then `compare` | plays the saved websites to the engine as it is now, and shows both engines side by side |

Results go to `results/`.

## Before a push

The repository is public. `node research/privacy.mjs` looks through every commit that is on no remote branch yet for the websites, page names and
numbers of the clinics in the collected data of this computer, and ends with an error when it finds one. Run it on the computer that holds
`research/data`, before every push. On 26 December 2026 it found the number of a real Facebook page and the numbers of two doctors in a directory in a
test; they were taken out of the test and out of the commits.
`node research/measure/known-problems.mjs` shows the five engine problems again; it needs no collected data.

## Tests

`test/unit/research.test.mjs`, `test/unit/research-measure.test.mjs` and `test/e2e/run-collector.mjs` (a real Electron with
encrypted test keys, audit threads and hidden browser windows) run against a made-up internet in
`test/helpers/research-web.cjs`. They are part of `npm test`. The collector ran on Windows on 24 and 25 December 2026.
