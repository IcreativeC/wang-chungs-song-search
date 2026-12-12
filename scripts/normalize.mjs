// normalize.mjs
// Standardize artist and song names in the catalog and group catalog rows into
// unique songs (one song, many catalog numbers = versions; newest number first).
//
// Used by build-web.mjs. Run directly to write the cleaned list:
//   node scripts/normalize.mjs   -> data/songs-grouped.json + data/songlist-clean.csv
//
// Nothing here edits the source of truth (the Wix collection); data/songlist.json
// stays the untouched export. Every rule is deterministic, so a re-export gives
// the same names again.

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = join(__dirname, "..", "data");

// ---------------------------------------------------------------- folding
// fold(): the one comparison form used everywhere (grouping, matching, search).
// "P!NK" and "Pink" fold to the same text; so do "Beyoncé"/"BEYONCE", "DON'T"/"DONT".
export const CHAR_MAP = { "ø": "o", "æ": "ae", "ß": "ss", "đ": "d", "ł": "l", "$": "s", "’": "'", "‘": "'", "`": "'", "‚": "'", "“": '"', "”": '"' };
export function fold(s) {
  let t = String(s ?? "").toLowerCase();
  t = t.replace(/[øæßđł$’‘`‚“”]/g, (c) => CHAR_MAP[c]);
  t = t.normalize("NFD").replace(/[̀-ͯ]/g, "");
  t = t.replace(/([a-z])!(?=[a-z])/g, "$1i"); // p!nk -> pink
  t = t.replace(/&/g, " and ");
  t = t.replace(/['"]/g, "");
  t = t.replace(/[^a-z0-9]+/g, " ");
  return t.trim().replace(/ +/g, " ");
}

// ---------------------------------------------------------------- casing
const SMALL = new Set(["a", "an", "the", "and", "or", "nor", "but", "of", "in", "on", "to", "for", "at", "by", "with", "from", "as", "vs", "n"]);
const UPPER_WORDS = new Set(["DJ", "MC", "II", "III", "IV", "TV", "USA", "UK", "NYC", "DMX", "TLC", "ABBA", "INXS", "UB40", "U2", "AJR", "BTS", "SZA", "MGMT", "LMFAO", "NSYNC", "REO", "ELO", "ZZ", "XTC", "LL", "EMF", "KC", "JD", "PJ", "CCR", "SWV", "LFO", "MKTO", "RBD", "YMCA", "JLS", "JVKE", "AC", "DC"]);
const isUpperSource = (s) => s === s.toUpperCase() && /[A-Z]/.test(s);

function capWord(w, i, n, isArtist) {
  if (!w) return w;
  const up = w.toUpperCase();
  const bare = up.replace(/[^A-Z0-9&]/g, "");
  if (UPPER_WORDS.has(bare) && (isArtist || /^(II|III|IV|TV|USA|UK|NYC|YMCA|DJ)$/.test(bare))) return up;
  const low = w.toLowerCase();
  if (i > 0 && i < n - 1 && SMALL.has(low)) return low;
  // capitalise the first letter and any letter after - / . ( " or an initial O' / Mc
  let out = low.replace(/(^|[-\/.("\[])([a-z])/g, (m, p, c) => p + c.toUpperCase());
  out = out.replace(/^(O'|Mc|D')([a-z])/, (m, p, c) => p + c.toUpperCase());
  out = out.replace(/^(\d+)([A-Z])/, (m, d, c) => d + c.toLowerCase()); // 1St -> 1st
  return out;
}
export function titleCase(s, isArtist) {
  const words = s.trim().split(/ +/);
  return words.map((w, i) => capWord(w, i, words.length, isArtist)).join(" ");
}

// ---------------------------------------------------------------- artists
// Official stylings that plain title-casing gets wrong. Key = folded name.
const OFFICIAL = {
  "pink": "P!nk", "acdc": "AC/DC", "ac dc": "AC/DC", "beyonce": "Beyoncé", "jay z": "JAY-Z", "jayz": "JAY-Z",
  "blackpink": "BLACKPINK", "black pink": "BLACKPINK", "3oh 3": "3OH!3", "30h 3": "3OH!3", "3oh3": "3OH!3", "will i am": "will.i.am",
  "william": "will.i.am", "t pain": "T-Pain", "nsync": "*NSYNC", "n sync": "*NSYNC", "mercyme": "MercyMe",
  "outkast": "OutKast", "a ha": "a-ha", "aha": "a-ha", "blink 182": "blink-182", "blink182": "blink-182",
  "ceelo green": "CeeLo Green", "cee lo green": "CeeLo Green", "deadmau5": "deadmau5", "fun": "fun.",
  "kiss": "KISS", "onerepublic": "OneRepublic", "one republic": "OneRepublic", "tatu": "t.A.T.u.", "t a t u": "t.A.T.u.",
  "zz top": "ZZ Top", "haim": "HAIM", "celine dion": "Céline Dion", "michael buble": "Michael Bublé",
  "sinead oconnor": "Sinéad O'Connor", "motley crue": "Mötley Crüe", "motorhead": "Motörhead",
  "blue oyster cult": "Blue Öyster Cult", "bjork": "Björk", "emeli sande": "Emeli Sandé", "tiesto": "Tiësto",
  "maneskin": "Måneskin", "rem": "R.E.M.", "r e m": "R.E.M.", "guns n roses": "Guns N' Roses", "guns n rose": "Guns N' Roses",
  "kesha": "Kesha", "nf": "NF", "ll cool j": "LL Cool J", "r kelly": "R. Kelly", "ne yo": "Ne-Yo", "neyo": "Ne-Yo",
  "lady gaga": "Lady Gaga", "2pac": "2Pac", "tupac": "2Pac", "50 cent": "50 Cent", "the weeknd": "The Weeknd", "weeknd": "The Weeknd",
  "xxxtentacion": "XXXTENTACION", "asap rocky": "A$AP Rocky", "a ap rocky": "A$AP Rocky", "tyler the creator": "Tyler, The Creator",
  "panic at the disco": "Panic! At The Disco", "panici at the disco": "Panic! At The Disco", "pnk": "P!nk",
  "florence and the machine": "Florence + The Machine", "florence the machine": "Florence + The Machine",
  "twenty one pilots": "Twenty One Pilots", "21 pilots": "Twenty One Pilots", "lil nas x": "Lil Nas X",
  "the the": "The The", "the who": "The Who", "who": "The Who", "mgk": "mgk", "bowling for soup": "Bowling For Soup",
  "5 seconds of summer": "5 Seconds of Summer", "5sos": "5 Seconds of Summer", "matchbox twenty": "Matchbox Twenty", "matchbox 20": "Matchbox Twenty",
  "boyz ii men": "Boyz II Men", "boys ii men": "Boyz II Men", "boyz 2 men": "Boyz II Men", "run dmc": "Run-DMC", "rundmc": "Run-DMC",
  "kd lang": "k.d. lang", "k d lang": "k.d. lang", "pitbull": "Pitbull", "flo rida": "Flo Rida", "florida": "Flo Rida",
  "bob marley and the wailers": "Bob Marley & The Wailers", "salt n pepa": "Salt-N-Pepa", "salt n peppa": "Salt-N-Pepa",
  "ke ha": "Kesha", "nelly": "Nelly", "abba": "ABBA", "inxs": "INXS", "ub40": "UB40", "u2": "U2", "tlc": "TLC", "dmx": "DMX",
  "sza": "SZA", "bts": "BTS", "ajr": "AJR", "mgmt": "MGMT", "lmfao": "LMFAO", "atc": "ATC", "omc": "OMC", "emf": "EMF", "xtc": "XTC",
  "mo": "MØ", "mkto": "MKTO", "her": "H.E.R.", "h e r": "H.E.R.", "mia": "M.I.A.", "m i a": "M.I.A.", "ti": "T.I.", "t i": "T.I.",
  "bob": "B.o.B", "b o b": "B.o.B", "nwa": "N.W.A", "n w a": "N.W.A", "notorious big": "The Notorious B.I.G.",
  "the notorious big": "The Notorious B.I.G.", "notorious b i g": "The Notorious B.I.G.", "zayn": "ZAYN", "dnce": "DNCE",
  "lany": "LANY", "pvris": "PVRIS", "chvrches": "CHVRCHES", "rufus du sol": "RÜFÜS DU SOL", "jvke": "JVKE", "gayle": "GAYLE",
};
// One artist known under two names in this catalog. Key and value are folded.
const SAME_ARTIST = {
  "beyonce knowles": "beyonce", "knowles beyonce": "beyonce", "pnk": "pink", "30h 3": "3oh 3", "3oh3": "3oh 3", "30h3": "3oh 3", "guns n rose": "guns n roses",
  "j timberlake": "justin timberlake", "steve tyler": "steven tyler", "ke ha": "kesha", "tupac": "2pac", "2 pac": "2pac",
  "tupac shakur": "2pac", "weeknd": "the weeknd", "notorious big": "the notorious big", "notorious b i g": "the notorious big",
  "boys ii men": "boyz ii men", "boyz 2 men": "boyz ii men", "matchbox 20": "matchbox twenty", "5sos": "5 seconds of summer",
  "21 pilots": "twenty one pilots", "florida": "flo rida", "salt n peppa": "salt n pepa", "william": "will i am",
  "jay z": "jayz", "panici at the disco": "panic at the disco", "p diddy": "diddy", "puff daddy": "diddy", "sean combs": "diddy",
  "prince and the revolution": "prince", "cee lo green": "ceelo green", "cee lo": "ceelo green", "ceelo": "ceelo green",
};
const FIRST_NAMES = new Set(("james john robert michael william david richard joseph thomas charles chris christopher daniel matthew anthony mark donald steven steve paul andrew joshua kenneth kenny kevin brian george edward ronald timothy tim jason jeff jeffrey ryan jacob gary nicholas nick eric jonathan stephen larry justin scott brandon benjamin ben samuel sam gregory greg frank alexander alex raymond ray patrick jack dennis jerry tyler aaron jose adam henry nathan douglas doug zachary peter kyle walter ethan jeremy harold keith christian roger noah gerald carl terry sean austin arthur lawrence jesse dylan bryan joe jordan billy bruce albert willie gabriel logan alan juan wayne roy ralph randy eugene vincent russell elijah louis bobby philip phil johnny mary patricia jennifer linda elizabeth barbara susan jessica sarah karen nancy lisa betty margaret sandra ashley kimberly emily donna michelle dorothy carol amanda melissa deborah stephanie rebecca sharon laura cynthia kathleen amy shirley angela helen anna brenda pamela nicole emma samantha katherine christine debra rachel catherine carolyn janet ruth maria heather diane virginia julie joyce victoria olivia kelly christina lauren joan evelyn judith megan cheryl andrea hannah martha jacqueline frances gloria ann teresa kathryn sara janice jean alice madison doris abigail julia judy grace denise amber marilyn beverly danielle theresa sophia marie diana brittany natalie isabella charlotte rose alexis kayla taylor miley katy kylie mariah whitney celine shania reba faith dolly tammy loretta patsy tina toni alicia carrie kelsea miranda gwen avril britney janis aretha etta ella billie stevie elton rod neil glenn don bob bill jim jimmy tom tommy mike dave dan eddie ed fred freddie phil rick ricky ron tony vince garth clint alan toby brad blake luke tracy trace travis randy marty merle waylon hank buck conway dwight lee lionel luther marvin otis smokey barry bette cher cyndi debbie donna gladys janet madonna olivia pat paula sheena tiffany wynonna trisha martina lorrie leann jo dee sheryl sarah natalie norah alanis fiona tori bryan huey kenny lenny lou van elvis buddy chuck roy ricky bing dean nat perry andy engelbert englebert burt neil harry bruno ed shawn justin jason nick joe zayn liam niall louis sia adele dua lizzo doja ariana selena demi taylor camila halsey lorde kacey maren carly ingrid sara regina jewel dido enya bjork annie joni carole carly linda bonnie emmylou crystal juice kanye drake nelly usher akon jeremih lloyd mario trey chris tyga wiz snoop ice dr busta missy lauryn mary erykah jill india macy joss amy duffy estelle corinne leona jessie ellie rita cheryl pixie paloma florence kt katie lily kate natasha imogen").split(" "));

const SEP_RE = /(\s+(?:feat(?:uring)?\.?|ft\.?|with|w\/|w|vs\.?|duet with)\s+|\s*[&+\/,;]\s*|\s+and\s+)/i;
function sepKind(raw) {
  const s = raw.trim().toLowerCase();
  if (/^(feat|ft)/.test(s)) return " feat. ";
  if (/^(with|w\/|w$|duet)/.test(s)) return " with ";
  if (/^vs/.test(s)) return " vs. ";
  if (s === "," || s === ";") return ", ";
  if (s === "and") return " and ";
  return " & ";
}

// Split an artist string into components (single acts) and the separators between them.
function splitArtist(raw) {
  let s = String(raw ?? "").trim().replace(/ +/g, " ").replace(/[`‚’]/g, "'");
  s = s.replace(/\bAC\s*\/\s*DC\b/gi, "ACDC").replace(/\bFLORENCE\s*\+\s*THE MACHINE\b/gi, "Florence and the Machine");
  const tags = [];
  s = s.replace(/\s*[\(\[]([^\)\]]*)[\)\]]\s*/g, (m, inner) => {
    const f = fold(inner);
    if (/^(feat|ft|with) /.test(f)) return " feat. " + inner.replace(/^(feat\.?|ft\.?|with)\s+/i, "") + " ";
    tags.push(inner.trim());
    return " ";
  }).trim();
  s = s.replace(/\s+-\s+PARODY$/i, () => { tags.push("Parody"); return ""; });
  const parts = s.split(SEP_RE);
  const comps = [], seps = [];
  for (let i = 0; i < parts.length; i++) {
    if (i % 2 === 0) comps.push(parts[i].trim());
    else seps.push(sepKind(parts[i]));
  }
  // drop empty components (stray separators)
  const c2 = [], s2 = [];
  comps.forEach((c, i) => { if (c) { if (c2.length) s2.push(seps[i - 1] ?? " & "); c2.push(c); } });
  return { comps: c2.length ? c2 : [s], seps: s2, tags };
}

// Key for one act: folded tokens, "the" dropped, order ignored ("DIAMOND NEIL" = "Neil Diamond").
function compKey(c) {
  let f = fold(c);
  f = f.replace(/^(.*[a-z]{3})the$/, "$1"); // BEATLESTHE
  if (SAME_ARTIST[f]) f = SAME_ARTIST[f];
  let toks = f.split(" ").filter((t) => t && t !== "the");
  if (!toks.length) toks = f.split(" ").filter(Boolean);
  let k = toks.slice().sort().join(" ");
  return k;
}

function compDisplayCandidate(c) {
  let s = c.trim();
  const upper = isUpperSource(s);
  // "BEATLES THE" / "BEATLESTHE" -> "The Beatles"
  let m = s.match(/^(.*\S)[ ,]+THE$/i) || (upper ? s.match(/^(.*[A-Z]{3})THE$/) : null);
  if (m) s = "The " + m[1];
  return { text: upper ? titleCase(s, true) : s, upper };
}

// ---------------------------------------------------------------- titles
const TAG_RE = /version|verison|\bver\b|clean|explicit|remix|\bmix\b|\bedit\b|duet|\blive\b|acoustic|unplugged|background vocals|wbgv|\bsolo\b|radio|album|original|karaoke|instrumental|reprise|bonus track|multiplex|parody|remaster|^pa$|vocals|^\d{4}$|^part \d+$|^from |jazz cover|cover$|^thm$/i;
const FEAT_RE = /^(feat\.?|ft\.?|featuring|with)\s+/i;

export function cleanTitle(raw) {
  let s = String(raw ?? "").trim().replace(/ +/g, " ").replace(/[`‚’]/g, "'");
  const upper = isUpperSource(s);
  const tags = [];
  let feat = "";
  if (/\sTHM$/.test(s)) { s = s.replace(/\sTHM$/, ""); tags.push("THM"); }
  // move a trailing article back to the front: "LADY IN RED (THE)" / "LADY IN RED, THE"
  let m = s.match(/^(.*\S)\s*(?:\((THE|A|AN)\)|,\s*(THE|A|AN))$/i);
  if (m) s = (m[2] || m[3]) + " " + m[1];
  else if (upper && (m = s.match(/^(\S.*\S) (THE|A)$/)) && m[1].split(" ").length >= 2 && (m[2] === "THE" || !/ (IS|AS|OF|IN|FOR|TO|AND|BE|LIKE|WITH|ON|AT|ME|NOT|SUCH|WHAT|GOT|PLAN|VITAMIN|TYPE|SIDE|GRADE)$/.test(m[1]))) s = m[2] + " " + m[1];
  s = s.replace(/\b(AIN|DON|CAN|WON|ISN|DIDN|DOESN|WASN|COULDN|WOULDN|SHOULDN|AREN|HAVEN|HASN|Ain|Don|Can|Won|Isn|Didn|Doesn|Wasn|Couldn|Wouldn|Shouldn|Aren|Haven|Hasn) (T|t)\b/g, "$1'$2");
  s = s.replace(/\s*[\(\[]([^\)\]]*)[\)\]]/g, (whole, inner) => {
    const t = inner.trim();
    if (FEAT_RE.test(t)) { feat = t.replace(FEAT_RE, ""); return ""; }
    if (TAG_RE.test(t)) { tags.push(upper ? titleCase(t, false) : t); return ""; }
    return whole;
  }).trim().replace(/ +/g, " ");
  s = s.replace(/\s*[\(\[]([^\)\]]*)$/, (whole, inner) => {
    const t = inner.trim();
    if (TAG_RE.test(t)) { tags.push(upper ? titleCase(t, false) : t); return ""; }
    return whole + ")";
  }).trim();
  if (!s) s = String(raw ?? "").trim();
  const display = upper ? titleCase(s, false) : s;
  return { display, tags, feat, upper };
}

export function titleKey(displayOrRaw) {
  let s = String(displayOrRaw ?? "");
  const noParens = s.replace(/[\(\[][^\)\]]*[\)\]]/g, " ").replace(/[\(\[][^\)\]]*$/, " ");
  if (fold(noParens)) s = noParens;
  s = s.replace(/\s(feat\.?|ft\.?|featuring)\s.*$/i, " ");
  let f = fold(s).replace(/^(the|a|an) (?=.)/, "");
  f = f.replace(/\b([a-z]+n) t\b/g, "$1t").replace(/\b(i) m\b/g, "im").replace(/\b([a-z]{2,}) (s|ll|re|ve)\b/g, "$1$2");
  f = f.replace(/\b([a-z]{3,})in\b/g, "$1ing"); // walkin -> walking
  return f;
}

// ---------------------------------------------------------------- catalog pass
export function standardize(rows) {
  // pass 1: parse every row
  const parsed = rows.map((r) => {
    const a = splitArtist(r.artist);
    const t = cleanTitle(r.title);
    if (t.feat) { a.comps.push(t.feat); a.seps.push(" feat. "); }
    return { r, a, t, upperArtist: isUpperSource(String(r.artist ?? "")) };
  });

  // spacing aliases: "ACDC" = "AC DC", "DEBURGH CHRIS" = "DE BURGH CHRIS", "BLACKPINK" = "BLACK PINK"
  const compactOf = (c) => fold(c).split(" ").filter((t) => t && t !== "the").sort().join("");
  const compactVotes = new Map();
  for (const p of parsed) for (const c of p.a.comps) {
    const k = compKey(c), cp = k.replace(/ /g, "");
    if (!compactVotes.has(cp)) compactVotes.set(cp, new Map());
    const m = compactVotes.get(cp);
    m.set(k, (m.get(k) || 0) + 1);
  }
  const sortedCompact = new Map(); // letters-only signature -> best key
  for (const [cp, m] of compactVotes) {
    const sig = cp.split("").sort().join("") + "|" + cp.length;
    void sig;
  }
  const joinIndex = new Map(); // "chrisdeburgh"-style joined text in every token order is too costly; index by sorted letters of the joined key
  for (const [cp, m] of compactVotes) for (const [k, cnt] of m) {
    const toks = k.split(" ");
    if (toks.length > 4) continue;
    const sig = toks.join("").split("").sort().join("");
    if (!joinIndex.has(sig)) joinIndex.set(sig, []);
    joinIndex.get(sig).push([k, cnt]);
  }
  const keyAlias = new Map();
  for (const list of joinIndex.values()) {
    if (list.length < 2) continue;
    // same letters: only alias when one key's tokens, glued together, rebuild the other's tokens
    list.sort((a, b) => b[1] - a[1] || b[0].length - a[0].length);
    for (let i = 0; i < list.length; i++) for (let j = 0; j < list.length; j++) {
      if (i === j || keyAlias.has(list[i][0])) continue;
      const fine = list[j][0].split(" "), coarse = list[i][0].split(" ");
      if (fine.length <= coarse.length) continue;
      // can every coarse token be built from a subset of fine tokens (each used once)?
      const pool = fine.slice();
      const build = (word) => {
        if (!word) return true;
        for (let x = 0; x < pool.length; x++) {
          const t = pool[x];
          if (t && word.startsWith(t)) { pool[x] = ""; if (build(word.slice(t.length))) return true; pool[x] = t; }
        }
        return false;
      };
      if (coarse.every(build) && pool.every((t) => !t)) {
        // alias the rarer spelling to the commoner one
        if (list[j][1] >= list[i][1]) keyAlias.set(list[i][0], list[j][0]); else keyAlias.set(list[j][0], list[i][0]);
      }
    }
  }
  const resolveKey = (c) => { const k = compKey(c); return keyAlias.get(k) ?? k; };

  // which number blocks list people surname-first ("SIMPSON JESSICA")? Measured from names we know.
  const blockOf = (p) => Math.floor(Number(p.r.number) / 1000);
  const blk = new Map();
  for (const p of parsed) {
    if (!p.upperArtist || p.a.comps.length !== 1) continue;
    const w = p.a.comps[0].toLowerCase().split(" ");
    if (w.length !== 2) continue;
    const a = FIRST_NAMES.has(w[0]), b = FIRST_NAMES.has(w[1]);
    if (a === b) continue;
    const e = blk.get(blockOf(p)) || { fwd: 0, inv: 0 };
    if (a) e.fwd++; else e.inv++;
    blk.set(blockOf(p), e);
  }
  const invRate = (p) => { const e = blk.get(blockOf(p)); if (!e || e.fwd + e.inv < 20) return 0.1; return Math.min(0.97, Math.max(0.03, e.inv / (e.fwd + e.inv))); };

  // learn first names from mixed-case two-word acts
  const firstSeen = new Map();
  for (const p of parsed) if (!p.upperArtist) for (const c of p.a.comps) {
    const w = c.split(" ");
    if (w.length === 2 && /^[A-Z][a-z]+$/.test(w[0]) && /^[A-Z]/.test(w[1])) {
      const f = w[0].toLowerCase();
      if (!firstSeen.has(f)) firstSeen.set(f, new Set());
      firstSeen.get(f).add(w[1].toLowerCase());
    }
  }
  const lastSeen = new Map();
  for (const [f, set] of firstSeen) for (const l of set) lastSeen.set(l, (lastSeen.get(l) || 0) + 1);
  for (const [f, set] of firstSeen) if (set.size >= 2 && (lastSeen.get(f) || 0) < set.size) FIRST_NAMES.add(f);

  // canonical display per act
  const cand = new Map(); // key -> Map(text -> {n, upper})
  for (const p of parsed) for (const c of p.a.comps) {
    const k = resolveKey(c);
    const d = compDisplayCandidate(c);
    if (!cand.has(k)) cand.set(k, new Map());
    const m = cand.get(k);
    const e = m.get(d.text) || { n: 0, mixed: 0, lo: 0 };
    e.n++;
    if (!d.upper) e.mixed++;
    else { const r = invRate(p); e.lo += Math.log((1 - r) / r); }
    m.set(d.text, e);
  }
  const compDisplay = new Map();
  for (const [k, m] of cand) {
    const official = OFFICIAL[k] || OFFICIAL[[...m.keys()].map(fold).find((f) => OFFICIAL[f]) ?? ""];
    if (official) { compDisplay.set(k, official); continue; }
    const all = [...m.entries()];
    const mixed = all.filter((e) => e[1].mixed > 0).sort((a, b) => b[1].mixed - a[1].mixed || b[1].n - a[1].n);
    const theN = all.filter((e) => /^the /i.test(e[0])).reduce((x, e) => x + e[1].n, 0);
    const totN = all.reduce((x, e) => x + e[1].n, 0);
    const withThe = (t) => (theN * 2 > totN && !/^the /i.test(t) ? "The " + t : t);
    if (mixed.length) { compDisplay.set(k, withThe(mixed[0][0])); continue; }
    all.sort((a, b) => b[1].n - a[1].n);
    let best = all[0][0];
    const w = best.split(" ");
    if (w.length === 2 && !/^the$/i.test(w[0])) {
      // evidence for "X Y" as written vs flipped: block convention of each listing + first-name knowledge
      const flipped = w[1] + " " + w[0];
      let score = 0;
      for (const [text, e] of all) {
        if (fold(text) === fold(best)) score += e.lo;
        else if (fold(text) === fold(flipped)) score -= e.lo;
      }
      const x = w[0].toLowerCase().replace(/[^a-z]/g, ""), y = w[1].toLowerCase().replace(/[^a-z]/g, "");
      if (FIRST_NAMES.has(x) && !FIRST_NAMES.has(y)) score += 4;
      if (FIRST_NAMES.has(y) && !FIRST_NAMES.has(x)) score -= 4;
      if (score < 0) best = (all.find((e) => fold(e[0]) === fold(flipped)) || [flipped])[0];
    }
    compDisplay.set(k, best);
  }

  // per row: act keys, token bag, rebuilt artist display
  for (const p of parsed) {
    p.keys = p.a.comps.map(resolveKey);
    const bag = new Set();
    for (const k of p.keys) for (const t of k.split(" ")) if (t) bag.add(t);
    p.bag = [...bag].sort();
    p.bagKey = p.bag.join(" ");
    let out = "";
    p.keys.forEach((k, i) => {
      if (i > 0) {
        let sep = p.a.seps[i - 1] || " & ";
        const nxt = compDisplay.get(k) || "";
        if (sep === " and " && !/^the /i.test(nxt)) sep = " & ";
        if (sep === " & " && /^the /i.test(nxt) && p.a.comps[i].toLowerCase().startsWith("the ") && !p.upperArtist && / and the /i.test(p.r.artist)) sep = " and ";
        out += sep;
      }
      out += compDisplay.get(k) || p.a.comps[i];
    });
    p.artistBuilt = out;
    p.placeholder = /^\d-$/.test(String(p.r.artist).trim()) && /^\d+$/.test(String(p.r.title).trim());
    p.tKey = p.placeholder ? "#" + p.r.number : (titleKey(p.t.display) || fold(p.r.title) || "?");
  }
  // one display string per artist line-up (same acts, any order or separator)
  const bagCand = new Map();
  for (const p of parsed) {
    if (!bagCand.has(p.bagKey)) bagCand.set(p.bagKey, new Map());
    const m = bagCand.get(p.bagKey);
    const e = m.get(p.artistBuilt) || { n: 0, mixed: 0 };
    e.n++; if (!p.upperArtist) e.mixed++;
    m.set(p.artistBuilt, e);
  }
  const bagDisplay = new Map();
  for (const [k, m] of bagCand) {
    if (OFFICIAL[k] && m.size) { /* single act handled by compDisplay */ }
    const best = [...m.entries()].sort((a, b) => (b[1].mixed > 0) - (a[1].mixed > 0) || b[1].n - a[1].n || a[0].length - b[0].length)[0][0];
    bagDisplay.set(k, best);
  }
  for (const p of parsed) p.artist = bagDisplay.get(p.bagKey);

  // group into songs: same title key, and one line-up contains the other
  const byTitle = new Map();
  parsed.forEach((p, i) => { if (!byTitle.has(p.tKey)) byTitle.set(p.tKey, []); byTitle.get(p.tKey).push(i); });
  const parent = parsed.map((_, i) => i);
  const find = (x) => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
  const subset = (a, b) => a.length && a.length <= b.length && a.every((t) => b.includes(t));
  for (const idxs of byTitle.values()) {
    if (idxs.length < 2) continue;
    const byBag = new Map();
    for (const i of idxs) { const k = parsed[i].bagKey; if (!byBag.has(k)) byBag.set(k, []); byBag.get(k).push(i); }
    const reps = [];
    for (const list of byBag.values()) { for (let j = 1; j < list.length; j++) parent[find(list[j])] = find(list[0]); reps.push(list[0]); }
    for (let x = 0; x < reps.length; x++) for (let y = x + 1; y < reps.length; y++) {
      const A = parsed[reps[x]].bag, B = parsed[reps[y]].bag;
      if (subset(A, B) || subset(B, A)) parent[find(reps[x])] = find(reps[y]);
    }
  }
  const groupsMap = new Map();
  parsed.forEach((p, i) => { const g = find(i); if (!groupsMap.has(g)) groupsMap.set(g, []); groupsMap.get(g).push(p); });

  const groups = [];
  for (const members of groupsMap.values()) {
    members.sort((a, b) => Number(b.r.number) - Number(a.r.number));
    // drop exact duplicate rows (same number listed twice)
    const seen = new Set();
    const uniq = members.filter((p) => { const k = p.r.number + "|" + p.artist + "|" + p.t.display + "|" + p.t.tags.join(","); if (seen.has(k)) return false; seen.add(k); return true; });
    const top = uniq[0];
    // title shown for the song: the newest version's, unless an older one is mixed-case and the newest is not
    const mixedT = uniq.find((p) => !p.t.upper);
    const title = (top.t.upper && mixedT && fold(mixedT.t.display) === fold(top.t.display)) ? mixedT.t.display : top.t.display;
    const artist = top.artist;
    const versions = uniq.map((p) => {
      const bits = [...p.t.tags, ...p.a.tags.map((t) => (isUpperSource(t) ? titleCase(t, false) : t))];
      if (p.artist !== artist) bits.push(p.artist);
      if (fold(p.t.display) !== fold(title)) bits.push("“" + p.t.display + "”");
      return [p.r.number, bits.join(" · ")];
    });
    // extra search words: every raw spelling on file that the display text does not already contain
    const shown = new Set(fold(artist + " " + title + " " + versions.map((v) => v[1]).join(" ")).split(" "));
    const extra = new Set();
    for (const p of uniq) {
      for (const t of fold(p.r.artist + " " + p.r.title).split(" ")) if (t && !shown.has(t) && !/^(ft|feat|featuring|and|with|vs|the|frt|w)$/.test(t)) extra.add(t);
      for (const c of p.a.comps) { const j = fold(c).replace(/ /g, ""); if (/[^A-Za-z0-9 ]/.test(c) && j.length <= 12 && !shown.has(j)) extra.add(j); }
    }
    const bags = [...new Set(uniq.map((p) => p.bagKey))];
    const keys = [...new Set(uniq.flatMap((p) => p.keys))];
    groups.push({ placeholder: !!top.placeholder, artist, title, tKey: top.tKey, versions, extra: [...extra].join(" "), bags, keys, members: uniq });
  }
  groups.sort((a, b) => Number(b.versions[0][0]) - Number(a.versions[0][0]));
  return { groups, parsed };
}

// Parse one free-standing artist/title pair the same way (used to match other lists against the catalog).
export function artistBag(raw) {
  const a = splitArtist(raw);
  const keys = a.comps.map(compKey);
  const bag = new Set();
  for (const k of keys) for (const t of k.split(" ")) if (t) bag.add(t);
  return { keys, bag: [...bag].sort() };
}

// ---------------------------------------------------------------- CLI
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const rows = JSON.parse(readFileSync(join(DATA_DIR, "songlist.json"), "utf8"));
  const { groups } = standardize(rows);
  const slim = groups.map((g) => ({ placeholder: g.placeholder, artist: g.artist, title: g.title, versions: g.versions, tKey: g.tKey, bags: g.bags, keys: g.keys, extra: g.extra }));
  writeFileSync(join(DATA_DIR, "songs-grouped.json"), JSON.stringify(slim));
  const esc = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = ["number,artist,title,version_note,song_id,newest_number,versions_of_song,original_artist,original_title"];
  groups.forEach((g, gi) => {
    g.members.forEach((p, vi) => {
      lines.push([p.r.number, g.artist, g.title, g.versions[vi][1], gi + 1, g.versions[0][0], g.versions.length, p.r.artist, p.r.title].map(esc).join(","));
    });
  });
  writeFileSync(join(DATA_DIR, "songlist-clean.csv"), lines.join("\n") + "\n");
  const multi = groups.filter((g) => g.versions.length > 1).length;
  const rowsOut = groups.reduce((n, g) => n + g.versions.length, 0);
  console.log(`rows in ${rows.length} | rows out ${rowsOut} (exact duplicate rows dropped: ${rows.length - rowsOut})`);
  console.log(`placeholder rows (no song info on file) ${groups.filter((g) => g.placeholder).length}`);
  console.log(`unique songs ${groups.filter((g) => !g.placeholder).length} | songs with more than one version ${multi}`);
  console.log(`distinct artist spellings before ${new Set(rows.map((r) => r.artist)).size} | after ${new Set(groups.map((g) => g.artist)).size}`);
}
