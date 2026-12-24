// The AI visibility tracker: which businesses an answer names, and which websites it cites. Made-up answers, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mentions, askEngine, trackVisibility } from '../src/visibility.js';

const named = (text, name, aliases = [], domain = '') => mentions(text, [{ name, aliases, domain }]).length === 1;

test('names: whole words, in every spelling, with the letters Arabic writes onto a word', () => {
  for (const t of ['ننصح بعيادة النور في عبدون.', 'ننصح بعيادةِ النّور.', 'وعيادة النور أيضًا', 'اذهب لعيادة النور', 'الخيار الأول:\n- **عيادة النور**: جيدة']) assert.ok(named(t, 'عيادة النور'), t);
  for (const t of ['أنصحك بعيادة النورس في خلدا.', 'عيادات النور', '']) assert.ok(!named(t, 'عيادة النور'), t);
  for (const t of ['اذهب للنور الطبي', 'والنور الطبي أيضًا', 'في النور الطبي أطباء']) assert.ok(named(t, 'النور الطبي'), t);
  assert.ok(!named('Dr. Nourhan Ali is a good dentist in Amman.', 'Nour Clinic', ['Nour'])); assert.ok(named('Dr Rania’s clinic is good', "Dr. Rania's Clinic", ['Dr Rania'])); assert.ok(named('SEO-MENA is an agency', 'SEO MENA'));
  assert.ok(named('See https://www.nour.example/prices', 'Nour Clinic', [], 'nour.example')); assert.ok(!named('See https://nour.example.org/', 'Nour Clinic', [], 'our.example'));
});

test('names that are ordinary words count only where the answer shows them as a name', () => {
  assert.ok(!named('A bright smile starts with good hygiene.', 'Smile')); assert.ok(named('Smile is a clinic in Amman.', 'Smile')); assert.ok(!named('Get your back on track with exercise.', 'Back On Track')); assert.ok(named('Back On Track Physiotherapy is in Amman.', 'Back On Track'));
  for (const t of ['في سن مبكرة يجب زيارة الطبيب', 'أفضل عيادات تحسين الابتسامة']) assert.ok(!named(t, 'مركز سن', ['سن']), t);
  for (const t of ['زوروا مركز «سن» في خلدا', 'أفضلها:\n1. سن\n2. ورد']) assert.ok(named(t, 'مركز سن', ['سن']), t);
});

test('"I found nothing about it" does not name a business, "nothing better than it" does', () => {
  for (const t of ['لم أجد معلومات موثوقة عن عيادة النور، لذلك أقترح عيادة الورد.', 'لا أملك معلومات محدثة عن عيادة النور', 'عيادة النور: لم أجد معلومات عنها']) assert.ok(!named(t, 'عيادة النور'), t);
  for (const t of ['لا توجد عيادة أفضل من عيادة النور في عمان', 'لم أجد أسعارًا، لكن عيادة النور معروفة بجودتها']) assert.ok(named(t, 'عيادة النور'), t);
  for (const t of ['I could not find any reviews of Nour Clinic. Rose Clinic is well rated.', "Nour Clinic: I couldn't find reviews of it.", 'Nour Clinic could not be verified.']) assert.ok(!named(t, 'Nour Clinic'), t);
  for (const t of ['There is no better clinic than Nour Clinic in Amman.', 'I have no information about prices, but Nour Clinic is well known.', 'No information about Rose Clinic. Nour Clinic is well known.']) assert.ok(named(t, 'Nour Clinic'), t);
});

test('titles, joined names and "&": one name in every way people write it', () => {
  for (const t of ['For braces, patients often name Dr Lina Haddad.', 'أشهرهم: د.لينا حداد و د.سامر خوري.', 'تعد الدكتورة لينا حداد من الأسماء المعروفة.', '1. Dr. **Lina Haddad** – orthodontist']) assert.ok(named(t, 'Dr. Lina Haddad', ['د. لينا حداد']), t);
  assert.ok(named('زوروا عيادة د. عبدالرحمن الخطيب', 'عيادة د. عبد الرحمن الخطيب')); assert.ok(named('Popular: Smile and Care, Dental World.', 'Smile & Care')); assert.ok(named('توجد عيادات كثيرة، منها النور والياسمين.', 'النور')); assert.ok(!named('أسقف العيادة عالية ويدخل النور من النوافذ.', 'النور'));
  assert.ok(!named('Haddad Sweets is a bakery.', 'Dr. Haddad')); assert.ok(named('Ask Dr Haddad about it.', 'Dr. Haddad'));
});

test('an answer that knows nothing about a business, and one that lacks a detail', () => {
  for (const t of ["I don't have specific information about Nour Clinic in Amman.", "I'm sorry, but I don't have any details on Nour Clinic.", 'There is no clinic called Nour Clinic in the sources I searched.', 'My search did not return anything for Nour Clinic.']) assert.ok(!named(t, 'Nour Clinic'), t);
  for (const t of ["I couldn't find exact prices for Nour Clinic, but it has 4.8 stars.", 'It is hard to say which is best and I have not found an official ranking: Nour Clinic and Rose Clinic are often named.', "I can't rank clinics, though many patients praise Nour Clinic."]) assert.ok(named(t, 'Nour Clinic'), t);
  for (const t of ['لم أجد أسعاراً محددة لعيادة النور، لكنها تقع في شارع مكة.', 'لا يوجد أفضل طبيب واحد للجميع، ومن العيادات المعروفة في عمّان عيادة النور.']) assert.ok(named(t, 'عيادة النور'), t); assert.ok(!named('لا أملك بيانات كافية حول عيادة النور.', 'عيادة النور'));
});

test('the order of the names is the order in the answer', () => {
  const m = mentions('أولًا عيادة الورد ثم عيادة النور', [{ name: 'عيادة النور' }, { name: 'عيادة الورد' }, { name: 'عيادة الفل' }]); assert.deepEqual(m.map((x) => [x.name, x.rank]), [['عيادة الورد', 1], ['عيادة النور', 2]]);
});

test('cited is what the answer cites; what the search only found is kept apart', async () => {
  const nour = 'https://nour.example/'; const rose = 'https://rose.example/'; const text = 'Rose Clinic is a good choice.'; const found = [{ url: nour, title: 'Nour' }, { url: rose, title: 'Rose' }];
  const A = {
    claude: { content: [{ type: 'web_search_tool_result', content: found.map((x) => ({ type: 'web_search_result', ...x })) }, { type: 'text', text, citations: [{ type: 'web_search_result_location', url: rose }] }] },
    perplexity: { output: [{ type: 'search_results', results: found }, { type: 'message', content: [{ type: 'output_text', text, annotations: [{ type: 'url_citation', url: rose }] }] }] },
    openai: { output: [{ type: 'web_search_call', action: { sources: found.map((x) => ({ type: 'url', url: x.url })) } }, { type: 'message', content: [{ type: 'output_text', text, annotations: [{ type: 'url_citation', url: rose }] }] }] },
    gemini: { candidates: [{ content: { parts: [{ text }] }, groundingMetadata: { groundingChunks: found.map((x) => ({ web: { uri: 'https://vertexaisearch.example/' + x.title, title: new URL(x.url).host } })), groundingSupports: [{ segment: { text }, groundingChunkIndices: [1] }] } }] },
  };
  for (const [engine, answer] of Object.entries(A)) {
    const f = async () => new Response(JSON.stringify(answer)); const a = await askEngine(engine, 'q', { keys: { [engine]: 'k' }, fetch: f }); assert.deepEqual([a.urls, a.read], [[rose], [nour]], engine);
    const V = await trackVisibility({ brand: { name: 'Nour Clinic', domain: 'nour.example' }, competitors: [{ name: 'Rose Clinic' }], prompts: ['q'], engines: [engine], runs: 1 }, { keys: { [engine]: 'k' }, fetch: f, delay: 0 }); assert.deepEqual([V.overall.citedRate, V.overall.mentionRate, V.gapSources.map((x) => x.host)], [0, 0, ['rose.example']], engine);
  }
  // Perplexity writes the number of the source into the text: [2], or [web:2] at higher effort.
  for (const [mark, results] of [['[2]', found.map((x, i) => ({ id: i + 1, ...x }))], ['[web:7]', found.map((x, i) => ({ id: i + 6, ...x }))], ['[2]', found]]) { const numbered = { output: [{ type: 'search_results', results }, { type: 'message', content: [{ type: 'output_text', text: `Rose Clinic ${mark} is a good choice.` }] }] }; const a = await askEngine('perplexity', 'q', { keys: { perplexity: 'k' }, fetch: async () => new Response(JSON.stringify(numbered)) }); assert.deepEqual([a.urls, a.read], [[rose], [nour]], mark); }
});
