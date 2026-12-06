import { copyFileSync, statSync, mkdirSync } from "node:fs";
mkdirSync("public/fonts", { recursive: true });
const pairs = [
  ["node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2", "public/fonts/Geist-Variable.woff2"],
  ["node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2", "public/fonts/GeistMono-Variable.woff2"],
];
let total = 0;
for (const [from, to] of pairs) { copyFileSync(from, to); total += statSync(to).size; console.log(`${to}: ${statSync(to).size} B`); }
console.log(`fonts total: ${total} B`);
