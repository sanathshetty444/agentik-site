// Quality and budget gate for the built site. Exits non-zero on any failure.
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const DIST = "dist";
const FORBIDDEN = ["cutting-edge", "revolutionary", "seamless", "seamlessly", "leverage", "leveraging", "unlock", "unlocking", "next-gen", "10x"];
const KB = 1024;
const failures = [];
const fail = (m) => failures.push(m);
const gz = (buf) => gzipSync(buf, { level: 9 }).length;
const fmt = (n) => `${(n / KB).toFixed(1)} KB`;

const walk = (dir, out = []) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
};
if (!existsSync(DIST)) { console.error("dist/ missing — run npm run build first"); process.exit(1); }
const files = walk(DIST);
// Astro emits meta-refresh stubs for configured redirects; they are not pages and are skipped.
const html = files.filter((f) => f.endsWith(".html") && !/http-equiv="refresh"/i.test(readFileSync(f, "utf8")));
const css = files.filter((f) => f.endsWith(".css"));

// 1. Routes
const required = [
  "index.html", "services/index.html", "work/index.html", "about/index.html", "insights/index.html", "contact/index.html", "404.html",
  "CNAME", "robots.txt", "sitemap-index.xml",
  ...readdirSync("src/content/work").filter((f) => f.endsWith(".md")).map((f) => `work/${f.replace(/\.md$/, "")}/index.html`),
  ...readdirSync("src/content/insights").filter((f) => f.endsWith(".md")).map((f) => `insights/${f.replace(/\.md$/, "")}/index.html`),
];
const routeRows = required.map((r) => { const ok = existsSync(join(DIST, r)); if (!ok) fail(`missing ${r}`); return { route: r, status: ok ? "ok" : "MISSING" }; });
if (readFileSync(join(DIST, "CNAME"), "utf8").trim() !== "agentik.co.in") fail("CNAME must be exactly agentik.co.in");
for (const t of ["llms.txt", "llms-full.txt"]) {
  const p = join(DIST, t);
  if (!existsSync(p)) { fail(`missing ${t}`); continue; }
  const s = readFileSync(p, "utf8");
  if (!s.startsWith("# Agentik")) fail(`${t}: must start with an H1`);
  if (s.length < 1500) fail(`${t}: suspiciously short (${s.length} chars)`);
  for (const w of FORBIDDEN) if (new RegExp(`(^|[^a-z0-9])${w}([^a-z0-9]|$)`, "i").test(s)) fail(`${t}: forbidden word "${w}"`);
  routeRows.push({ route: t, status: "ok" });
}
const robots = readFileSync(join(DIST, "robots.txt"), "utf8");
for (const ua of ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "DuckAssistBot", "Applebot"]) {
  if (!new RegExp(`User-agent: ${ua}\\s*\\nAllow: /`).test(robots)) fail(`robots.txt: ${ua} not explicitly allowed`);
}
if (!/Sitemap: https:\/\/agentik\.co\.in\/sitemap-index\.xml/.test(robots)) fail("robots.txt: sitemap line missing");

// 2. Copy guardrails, 3. SEO
const text = (h) => h.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ");
const seoRows = [];
for (const f of html) {
  const rel = relative(DIST, f);
  const src = readFileSync(f, "utf8");
  const visible = text(src).toLowerCase();
  for (const w of FORBIDDEN) {
    const re = new RegExp(`(^|[^a-z0-9])${w.replace(/[-]/g, "\\-")}([^a-z0-9]|$)`, "i");
    if (re.test(visible)) fail(`${rel}: forbidden word "${w}"`);
  }
  const heads = [...src.matchAll(/<h([123])[^>]*>([\s\S]*?)<\/h\1>/gi)];
  for (const h of heads) if (h[2].replace(/<[^>]+>/g, "").includes("!")) fail(`${rel}: "!" in <h${h[1]}>`);
  const h1s = heads.filter((h) => h[1] === "1").length;
  if (h1s !== 1) fail(`${rel}: ${h1s} <h1> elements`);
  const title = (src.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&#39;/g, "'").trim();
  const desc = (src.match(/<meta\s+name="description"\s+content="([^"]*)"/i)?.[1] ?? "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').trim();
  if (!title) fail(`${rel}: missing <title>`);
  if (title.length > 60) fail(`${rel}: title ${title.length} chars (${title})`);
  if (!desc) fail(`${rel}: missing meta description`);
  if (desc.length > 155) fail(`${rel}: description ${desc.length} chars`);
  if (!/<link rel="canonical"/.test(src)) fail(`${rel}: missing canonical`);
  // Structured data must parse and declare a type.
  for (const m of src.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      const o = JSON.parse(m[1]);
      if (!o["@type"] || !o["@context"]) fail(`${rel}: JSON-LD block missing @type or @context`);
    } catch (e) { fail(`${rel}: invalid JSON-LD (${e.message})`); }
  }

  // 5. Accessibility structure
  if (!/class="skip"/.test(src)) fail(`${rel}: no skip link`);
  for (const lm of ["<main", "<header", "<footer"]) if (!src.includes(lm)) fail(`${rel}: no ${lm}`);
  const bodyIdx = src.indexOf("<body");
  const firstFocusable = src.slice(bodyIdx).match(/<(a|button|input|select|textarea)[\s>][^>]*>/);
  if (!firstFocusable || !/class="skip"/.test(firstFocusable[0])) fail(`${rel}: skip link is not the first focusable element`);
  for (const m of src.matchAll(/<(input|textarea)\b([^>]*)>/gi)) {
    const attrs = m[2];
    const id = attrs.match(/\sid="([^"]+)"/)?.[1];
    const labelled = (id && new RegExp(`<label[^>]*for="${id}"`).test(src)) || /aria-label=|aria-labelledby=/.test(attrs) || /type="hidden"/.test(attrs);
    if (!labelled) fail(`${rel}: unlabeled <${m[1]}> ${attrs.slice(0, 60)}`);
  }

  // 4. HTML budget
  const g = gz(readFileSync(f));
  if (g >= 40 * KB) fail(`${rel}: HTML ${fmt(g)} gzipped (limit 40 KB)`);
  seoRows.push({ page: rel, "html gz": fmt(g), title: title.length, desc: desc.length, h1: h1s });
}

// 4. CSS, JS, fonts
const cssTotal = css.reduce((n, f) => n + gz(readFileSync(f)), 0);
if (cssTotal >= 25 * KB) fail(`CSS total ${fmt(cssTotal)} gzipped (limit 25 KB)`);
const home = readFileSync(join(DIST, "index.html"), "utf8");
const srcs = [...home.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
const preloads = [...home.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)].map((m) => m[1]);
const inline = [...home.matchAll(/<script(?![^>]*\ssrc=)(?![^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join("\n");
const islands = [...home.matchAll(/\b(?:component-url|renderer-url)="([^"]+)"/g)].map((m) => m[1]);
const jsFiles = new Set([...srcs, ...preloads, ...islands].filter((s) => s.startsWith("/")));
// Follow static imports one level so the homepage's full module graph is counted.
for (const f of [...jsFiles]) {
  const p = join(DIST, f);
  if (!existsSync(p)) continue;
  for (const m of readFileSync(p, "utf8").matchAll(/from"(\.{0,2}\/[^"]+\.js)"/g)) {
    const resolved = new URL(m[1], "https://x" + f).pathname;
    jsFiles.add(resolved);
  }
}
let jsTotal = gz(Buffer.from(inline));
const jsRows = [{ file: "(inline)", gz: fmt(gz(Buffer.from(inline))) }];
for (const f of jsFiles) {
  const p = join(DIST, f);
  if (!existsSync(p)) { fail(`homepage references missing script ${f}`); continue; }
  const g = gz(readFileSync(p));
  jsTotal += g;
  jsRows.push({ file: f, gz: fmt(g) });
}
if (jsTotal >= 25 * KB) fail(`Homepage JS ${fmt(jsTotal)} gzipped (limit 25 KB)`);
const fonts = readdirSync("public/fonts").filter((f) => f.endsWith(".woff2")).map((f) => statSync(join("public/fonts", f)).size);
const fontTotal = fonts.reduce((a, b) => a + b, 0);
if (fontTotal >= 120 * KB) fail(`Fonts ${fmt(fontTotal)} (limit 120 KB)`);
if (fontTotal <= 20 * KB) fail(`Fonts ${fmt(fontTotal)} — binaries look missing`);
if (!existsSync("public/og/default.png")) fail("public/og/default.png missing");

// Report
console.log("\nROUTES");
console.table(routeRows);
console.log("SEO + A11Y + HTML BUDGET (per page)");
console.table(seoRows);
console.log("HOMEPAGE JS");
console.table(jsRows);
console.table([
  { check: "HTML per page < 40 KB gz", value: `max ${fmt(Math.max(...html.map((f) => gz(readFileSync(f)))))}`, pass: !failures.some((f) => f.includes("HTML ")) },
  { check: "CSS total < 25 KB gz", value: fmt(cssTotal), pass: cssTotal < 25 * KB },
  { check: "Homepage JS < 25 KB gz", value: fmt(jsTotal), pass: jsTotal < 25 * KB },
  { check: "Fonts 20–120 KB", value: fmt(fontTotal), pass: fontTotal > 20 * KB && fontTotal < 120 * KB },
  { check: "Forbidden words / ! in headings", value: `${FORBIDDEN.length} words scanned`, pass: !failures.some((f) => /forbidden|"!"/.test(f)) },
  { check: "Single h1, title ≤ 60, desc ≤ 155", value: `${html.length} pages`, pass: !failures.some((f) => /<h1>|title |description /.test(f)) },
  { check: "Skip link, landmarks, labelled inputs", value: `${html.length} pages`, pass: !failures.some((f) => /skip|no <|unlabeled/.test(f)) },
]);

if (failures.length) {
  console.error(`\n✗ ${failures.length} failure(s):`);
  for (const f of failures) console.error("  - " + f);
  process.exit(1);
}
console.log("\n✓ verify: all checks passed");
