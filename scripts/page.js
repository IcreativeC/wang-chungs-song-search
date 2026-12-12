// page.js — the search page's browser code. build-web.mjs inlines this file into docs/index.html
// after the data block and after fold() (copied from normalize.mjs so search and grouping agree).
//
// SONGS: one entry per unique song, newest catalog number first:
//   [artist, title, extraSearchWords, [numbers newest-first], [note per number] | 0]
// BLANK: catalog numbers that exist with no song info on file (only shown on a number search).
(function () {
  var SONGS = JSON.parse(document.getElementById("data").textContent);
  var BLANK = JSON.parse(document.getElementById("blank").textContent);
  var LIMIT = 200;

  var FA = [], FT = [], HAY = [], TOTAL_NUMBERS = BLANK.length;
  for (var i = 0; i < SONGS.length; i++) {
    var s = SONGS[i];
    FA.push(fold(s[0]));
    FT.push(fold(s[1]));
    HAY.push(FA[i] + " " + FT[i] + " " + s[2] + " " + (s[4] ? fold(s[4].join(" ")) : "") + " " + s[3].join(" "));
    TOTAL_NUMBERS += s[3].length;
  }
  var BLANKSET = {};
  for (var b = 0; b < BLANK.length; b++) BLANKSET[BLANK[b]] = 1;

  var qEl = document.getElementById("q");
  var clearEl = document.getElementById("clear");
  var metaEl = document.getElementById("meta");
  var resEl = document.getElementById("results");
  var moreEl = document.getElementById("more");
  document.getElementById("count").textContent = SONGS.length.toLocaleString();
  document.getElementById("count2").textContent = TOTAL_NUMBERS.toLocaleString();

  function score(i, q, tokens) {
    var artist = FA[i], title = FT[i], nums = SONGS[i][3], sc = 0;
    if (artist === q || title === q) sc += 1000;
    if (nums.indexOf(q) >= 0) sc += 2000;
    if ((artist + " " + title) === q || (title + " " + artist) === q) sc += 1500;
    if (artist.indexOf(q) === 0) sc += 400;
    if (title.indexOf(q) === 0) sc += 380;
    if ((" " + artist).indexOf(" " + q) >= 0) sc += 120;
    if ((" " + title).indexOf(" " + q) >= 0) sc += 110;
    var hay = " " + HAY[i];
    for (var t = 0; t < tokens.length; t++) {
      if (hay.indexOf(" " + tokens[t] + " ") >= 0) sc += 30;       // whole word
      else if (hay.indexOf(" " + tokens[t]) >= 0) sc += 20;        // word start
    }
    return sc;
  }

  function esc(str) {
    return String(str).replace(/[&<>"]/g, function (c) {
      return c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&quot;";
    });
  }

  // Highlight on the displayed text while matching on the folded text ("pink" lights up "P!nk").
  function highlight(text, tokens) {
    if (!tokens.length) return esc(text);
    var folded = "", map = [];
    for (var i = 0; i < text.length; i++) {
      var ch = text[i], f;
      if (ch === "!" && i > 0 && /[A-Za-z]/.test(text[i - 1]) && /[A-Za-z]/.test(text[i + 1] || "")) f = "i";
      else if (ch === "'" || ch === "’" || ch === '"') continue;
      else { f = fold(ch); if (f === "and" && ch === "&") f = " "; if (!f) f = " "; }
      for (var k = 0; k < f.length; k++) { folded += f[k]; map.push(i); }
    }
    var ranges = [];
    for (var t = 0; t < tokens.length; t++) {
      var tk = tokens[t], from = 0, idx;
      if (!tk) continue;
      while ((idx = folded.indexOf(tk, from)) !== -1) {
        ranges.push([map[idx], map[idx + tk.length - 1] + 1]);
        from = idx + tk.length;
      }
    }
    if (!ranges.length) return esc(text);
    ranges.sort(function (a, b) { return a[0] - b[0]; });
    var merged = [ranges[0].slice()];
    for (var j = 1; j < ranges.length; j++) {
      var last = merged[merged.length - 1];
      if (ranges[j][0] <= last[1]) last[1] = Math.max(last[1], ranges[j][1]);
      else merged.push(ranges[j].slice());
    }
    var out = "", pos = 0;
    for (var m = 0; m < merged.length; m++) {
      out += esc(text.slice(pos, merged[m][0])) + "<mark>" + esc(text.slice(merged[m][0], merged[m][1])) + "</mark>";
      pos = merged[m][1];
    }
    return out + esc(text.slice(pos));
  }

  function rowHtml(i, tokens, q) {
    var s = SONGS[i], nums = s[3], notes = s[4] || [];
    var n = nums.length;
    // a search for an older version's number opens the list so that number is visible
    var open = n > 1 && q && nums.indexOf(q) > 0;
    var html = '<li class="row' + (n > 1 ? " multi" : "") + '">' +
      '<span class="num">' + highlight(nums[0], tokens) + "</span>" +
      '<span class="artist">' + highlight(s[0], tokens) + "</span>" +
      '<span class="title">' + highlight(s[1], tokens) +
      (notes[0] ? ' <span class="note">' + highlight(notes[0], tokens) + "</span>" : "") + "</span>";
    if (n > 1) {
      html += '<button class="ver" type="button" aria-expanded="' + (open ? "true" : "false") + '">' +
        '<span class="newest">newest of ' + n + " versions</span>" +
        '<span class="chev">' + (open ? "hide ▴" : "show all ▾") + "</span></button>";
      html += '<ul class="vers"' + (open ? "" : " hidden") + ">";
      for (var v = 0; v < n; v++) {
        html += '<li' + (nums[v] === q ? ' class="hit"' : "") + '><span class="vnum">' + esc(nums[v]) + "</span>" +
          '<span class="vnote">' + (v === 0 ? "newest" + (notes[0] ? " · " : "") : "") + esc(notes[v] || (v === 0 ? "" : "same song, older number")) + "</span></li>";
      }
      html += "</ul>";
    }
    return html + "</li>";
  }

  function render(hits, tokens, q, blankHit) {
    var total = hits.length;
    if (total === 0 && !blankHit) {
      metaEl.innerHTML = "";
      moreEl.textContent = "";
      resEl.innerHTML = '<div class="empty"><div class="big">🎤</div>No songs match that search.<br>Try fewer or different words.</div>';
      return;
    }
    metaEl.innerHTML = "<b>" + total.toLocaleString() + "</b> " + (total === 1 ? "song" : "songs");
    var html = "";
    if (blankHit) html += '<li class="row"><span class="num">' + esc(q) + '</span><span class="artist">Number ' + esc(q) + '</span><span class="title">This number is in the catalog with no song name on file. Ask the KJ.</span></li>';
    var shown = Math.min(total, LIMIT);
    for (var i = 0; i < shown; i++) html += rowHtml(hits[i], tokens, q);
    resEl.innerHTML = html;
    moreEl.textContent = total > shown ? "Showing top " + shown + " of " + total.toLocaleString() + ". Keep typing to narrow it down." : "";
  }

  function browse() {
    metaEl.innerHTML = "<b>" + SONGS.length.toLocaleString() + "</b> songs. Start typing to search. Newest additions:";
    var html = "";
    for (var i = 0; i < 25 && i < SONGS.length; i++) html += rowHtml(i, [], "");
    resEl.innerHTML = html;
    moreEl.textContent = "";
  }

  function search() {
    var raw = qEl.value.trim();
    clearEl.style.display = qEl.value ? "block" : "none";
    var q = fold(raw);
    if (!q) { browse(); return; }
    var tokens = q.split(" ").filter(Boolean);
    var hits = [];
    for (var i = 0; i < SONGS.length; i++) {
      var hay = HAY[i], ok = true;
      for (var t = 0; t < tokens.length; t++) {
        if (hay.indexOf(tokens[t]) === -1) { ok = false; break; }
      }
      if (ok) hits.push(i);
    }
    var sc = {};
    for (var h = 0; h < hits.length; h++) sc[hits[h]] = score(hits[h], q, tokens);
    // equal relevance keeps catalog order, which is newest number first
    hits.sort(function (a, b) { return sc[b] - sc[a] || a - b; });
    render(hits, tokens, q, /^[0-9]{5}$/.test(q) && BLANKSET[q] === 1);
  }

  resEl.addEventListener("click", function (ev) {
    var btn = ev.target.closest ? ev.target.closest("button.ver") : null;
    if (!btn) return;
    var list = btn.nextElementSibling;
    var open = list.hasAttribute("hidden");
    if (open) list.removeAttribute("hidden"); else list.setAttribute("hidden", "");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.querySelector(".chev").textContent = open ? "hide ▴" : "show all ▾";
  });

  var timer = null;
  qEl.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(search, 110);
  });
  clearEl.addEventListener("click", function () {
    qEl.value = ""; qEl.focus(); search();
  });

  // ?q=... deep link
  var m = /[?&]q=([^&]*)/.exec(location.search);
  if (m) { try { qEl.value = decodeURIComponent(m[1].replace(/\+/g, " ")); } catch (e) {} }
  search();
})();
