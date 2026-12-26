# Phase 4: before and after (25 and 26 December 2026)

The same measurements as in Phase 1, once with the old app (0.6.0, engine 2.1) and once with the new one (0.7.0, engine 2.2), plus clinics
the new engine had never seen. On 26 December the finished work was gone through once more: speed was measured for the first time, nine things
were corrected (section 3), and the false findings were counted again on 27 more clinics that nobody had looked at. Every number has a date and a source. "Not measured" means that nobody measured it. No clinic is named here,
because this folder is public.

## 1. Before and after

| # | What | Before (0.6.0) | After (0.7.0) | Better? |
| --- | --- | --- | --- | --- |
| 1 | False findings, 24 clinics the engine was repaired with | 50 of 147 = 34% (27% to 42%) | 25 December: 1 of 146 = 1% (0% to 4%). 26 December, finished engine, six of them read again live and with speed: 2 of 115 = 2% (0% to 6%) | yes |
| 2 | False findings, clinics it had never seen | 25 December, 4 clinics: 18 of 58 = 31% (21% to 44%). 26 December, 17 more clinics: 12 of 55 = 22% (13% to 34%) | 25 December, the same 4 clinics: 0 of 38 = 0% (0% to 9%). **26 December, finished engine, 27 more clinics: 5 of 145 = 3.4% (1.5% to 7.8%)**, and 5 lines could not be judged | yes. This is the honest number: nothing was repaired with these websites. It is under 5%, but with 145 lines the true rate can lie anywhere from 1.5% to 7.8%. The five false ones are small lines (three low, two notes). They were repaired after the count; that repair is not measured on new clinics (section 5) |
| 3 | Real problems found, 5 clinics the engine was repaired with | 5 of 150, 7 more in part | 12 of 150, 9 more in part | yes, a little. 54 of the 150 need a person's eye and 19 a browser; of the 77 that stand in the code it finds 12 and names a part of 9 |
| 4 | Real problems found, 4 clinics set aside before the first repair | 2 of 111, 5 more in part | 3 of 111, 9 more in part | **no.** One more is found and four more are named in part, of 111. 29 of them need a person's eye and 21 a browser; of the 61 that stand in the code it finds 3 and names a part of 7. The gain of line 3 stays on the websites the engine was built with |
| 5 | Keyword verdicts on 40 real searches | GO 40 times, winnability 3.5 to 4.5 whoever ranks | 20 GO, 20 MAYBE, winnability 0 to 5 | yes |
| 6 | Pages from Google's first results that the Content editor reads as almost empty although they have 150 words or more | 33 of 144 | 0 of 144 | yes |
| 7 | Content Score and the place on Google (rho, 1 = goes together, 0 = nothing) | -0.27 (-0.56 to 0.03), only 12 searches could be compared | -0.04 (-0.23 to 0.15), 27 searches | **no.** The score goes with nothing. It stays a list of what a page lacks |
| 8 | The 16-point checklist and the place on Google | -0.27 (-0.50 to -0.04) | -0.17 (-0.33 to -0.01), 23 searches | **no.** It has not been part of the score since 0.7.0, and this is the reason to leave it out |
| 9 | Weights of the Content Score | today's | today's. Others, found on 17 searches, did 0.25 better on the 10 set aside (-0.03 to 0.57). Weights found the same way on 200 other splits of the 27 searches do 0.05 better on average (-0.05 to 0.16) | **no.** That can be chance, so the old weights stay. It does not show that they are good ones: the sample is too small to tell |
| 10 | Audit score and the best place on Google (rho) | 0.03 (-0.36 to 0.43), 28 clinic websites from Google's first pages, read on 25 December | 0.05 (-0.43 to 0.50), 22 websites with a score, read on 26 December (26 could be read; 4 of them are built by JavaScript and get no score) | **no, before or after.** The audit score does not go with the place on Google, and 22 websites are too few to show a link if there were one |
| 11 | Google's map results for the main searches | "Google showed no map box", for every search: the answer of the search service holds none any more | The first three places, from the address that still sends them (3 real answers on 26 December, 10 places each, 1 free search each); an answer without places is "not measured". The same search with and without the centre of Amman as the place: 6 of 10 places the same, none of the first three; with the place set, the first two stand within 100 m of it. So not standing among the first three is noted, no longer called a problem | yes |
| 12 | Speed (Google's PageSpeed test for a phone) | not measured | measured on 42 clinic websites, 26 December. The main content needs more than 2.5 s on 32 of them and more than 4 s on 23. Google has data of real visitors for 14, and 8 of these are over 2.5 s. 17 home pages weigh more than 5,000 KiB (the middle one 3.7 MB, the two heaviest 62 and 70 MB). The first test brought an answer 86 of 89 times | yes: it is measured now. One test is not exact: of 23 home pages measured twice in one night, one showed 3.6 s and then 1.6 s, and the layout shift changed sides of Google's limit on two. The weight was the same within 1.2% |
| 13 | On Windows: tests and installer | not run | 26 December, 05:55, commit de7b7e1 (only documents changed after it): 197 engine tests, 184 tests of the app, the screens (187 checks) and the collector (31) pass. The installer is built and the built app passes the 187 checks too | yes |
| 14 | Real clicks (Search Console) | not measured | not measured: needs the sign-in | |
| 15 | AI visibility, 10 questions, 7 times | not measured | not measured: paid ($2.66 to $9.29), not approved | |

**What these numbers do not say.** 40 searches in one country on one day are too few to prove that a score predicts a place on Google, and ours
does not even go with it. The score counts what is wrong on a website. Google's own page about local results names relevance, distance and
prominence.

## 2. Who stands on Google's first page (40 searches for clinics in Amman)

Serper, Jordan, 25 December 2026, 329 places. Kinds of websites sorted by rules and looked through by hand.

| Who | All places | Places 1 to 3 | In 28 Arabic searches | In 12 English searches |
| --- | --- | --- | --- | --- |
| Directories and booking portals (Vezeeta 41, Tebcan 40, Rofancare 21) | 44% | 56% | 45% | 41% |
| Websites of clinics | 23% | 18% | 16% | 40% |
| Facebook and Instagram | 22% | 21% | 28% | 9% |
| Hospitals | 5% | 4% | 3% | 9% |
| Reference, universities, societies | 5% | 2% | 7% | 0% |

- On 9 of the 40 searches no clinic website stands on the first page, on 15 one stands among the first three.
- In the three searches about prices clinic websites hold 11 of 27 places.
- In the Arabic searches 31 of the 32 clinic pages that could be read are in Arabic (the other one is mixed). In the English ones all 38 are in
  English. Seven more could not be saved or hold no text without JavaScript.
- 64 of 74 clinic pages name the city, a part of it or the country in their title. The other ten stand at place 3 to 9.
- With the location set to Amman five repeated searches showed mostly the same websites (30 of 35).

What the app does with it: winnability counts the places that a small business could take; a missing Arabic version is a high finding now
(it was medium); a missing city in the title stays a low one.

## 3. Found in Phase 4 and repaired

The last nine lines come from 26 December, when the finished work was gone through once more and speed was measured for the first time.

| What | How it was found | What it did |
| --- | --- | --- |
| The Content editor lost the text of page builders (boxes named "widget"), of pages inside one form and of plain divs | 144 saved pages from the first results | Pages of competitors were left out of the guidelines, and your own page looked empty |
| Winnability from the difficulty of the top 10 still said GO 40 times | the 40 real answers | A GO that means nothing |
| The search service sends no map box, no "People also ask" and no related searches any more | 45 real answers, none holds one | "Google showed no map box" would have stood in reports. The Top 10 check now says "not sent" |
| The rule for new weights would have taken a difference of 0.02, and later a win on one lucky split (gone again after the next small repair of the page reader) | the first and the third real calibration | New weights now have to be better beyond chance, on the searches set aside and on 200 other splits |
| On a website with more than 40 pages the check followed the order of the sitemap: next to nothing of the second language, or 28 articles and no service page | comparing the pages it had read with the problems people found on the four unseen clinics; 17 of 28 clinics have more than 40 pages, on 6 of them a language was missing | Real problems stayed unseen. Languages and kinds of pages take turns now |
| Pages that are almost empty were only "short pages", a note without points | the only two problems that the reviewers of the unseen clinics called blocking | Now a finding of its own. It names 3 pages on 28 websites, and all three are empty in a browser too |
| 54 more mistakes, from a tester who tried to break the repairs, three times: the opening of a page or the answers of a FAQ were not read, menus in plain boxes and the foot of small websites were; photo galleries went with the menus; words were torn or joined; Amazon, Booking and brands counted as places a small shop can take; a client's website was not found with ar. in front; a doctor with a page in a directory was "found" in 14 of the 40 searches; an AI answer that names facebook.com counted for every client with a page there | his own inputs, 144 saved pages and 40 saved searches | What happens on real pages is repaired and has a test. A few rare inputs of his own stay as they are |
| The number of a real Facebook page and the numbers of two doctors in a directory stood in a test | a check of every commit against the collected data, on 26 December, before the first push | They would have been published with the branch. Taken out of the test and out of the commits; `research/privacy.mjs` repeats the check before every push |
| "Not among the first three places on Google's map" was marked as something to fix | the first three real answers of the list of places, 26 December | The list follows the place of the searcher, and the search names none. A clinic far from the point Google assumes would have been told to fix something that is not broken. Now a note |
| A page was called slow after one reading | the pages of one clinic answered in 0.1 s on 25 December and in 2.2 s on 26 December: the second time its cache was empty, and the engine asks four pages at once | "Pages answer slowly" stood under a server that is quick. Slow pages are now asked a second time, one after the other. The finding stays only if they are slow again, and it shows both times |
| A home page of 60 or 70 MB was only "main content loads slowly", with the advice to compress the main picture | the first speed data, 25 December: 7 of 23 home pages weigh more than 5,000 KiB, two of them more than 60 MB (videos that load by themselves) | The owner would have compressed a picture and changed nothing. New finding with the weight in MB (low, because Google ties no ranking to the weight itself). On such a page the advice for the slow main content starts with the weight |
| Every untranslated Arabic copy of a page counted as a second page with the same title | a report named 35 pages with the same title where a person sees 2 | One cause was told twice and took points twice. Pages already named as "not translated" are left out of the same titles and descriptions |
| Google's speed test gave no answer for the heaviest home page, on two days | the logs of 25 and 26 December | "Speed not measured" for the page that needs it most. The test is asked once more, and the second try answered |
| One lab run decided at Google's limit | the same 7 home pages measured on two days: the main content up to 22% apart, one page 2.85 s and then 2.28 s | A finding that comes and goes with the run. Without data of real visitors the main content is told from 3.0 s and the blocking time over 600 ms. Where Google has data of real visitors, they decide at Google's own limits, as before |
| An image without width and height in its tag was "can cause layout shift", although the page's own style block gives it a fixed place | one of the two false findings of the check of 26 December | Repaired: such an image keeps its place and is not counted |
| The day of the check on a report was the day in London | a report made after midnight in Amman carried the day before | The report shows the day on the computer's own calendar |
| The privacy check called two directories "websites of clinics" | its first run over all commits | Nothing private was there. The check now knows the directories that the engine itself names |

## 4. How it was measured

- **Clinics never seen:** five clinics were drawn by lot and set aside before the first repair; nobody opened them until the engine was finished. They were recorded on 25 December and both engines read the same recording. One of them could not be read: a filter of the internet provider blocks it.
- **False findings:** every statement of both engines was mixed and judged by checkers who did not know which engine spoke, on the live page and
  the saved code (the guide is the same as in Phase 2). Intervals are 95% (Wilson).
- **Real problems:** one reviewer for each website wrote down up to 30 problems without any tool; another one compared both lists of findings,
  again without names.
- **26 December, clinics the engine knows:** six of the 24 clinics were read again live, with speed, by the engine with the corrections of that day. All 121 statements of 50 rules went to three checkers with the live website, the saved code and Google's own speed test: 113 true, 2 false, 6 could not be judged (each time the line about our own 16-point checklist, which names no fact). One statement was left out: "pages answer slowly" on one website, from a reading made before slow pages were asked a second time. Of the two false ones the image rule is repaired (section 3). The other stays as it is: a piece of code in square brackets stands in the page, but another block lies over it and no visitor sees it.
- **26 December, clinics never seen:** 27 clinic websites from Google's first pages. The collector had saved their pages on 25 December for line 10, but nobody had looked at a finding of theirs and no rule was repaired with them; of their speed numbers only totals were read. The finished engine read all 27 live (26 December, 04:19 to 06:53 Amman time), 447 findings of 65 rules. 150 were drawn, two of every rule first and the rest by lot, and mixed with 56 findings of the old engine on 17 of the same websites (pages of 25 December; ten websites had no complete recording from that day). 198 different statements went to five checkers who did not know which engine spoke. No rule was changed after this reading until the verdicts were in: the count describes the engine of commit de7b7e1 (the installer of 26 December, 05:55). The five false lines were repaired after that (section 5). Result: 176 true, 16 false, 6 not judged; 5 of the false ones belong to the finished engine, 12 to the old one (one line was said by both). Counted by how often each rule fires on the 27 websites, the finished engine is at 2.0% and the old one at 19.8%. On 9 of the 27 websites a few requests failed for a moment and worked when they were asked again; such a website was read three times, and its findings about broken links and failing pages were left out of the count, because our own connection may have caused them. "Pages answer slowly" was left out on 3 websites for the same reason.
- **Lines about speed** were judged with Google's own speed test, run again by the checker: the side of Google's limit decides, not the number, and a second run before a line is called false. "Pages answer slowly" was judged by the server time in three such tests, not by the engine's own times.
- **Real problems, again (26 December):** six of the nine websites were read again live by the finished engine, and its findings were compared once more with the problems the reviewers had written down, beside the findings of the old engine and without saying which list is which (171 problems). The numbers of lines 3 and 4 come from this second comparison and, for the three websites that were not read again, from the first one. The second comparison gave the lines of the old engine the same verdict as the first for 161 of the 171 problems, so one or two found more or less is the comparison, not the engine. One finding is not counted for the finished engine: "pages answer slowly" on one website, which a reviewer had written down as a small problem (pages outside the server's cache take two seconds). It came from a reading before slow pages were asked a second time, and the engine cannot tell an empty cache from the load of its own four requests at once.
- **Google:** 48 of the 2,500 free searches (40 first pages, 5 repeats with the location Amman, 3 lists of places). Results saved as they came.
- Not reachable from the laptop: Vezeeta and Tebcan refuse programs (HTTP 403), so 81 of the 329 places could not be compared by content; social
  networks are not opened at all; one of the five clinics set aside is blocked by a filter of the internet provider.

## 5. What is still wrong

**The five false findings of the last check** (26 December, 27 clinics the engine had never seen). Each stood on one website. None was a medium,
high or critical finding. The 3.4% of line 2 is the engine before these repairs (commit de7b7e1, the installer of 26 December, 05:55).
All five were repaired on the same day, after the count. The repaired engine was **not measured again on new clinics**: a replay of the 64 readings
of 26 December shows only that these lines change and nothing else does (plus the same counters on one more website, hidden in the same way).

| The engine said | What is true | Why | Repaired so |
| --- | --- | --- | --- |
| "Pages in the sitemap that no page we read links to (1)", low | three such pages | two of them are long pages on a website with a list of articles, and the engine leaves such pages out because the list may lead to them | the line says "at least 1" whenever pages were left out. A page's link to itself no longer counts as a link to it |
| "Internal links that pass through redirects (32)", low | 37 on the pages that were read, 45 on the whole website | links that only lack the last slash are left out, at most 40 pages are read, and the line said neither | the line always says "at least" |
| "Figures that only a script fills in (30, 50, 100)", low | the block with these counters is switched off on every device, so no visitor sees it | the engine reads the code, and the counters stand in the code | a block that the page builder hides on desktop, tablet and phone is left out |
| "No click-to-call phone link", a note | on a phone the numbers can be tapped | the website builder sends a phone another page than the one the engine reads | on such a website the note says "in the page a computer gets" and asks to try it on a phone |
| "Many different phone numbers on the site (8)", a note | five written out in full on the whole website, three of them samples of a table; the pages that were read hold one real number | three sample numbers of a table (one digit seven times in a row) and the visible ends of four numbers hidden behind stars were counted | both kinds are left out |

**Also still so:**

- One speed test is not exact (line 12). In the last check the old engine's line "Heavy JavaScript slows taps and clicks (TBT 961 ms)" was false: eight more
  tests of the same page gave 120 to 620 ms. The finished engine also tells such a line from one test (over 600 ms; main content from 3.0 s; layout shift
  over 0.1). Until the engine asks the test twice by itself, run it once more by hand before a line about speed goes out ([`../docs/CHECK-BY-HAND.md`](../docs/CHECK-BY-HAND.md)).
- The line "Pages below 0.70 on our 16-point content checklist" names no fact. Checkers could not judge it (5 of 150 in the last check, 6 of 121 on the known clinics). It is a note without points.
- A piece of leftover code that another block covers is still told (one of the two false findings on the known clinics, 26 December).
- Pages that are slow only while they are not in the server's cache are not told any more (section 4, real problems).
- On 12 of the 29 websites of the last reading a few requests got no answer the first time (mostly a time-out on a link or a picture) and worked a moment later. The app writes "could not check" for such an address and blames nobody.
- Real problems found: no gain on clinics the engine was not built with (line 4). Most of what a careful person finds needs a person.
- The audit score and the Content Score do not go with the place on Google (lines 7 and 10).
- Not measured: real clicks (Search Console needs the sign-in) and AI visibility (paid, not approved).
