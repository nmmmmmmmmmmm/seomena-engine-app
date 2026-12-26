# M9: accuracy (app 0.7.0, engine 2.2.0)

Goal (23 Dec 2026): no new features. Make the engine's answers correct, and prove it with real data.
How it was measured, and what was not measured: [`../research/PHASE-2.md`](../research/PHASE-2.md) (the ranked table) and
[`../research/PHASE-0.md`](../research/PHASE-0.md) (the starting point). Sources of every rule: [`../research/RULES-EVIDENCE.md`](../research/RULES-EVIDENCE.md).

## What changed

| Part | Before (0.6.0) | Now | Code |
| --- | --- | --- | --- |
| Rules of the audit | Levels and triggers by hand | 93 rules, each with a source; 27 are notes without points. Every trigger was run on 855 saved pages of 29 clinic websites | `engine/src/engine.js`, `geo.js` |
| Problems people found by hand and the engine had missed | Not told | Nine checks: pages that are almost empty, no page in Arabic, an Arabic part that is still in English, city missing in the title, wrong point on the map, English title on an Arabic page, one text under several titles, counters that say 0 in the code, call links on a few pages only | `engine/src/facts.js` |
| Which pages are read, when a website has more than the limit | In the order of the sitemap: on 6 of 17 larger clinic websites next to nothing of the second language | The languages and the kinds of pages take turns, main pages first, lists of articles last | `engine/src/turns.js` |
| Websites that cannot be read | Judged and graded | The audit stops and says why (a refusal, a check for robots, a password, a parking page, a frame, "coming soon", only a Facebook page). Most pages unread: no score, nothing is called missing | `notTheSite()`, `coverage` |
| Score | Weighted mean of seven parts; without a speed test it was spread over six | 100 minus the points of every finding; critical 40 at most, serious 74 at most, small notes 15 points together (all three also in the part they belong to). The first repairs are the serious ones, not the quick ones. Says when speed is missing. Only equal things are compared | `engine/src/scoring.js` |
| Speed | One lab run | What real visitors had in 28 days decides where Google has it, else the lab run, and that one only clearly over the limit (main content from 3.0 s, blocking time over 600 ms). The test is asked once more when no answer comes, and a home page over 5,000 KiB is told with its weight | `speedIssues` and `pageSpeed` in `engine.js` |
| Winnability | Word count and competitor topics | 5 x the share of Google's real first page that directories, portals, marketplaces, brands, hospitals and strong websites do not hold, labelled `measured`; without a Serper key `estimate`. No GO when they hold more than 60% of it | `strategy/score.mjs`, `serp.js`, `strategy/pipeline.mjs` |
| Purpose of a search | Parts of words | Whole words, questions first, competitors by their own name | `strategy/score.mjs` |
| AI visibility | Old models; any part of a name counted | Current models, the model is saved with every answer; whole names, titles and spellings; "I found nothing about X" does not count; "cited" is only what the answer cites | `engine/src/visibility.js`, `settings.mjs` |
| Off the website | Nothing | A card for the Google profile, reviews, directories, the map results and the sites AI answers cite. Typed by a person or from an official answer, with a date; Google Maps is not scraped | `engine/src/offsite.js`, `backend/offsite.mjs` |
| Search Console | On demand | A snapshot once a week while the app is open | `backend/gsc-weekly.mjs` |
| Report | Code pieces and brackets broke the Arabic lines; no place named | Numbers with their total ("17 of 38"), a place for every finding, all pages when they are few, two pages together with the title they share; code, addresses and figures from left to right; the number of WhatsApp in print; words an owner understands («برامج قراءة الشاشة», not «قارئات الشاشة»); the parts and how they relate to the total in the full report only; a line that says when a person has gone through the findings | `engine/src/report.js` |
| Reading pages | UTF-8 only, no address with `?` | Older Arabic encodings, `<base>`, pages that forward, packed sitemaps, rules in HTTP headers, robots.txt in every spelling, the contact page first | `engine/src/decode.js`, `engine.js` |

What stayed as it was: the stack, the security settings (`contextIsolation`, `sandbox`, the strict page policy, encrypted keys), the lead openers
(`reference/lead-message.mjs`, still identical to `fixtures/lead-openers.json`) and the prices.

## How it was tested

Three testers who wrote none of the code tried to prove the engine wrong with made-up and recorded websites: 51, 54 and 42 defects. Every one that was repaired has a
test (`engine/test/accuracy-test.mjs`, `rules-test.mjs`, `site-test.mjs`, `facts-test.mjs`, `round3-test.mjs`). Two more checkers read the five short reports the way an owner would, beside the live websites
(`final-check-test.mjs`). A fourth tester worked on the repairs of Phase 4 (page reader, winnability, map results, weights) in three rounds: 28, 14 and 12
points; tests in `content-test.mjs`, `serp-test.mjs` and `test/unit`. On 26 December the finished work was gone through once more with the first speed data: nine corrections
([`../research/PHASE-4.md`](../research/PHASE-4.md), section 3), each with a test in `rules-test.mjs`, `accuracy-test.mjs`, `final-check-test.mjs`, `offsite-test.mjs` or `test/unit/research.test.mjs`. Kept on purpose: two short pages with the same 95 words are not
told, an alt text like "icon-tooth-white" passes, and a counter whose figure stands only in a script is not seen.

State on 26 December 2026, 09:30 Kaunas: 200 engine tests, 184 unit tests, the four older engine scripts, the app screens (187 checks) and
the collector (31 checks) pass on Linux (`npm test`). On Windows the same passed at commit de7b7e1 (197 engine tests, Node 26.14), and the installer of 05:55 was built from it;
the repairs of the five false lines came after it and are tested on Windows by the next run of `out\2-test-and-build.cmd`. `npm audit` names `domutils` inside `linkedom` (very deeply nested pages can cost much time). Tried: a page with 100,000
nested elements took 18 seconds and broke nothing. There is no newer `linkedom` without it.

## Tools of the measurement (not part of the app)

`research/`: a collector that saves raw answers with date and source, a replay that plays saved websites to a changed engine, the blind check (two engines
mixed, judged by people or agents who do not know which one spoke), the rank correlations and the calibration of the Content Score on 28 searches with a
test on 12 others.

## Limits

- Points and grades are our own choice. The score counts problems on a website; it does not predict a place on Google.
- The websites in the sample are clinics in Amman that were found by web search. Shops, restaurants and other cities were not looked at.
- JavaScript websites are recognised, not read.
- Rules find what stands in the code. Wrong medical claims, a photo of the wrong treatment, opening hours that differ from Google Maps or a menu that
  does not open on a phone need a person: five reviewers found 30 problems on each of five websites, and the engine finds 12 of these 150 and names a part of 9 more (the old one 5 and 7).
  What to look at by hand: [`CHECK-BY-HAND.md`](CHECK-BY-HAND.md).
