// Builds dist/bayyen-browser.js (paste into DevTools or inject) and dist/bookmarklet.txt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const strip = (s) => s.replace(/^import .*$/gm, '').replace(/^export \{.*\} from .*$/gm, '').replace(/^export (const|function|async function) /gm, '$1 ');
const parts = ['decode', 'phone', 'facts', 'scoring', 'turns'].map((f) => strip(readFileSync(`src/${f}.js`, 'utf8'))).join('\n'); // what engine.js imports besides geo.js
const geo = strip(readFileSync('src/geo.js', 'utf8'));
const engine = strip(readFileSync('src/engine.js', 'utf8'));
const report = strip(readFileSync('src/report.js', 'utf8'));
const runner = readFileSync('src/browser-runner.js', 'utf8');
const ver = (engine.match(/VERSION = '([^']+)'/) || [])[1] || '';
mkdirSync('dist', { recursive: true });
const bundle = `/* SEO MENA Engine v${ver} — browser build */\n(function () {\n${geo}\n${parts}\n${engine}\n${report}\n${runner}\n})();\n`;
writeFileSync('dist/seomena-browser.js', bundle); writeFileSync('dist/bayyen-browser.js', bundle); // old name kept for saved skills
let min = bundle;
try { const esbuild = await import('esbuild'); min = (await esbuild.transform(bundle, { minify: true, target: 'es2020', charset: 'utf8' })).code; } catch (e) { console.warn('esbuild not available — bookmarklet not minified'); }
writeFileSync('dist/seomena-browser.min.js', min); writeFileSync('dist/bayyen-browser.min.js', min);
writeFileSync('dist/bookmarklet.txt', 'javascript:' + encodeURIComponent(min + ';BayyenRun({maxPages:30});void 0'));
console.log('dist/seomena-browser.js', bundle.length, 'bytes · min', min.length, 'bytes');
// Core build for Claude: engine without rule texts (rebuilt later from RULES + vars) + compact export runner.
let core = engine.replace(/^(\s+\w+: \['\w+', '\w+', '\w+', \d), .*\],$/gm, "$1, '', '', '', ''],").replace(/'[^'\n]*[؀-ۿ][^'\n]*'/g, "''");
const geoCore = geo.replace(/^\s{4}\w+: \['.*\],$/gm, (l) => l.replace(/'[^'\n]*[؀-ۿ][^'\n]*'/g, "''"));
core = `(function () {\n${geoCore}\n${parts}\n${core}\n${readFileSync('src/core-runner.js', 'utf8')}\n})();\n`;
try { const esbuild = await import('esbuild'); core = (await esbuild.transform(core, { minify: true, target: 'es2020', charset: 'utf8' })).code; } catch (e) {}
writeFileSync('dist/seomena-core.min.js', core); writeFileSync('dist/bayyen-core.min.js', core);
console.log('dist/seomena-core.min.js', core.length, 'bytes');
