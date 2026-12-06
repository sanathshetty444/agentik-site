// Generates deterministic Open Graph PNGs (1200x630) into public/og/ before the Astro build.
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const OUT = "public/og";
mkdirSync(OUT, { recursive: true });

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const fm = (file) => {
  const src = readFileSync(file, "utf8");
  const m = src.match(/^---\n([\s\S]*?)\n---/);
  const o = {};
  for (const line of (m?.[1] ?? "").split("\n")) {
    const mm = line.match(/^(\w+):\s*"?(.*?)"?\s*$/);
    if (mm) o[mm[1]] = mm[2];
  }
  return o;
};

// Greedy word wrap for a fixed character budget per line.
const wrap = (text, max, lines) => {
  const words = text.split(/\s+/);
  const out = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) { out.push(cur); cur = w; } else cur = (cur + " " + w).trim();
  }
  if (cur) out.push(cur);
  if (out.length > lines) { out.length = lines; out[lines - 1] = out[lines - 1].replace(/[,.]?$/, "…"); }
  return out;
};

const card = ({ kicker, title, sub }) => {
  // Everything that matters sits inside the central 630x630 square (x 285..915), because WhatsApp,
  // iMessage and compact Slack/Twitter cards centre-crop 1200x630 images to a square.
  const big = title.length < 36;
  const size = big ? 60 : 46;
  const lines = wrap(title, big ? 18 : 24, 3);
  const lh = size * 1.1;
  const subLines = sub ? wrap(sub, 42, 2) : [];
  const block = lines.length * lh + (subLines.length ? 20 + subLines.length * 30 : 0);
  const titleY = 330 - block / 2 + size * 0.8;
  const grid = [];
  for (let x = 0; x <= 1200; x += 64) grid.push(`<line x1="${x}" y1="0" x2="${x}" y2="630"/>`);
  for (let y = 0; y <= 630; y += 64) grid.push(`<line x1="0" y1="${y}" x2="1200" y2="${y}"/>`);
  const mono = "DejaVu Sans Mono, Menlo, monospace";
  const sans = "DejaVu Sans, Helvetica, Arial, sans-serif";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#0A0B0E"/>
  <g stroke="#262A33" stroke-opacity="0.35" stroke-width="1">${grid.join("")}</g>
  <rect x="64" y="64" width="1072" height="502" fill="#101217" stroke="#262A33" stroke-width="2"/>
  <line x1="301" y1="64" x2="301" y2="566" stroke="#262A33" stroke-width="2"/>
  <line x1="899" y1="64" x2="899" y2="566" stroke="#262A33" stroke-width="2"/>
  <g stroke="#353A45" stroke-width="2">
    <path d="M295 64h12M301 58v12M893 64h12M899 58v12M295 566h12M301 560v12M893 566h12M899 560v12"/>
  </g>
  <text x="600" y="128" text-anchor="middle" font-family="${mono}" font-size="24" letter-spacing="6" fill="#F2F4F8" font-weight="700">AGENTIK</text>
  <text x="600" y="160" text-anchor="middle" font-family="${mono}" font-size="15" letter-spacing="3" fill="#6B7280">${esc(kicker.toUpperCase())}</text>
  ${lines.map((l, i) => `<text x="600" y="${(titleY + i * lh).toFixed(1)}" text-anchor="middle" font-family="${sans}" font-size="${size}" font-weight="500" letter-spacing="-1.5" fill="#F2F4F8">${esc(l)}</text>`).join("")}
  ${subLines.map((l, i) => `<text x="600" y="${(titleY + lines.length * lh + 14 + i * 30).toFixed(1)}" text-anchor="middle" font-family="${sans}" font-size="22" fill="#A3A9B8">${esc(l)}</text>`).join("")}
  <rect x="520" y="486" width="160" height="34" fill="none" stroke="#2F6BFF" stroke-width="2"/>
  <text x="600" y="509" text-anchor="middle" font-family="${mono}" font-size="16" letter-spacing="2" fill="#2F6BFF">200 OK · 312ms</text>
  <text x="600" y="548" text-anchor="middle" font-family="${mono}" font-size="15" letter-spacing="2" fill="#6B7280">agentik.co.in</text>
  <text x="112" y="548" font-family="${mono}" font-size="13" letter-spacing="2" fill="#353A45">INTELLIGENCE</text>
  <text x="1088" y="548" text-anchor="end" font-family="${mono}" font-size="13" letter-spacing="2" fill="#353A45">ENGINEERED</text>
</svg>`;
};

const cards = {
  default: { kicker: "AI engineering studio", title: "Intelligence engineered into products.", sub: "Founder-led AI engineering for ambitious teams." },
  services: { kicker: "Services", title: "Engineering capabilities for intelligent products", sub: "LLM products, workflow automation, RAG and platform engineering." },
  work: { kicker: "Work", title: "Systems, taken apart", sub: "Engineering teardowns of AI systems we have built." },
  about: { kicker: "About", title: "Built by an engineer who has shipped the hard parts", sub: "Founder-led, measured in traces." },
  insights: { kicker: "Insights", title: "Notes from production AI systems", sub: "Technical writing on RAG, agents, routing and evaluation." },
  contact: { kicker: "Contact", title: "Tell us what should be smarter", sub: "Reply within one working day." },
};
for (const f of readdirSync("src/content/work").filter((f) => f.endsWith(".md"))) {
  const d = fm(join("src/content/work", f));
  const kicker = d.status === "internal" ? "Case study · internal build" : "Case study · client work";
  cards[`work-${f.replace(/\.md$/, "")}`] = { kicker, title: d.title, sub: d.problem };
}
for (const f of readdirSync("src/content/insights").filter((f) => f.endsWith(".md"))) {
  const d = fm(join("src/content/insights", f));
  cards[`insights-${f.replace(/\.md$/, "")}`] = { kicker: "Insights", title: d.title, sub: d.summary };
}

let n = 0;
for (const [slug, c] of Object.entries(cards)) {
  const svg = card(c);
  const png = new Resvg(svg, { fitTo: { mode: "width", value: 1200 }, font: { loadSystemFonts: true, defaultFontFamily: "sans-serif" } }).render().asPng();
  writeFileSync(join(OUT, `${slug}.png`), png);
  n++;
}
if (!existsSync(join(OUT, "default.png"))) throw new Error("og: default.png missing");
console.log(`og: wrote ${n} cards to ${OUT}/`);
