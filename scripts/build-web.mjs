// build-web.mjs
// Generate web/index.html: a single self-contained karaoke search page with the
// full catalog embedded (works when double-clicked OR hosted, no server needed).
//
// Run:  node scripts/build-web.mjs   (after export-songlist.mjs)

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { standardize, fold, CHAR_MAP } from "./normalize.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA = join(__dirname, "..", "data", "songlist.json");
// Output to /docs so GitHub Pages can serve it directly (Pages source = main /docs).
const OUT = join(__dirname, "..", "docs", "index.html");

const rows = JSON.parse(readFileSync(DATA, "utf8"));
// Standardize names and group rows into unique songs (see normalize.mjs).
const { groups } = standardize(rows);
const songs = groups.filter((g) => !g.placeholder);
// Compact form per song: [artist, title, extra search words, [numbers newest-first], [notes] | 0]
const compact = songs.map((g) => {
  const notes = g.versions.map((v) => v[1]);
  return [g.artist, g.title, g.extra, g.versions.map((v) => v[0]), notes.some(Boolean) ? notes : 0];
});
const blank = groups.filter((g) => g.placeholder).map((g) => g.versions[0][0]);
// Escape "<" so a stray "</script>" inside any title can't break the data block.
const dataJson = JSON.stringify(compact).replace(/</g, "\\u003c");
const blankJson = JSON.stringify(blank);
const pageJs = readFileSync(join(__dirname, "page.js"), "utf8");
if (pageJs.includes("</script")) throw new Error("page.js must not contain a closing script tag");
const foldJs = "var CHAR_MAP = " + JSON.stringify(CHAR_MAP) + ";\n" + fold.toString();

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Wang Chung's — Karaoke Song Search</title>
<style>
  :root {
    --bg: #0a0a0b;
    --panel: #141416;
    --panel-2: #1c1c20;
    --line: #2a2a30;
    --text: #f4f4f5;
    --muted: #8a8a95;
    --gold: #e8b04b;
    --gold-dim: #b98a2f;
    --radius: 12px;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    background: var(--bg);
    color: var(--text);
    font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  .wrap { max-width: 780px; margin: 0 auto; padding: 28px 18px 80px; }
  header { text-align: center; margin-bottom: 22px; }
  .brand { font-size: 13px; letter-spacing: .22em; text-transform: uppercase; color: var(--gold); font-weight: 700; }
  h1 { font-size: 26px; margin: 6px 0 2px; font-weight: 800; letter-spacing: -.01em; }
  .sub { color: var(--muted); font-size: 13.5px; margin: 0; }
  .searchbar {
    position: sticky; top: 0; z-index: 5;
    background: linear-gradient(var(--bg) 70%, rgba(10,10,11,0));
    padding: 14px 0 12px;
  }
  .field {
    display: flex; align-items: center; gap: 10px;
    background: var(--panel); border: 1px solid var(--line);
    border-radius: var(--radius); padding: 0 14px;
    transition: border-color .15s, box-shadow .15s;
  }
  .field:focus-within { border-color: var(--gold-dim); box-shadow: 0 0 0 3px rgba(232,176,75,.12); }
  .field svg { flex: none; opacity: .55; }
  #q {
    flex: 1; background: transparent; border: 0; outline: 0;
    color: var(--text); font-size: 17px; padding: 15px 0;
  }
  #q::placeholder { color: var(--muted); }
  .clear {
    border: 0; background: var(--panel-2); color: var(--muted);
    width: 26px; height: 26px; border-radius: 50%; cursor: pointer;
    font-size: 16px; line-height: 1; display: none;
  }
  .clear:hover { color: var(--text); }
  .meta { color: var(--muted); font-size: 13px; margin: 4px 2px 12px; min-height: 18px; }
  .meta b { color: var(--gold); font-weight: 700; }
  ul#results { list-style: none; margin: 0; padding: 0; }
  li.row {
    display: grid; grid-template-columns: 64px 1fr; gap: 4px 14px;
    align-items: baseline; padding: 12px 14px; border: 1px solid var(--line);
    border-radius: 10px; margin-bottom: 8px; background: var(--panel);
  }
  li.row .num {
    grid-row: 1 / span 2; align-self: center;
    font-variant-numeric: tabular-nums; font-weight: 700; font-size: 13px;
    color: var(--gold); background: var(--panel-2); border-radius: 8px;
    padding: 8px 6px; text-align: center;
  }
  li.row .artist { font-weight: 700; font-size: 15.5px; }
  li.row .title { color: #cfcfd6; font-size: 14.5px; }
  li.row .note, .vnote { color: var(--muted); font-size: 12.5px; }
  li.row.multi { padding-bottom: 8px; }
  button.ver {
    grid-column: 2; justify-self: start; margin-top: 4px;
    background: transparent; border: 1px solid var(--line); border-radius: 999px;
    color: var(--muted); font-size: 12px; padding: 4px 10px; cursor: pointer;
    display: inline-flex; gap: 8px; align-items: center;
  }
  button.ver:hover, button.ver[aria-expanded="true"] { border-color: var(--gold-dim); color: var(--text); }
  button.ver .chev { color: var(--gold); }
  ul.vers { grid-column: 1 / -1; list-style: none; margin: 8px 0 2px; padding: 8px 0 0; border-top: 1px dashed var(--line); }
  ul.vers li { display: grid; grid-template-columns: 64px 1fr; gap: 14px; align-items: baseline; padding: 4px 0; }
  ul.vers .vnum { font-variant-numeric: tabular-nums; font-weight: 700; font-size: 13px; color: var(--gold-dim); text-align: center; }
  ul.vers li:first-child .vnum { color: var(--gold); }
  ul.vers li.hit { background: rgba(232,176,75,.10); border-radius: 6px; }
  mark { background: rgba(232,176,75,.28); color: #fff; border-radius: 3px; padding: 0 1px; }
  .empty { text-align: center; color: var(--muted); padding: 46px 20px; }
  .empty .big { font-size: 40px; margin-bottom: 8px; }
  .more { text-align: center; color: var(--muted); font-size: 13px; padding: 14px 0 4px; }
  footer { text-align: center; color: var(--muted); font-size: 12px; margin-top: 34px; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="brand">Wang Chung's Karaoke</div>
    <h1>Song Search</h1>
    <p class="sub">Search by artist, song title, or song number. The number shown is the newest version.</p>
  </header>

  <div class="searchbar">
    <div class="field">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>
      <input id="q" type="search" autocomplete="off" autocapitalize="off" spellcheck="false"
             placeholder="Try &quot;journey&quot;, &quot;sweet caroline&quot;, or a number" />
      <button class="clear" id="clear" aria-label="Clear">×</button>
    </div>
  </div>

  <div class="meta" id="meta"></div>
  <ul id="results"></ul>
  <div class="more" id="more"></div>

  <footer>Prototype · <span id="count"></span> songs · <span id="count2"></span> catalog numbers · data exported from wangchungs.com ${new Date().toLocaleDateString("en-CA")}</footer>
</div>

<script id="data" type="application/json">${dataJson}</script>
<script id="blank" type="application/json">${blankJson}</script>
<script>
${foldJs}
${pageJs}
</script>
</body>
</html>
`;

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, html);
const kb = Math.round(Buffer.byteLength(html) / 1024);
console.log(`Wrote ${OUT} (${kb} KB, ${songs.length} songs / ${rows.length} catalog rows embedded)`);
