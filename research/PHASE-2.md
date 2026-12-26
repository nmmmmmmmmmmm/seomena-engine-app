# Phase 2: what the measurements say, and what changes because of them (25 December 2026)

Every number has its date and its source. "Not measured" means that nobody measured it, not that it is fine.
No clinic is named here: this folder is public. The list of websites, the saved pages and the verdicts are kept apart (`checks/`, `data-list/`, `results/`).

## 1. What was measured

The websites: 51 clinic websites in Amman, found with ten web searches on 24 December 2026. 34 were drawn by lot for the audits, 5 more were set aside
for the last phase and opened only after the repairs (25 December, see [PHASE-4.md](PHASE-4.md)). **24 are recorded** (855 pages, 24 December, with the old app 0.6.0 and its engine 2.1.0). Of the other ten, 4 gave a momentary error and
are tried again when the laptop is on, 3 are blocked by a filter of the internet provider, 3 do not answer or have a wrong certificate.

| Question | Old engine (0.6.0) | New engine | How, and how sure |
| --- | --- | --- | --- |
| How many findings are false? | **50 of 147 = 34%** (95% interval 27% to 42%) | first version 18 of 144 = 13% (8% to 19%), second 5 of 143 = 3% (2% to 8%), now **1 of 146 = 1%** (0% to 4%), and that one is repaired too | Three samples of 150 statements drawn by lot, judged on the live pages and the saved code by five, four and four checkers who did not know which engine spoke. In the last round 62 verdicts were kept from the rounds before, because the statement was word for word the same, and 4 statements are scores of our own that nobody can judge. A control: ten statements known to be false were mixed with nine current ones; a fifth checker found all ten, and the one false one of the nine. **The new engine was repaired on these same websites, so 1% is a friendly number. The honest test is the websites it had never seen: 0 of 38, against 18 of 58 before, see [PHASE-4.md](PHASE-4.md)** |
| How many real problems does it find? | **4 of 150**, 10 more in part | **13 of 150**, 6 more in part | Five reviewers wrote down 30 problems on each of five websites, a sixth agent compared. 77 of the 150 stand in the code, 73 need a person or a real browser. Of the 29 serious ones in the code: 2 before, 8 now |
| Do the scores tell websites apart? | 66 to 92 for all 24, the middle one 76. The one hacked website got 74, a B | 40 to 100, the middle one 85: 6 A, 8 B, 3 C, 4 D. The hacked one gets 40, a D; three that could not be read get no score instead of 76, 78 and 86 | The same 24 recordings, both engines |
| Do the keyword verdicts tell searches apart? | 37 of our 40 searches GO, 3 MAYBE, none NO, whoever ranks | With a Serper key the real top 10 decides. Without it the verdict stays an estimate and says so | Run on 23 December with the real autocomplete lists. Against the real first pages: measured on 25 December, see [PHASE-4.md](PHASE-4.md) |
| Does the Content Score, the 16-point list or the audit score go with a place on Google? | not measured in Phase 2 | not measured in Phase 2 | Measured on 25 December with 45 free searches, see [PHASE-4.md](PHASE-4.md): the page scores do not go with it |
| Speed | not measured in Phase 2 | not measured in Phase 2 | See [PHASE-4.md](PHASE-4.md) |
| Real clicks and impressions | **not measured** | **not measured** | Needs the Search Console sign-in |
| AI visibility, 10 questions, 7 times | **not measured** | **not measured** | Paid: $2.66 to $9.29. Not approved, and not advised now, see section 4 |

What a person sees and the engine never will is in [`../docs/CHECK-BY-HAND.md`](../docs/CHECK-BY-HAND.md): five minutes before a report goes out.

## 2. The changes, best first

Cost is $0 for all of them, except where a price stands.

| # | Change | Evidence | What it brings | Effort | Files | State |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | **Wrong statements repaired** in more than 50 rules, each with a test. Rules without a source are notes without points. Texts say what an owner can see: which pages, out of how many, what to repair together | 34% of the old findings were false. Three testers showed 51, 54 and 42 mistakes with scripts, three readers went through the short reports like an owner | 34% → 1% false on the checked websites | large | `engine/src/engine.js`, `geo.js`, `decode.js`, `phone.js`, `research/RULES-EVIDENCE.md` | built and tested |
| 2 | **No score for a website we could not read** (refused, password, parked, built by JavaScript) | 3 of 24 got a B or an A although most of their pages were empty for us | No false grade, nothing called "missing" that we did not see | medium | `engine.js`, `scoring.js`, `report.js`, `app/renderer/app.js`, `home.js` | built and tested |
| 3 | **Points are added up; serious problems set a limit** (critical 40, serious 74); the serious stands before the small in every list | A mean of seven parts gave a hacked website 74 and a redirect the first place in the report | A bad website looks bad | small | `engine/src/scoring.js`, `app/backend/audit.mjs` | built and tested. **The points are our own choice** |
| 4 | **Eight checks for problems people found and both engines had missed**: no page in Arabic, an Arabic part that is still in English, the city missing in the title, a wrong point on the map, an English title on an Arabic page, one text under several titles, counters that say 0 in the code, call links on a few pages only | The old engine found 4 of the 150 problems, 10 more in part. These kinds stand on 1 to 11 of 29 websites | Serious problems found in the code: 2 → 8 of 29 | medium | `engine/src/facts.js`, `engine.js` | built and tested |
| 5 | **Winnability from the real Google top 10**, marked "measured" or "estimate": the share of the first page that directories, portals, brands and hospitals do not hold. No GO when they hold more than 60% of it | 40 of 40 GO with the real first pages, whoever ranks | A GO that means something | medium | `app/backend/strategy/score.mjs`, `pipeline.mjs`, `engine/src/serp.js` | built, tested and measured on 40 real searches: 20 GO, 20 MAYBE |
| 6 | **Off the website**: Google profile, reviews, directories, the map box and the sites AI answers cite. Typed by hand or from an official answer, each with a date. No scraping of Google Maps | Google names relevance, distance and prominence for local results; the old audit looked at none of the last two | The biggest part of local search is no longer silent | large | `engine/src/offsite.js`, `app/backend/offsite.mjs`, `app/renderer/offsite.js` | built and tested |
| 7 | **AI visibility**: the models of today, the model saved with every answer, whole names only, "I found nothing about X" is no mention | Two of the four old models are switched off already, a third ends on 14 January 2027; parts of a name counted as the name | Fewer false mentions; two runs can be compared | medium | `engine/src/visibility.js`, `app/backend/settings.mjs` | built and tested with made-up answers; not measured with real ones |
| 8 | **Speed**: what real visitors had decides, where Google has it. Scores with and without speed are never compared | Without a speed test the old score was spread over six parts | Comparable scores | small | `engine.js`, `scoring.js`, `app/backend/workspace.mjs` | built and tested |
| 9 | **A Search Console snapshot every week** while the app is open | The app kept no history: numbers were there only on days when somebody pressed the button | A before and after for every client | small | `app/backend/gsc-weekly.mjs` | built and tested; needs the sign-in |
| 10 | **Weights of the Content Score** from 28 searches, tested on the 12 others. The old weights stay when the new ones are not better on those 12 | 27 searches with enough readable pages: nothing that is better beyond chance was found | the old weights stay | small | `research/measure/calibrate.mjs`, `engine/src/score.js` | measured |

## 3. Keys and access

| What | For | Price | Who |
| --- | --- | --- | --- |
| Serper key | rows 5 and 10, all questions about places on Google | free: 2,500 searches for a new account, no card; we used 45 | pasted in Settings on 25 December |
| Search Console sign-in | row 9, real clicks | free | Abdelrahman signs in, in his own browser |
| PageSpeed key | row 8 | free | pasted in Settings on 25 December |
| Open PageRank key | the strength of the websites in the top 10 | free | optional |
| The laptop, switched on, with the Claude desktop app open | the missing websites and the last phase | none | about two hours, no clicks needed |

Keys stay in the app's Settings, encrypted by Windows. They are never in the code, in a log or in a chat.

## 4. Not done, on purpose

- **The paid AI test** ($2.66 to $9.29). Ten questions are too few to judge the tool, and the answers change from day to day. It is worth its price once a client has asked for it.
- **A score that predicts a place on Google.** 40 searches cannot prove that.
- **Reading Google Maps by program.** Google does not allow it.
- **A check for a missing privacy page.** 13 of 29 websites count their visitors and name no privacy page, which Google Analytics asks for in its terms. That is law, not search. One word is enough and it becomes a note.

## 5. Our own choices, which one word can change

- The points (35, 18, 9, 4), the grades, and the two limits (40 and 74).
- "No page in Arabic" is a high finding since 25 December (it was medium). Google says that it looks for pages in the language of the search, and in our 28 Arabic searches 31 of the 32 clinic pages that could be read are in Arabic.
- Words like "best" and "number one" are a note, not a fault: what Jordan's rules for medical advertising say about them was not verified.
- Added on 26 December, with the first speed data ([PHASE-4.md](PHASE-4.md), section 3):
  - A home page that makes a phone download more than 5,000 KiB is a new finding, level low. The limit is Lighthouse's own; Google ties no ranking to the weight.
  - Without data of real visitors a slow main content is told from 3.0 s (Google's limit is 2.5 s) and a long blocking time only over 600 ms, because one lab run is not exact.
  - Pages that answer slowly are asked a second time and told only when they are slow again (the middle page over 1.8 s both times).
  - "Not among the first three places on Google's map" is a note, not a fault: the list follows the place of the searcher.
