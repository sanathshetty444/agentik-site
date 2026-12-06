import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import site from "../content/site.json";

/* /llms-full.txt — the whole site's substantive content as one Markdown document, so an LLM fetcher
   can read full technical depth in a single request. Generated at build time from the content collections. */
export const GET: APIRoute = async () => {
  const services = (await getCollection("services")).sort((a, b) => a.data.index.localeCompare(b.data.index));
  const process = (await getCollection("process")).sort((a, b) => a.data.index.localeCompare(b.data.index));
  const engagements = await getCollection("engagements");
  const work = (await getCollection("work")).sort((a, b) => a.data.order - b.data.order);
  const insights = (await getCollection("insights")).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  const u = (p: string) => `${site.url}${p}`;
  const list = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");
  const statusText: Record<string, string> = { internal: "Internal lab build", anonymised: "Anonymised client engagement", client: "Client engagement" };

  const out: string[] = [
    `# Agentik — full reference`,
    ``,
    `> ${site.description} Led by ${site.founder}. ${site.location}. Canonical site: ${site.url}. Contact: ${site.email}. Discovery call: ${site.bookingUrl}.`,
    ``,
    `This document concatenates the substantive content of agentik.co.in. Case studies marked as anonymised describe real client work with identifying details removed and no outcome figures; lab builds are Agentik's own systems. Numbers describe method and configuration, not business results.`,
    ``,
    `---`,
    ``,
    `## Capabilities`,
    ``,
  ];
  for (const s of services) {
    out.push(
      `### ${s.data.index} ${s.data.name}`,
      ``,
      `Canonical: ${u(`/services/#${s.id}`)}`,
      ``,
      s.data.outcome,
      ``,
      `**Problems solved**`,
      list(s.data.problems),
      ``,
      `**What you receive**`,
      list(s.data.deliverables),
      ``,
      `**Typical stack:** ${s.data.stack.join("; ")}`,
      ``,
      `**Engagement shape:** ${s.data.engagementShape}`,
      ``,
    );
  }

  out.push(`---`, ``, `## Delivery method`, ``, `Five stages, each with a written exit gate. Working software is demonstrated weekly.`, ``);
  for (const p of process) {
    out.push(
      `### ${p.data.index} ${p.data.name} (${p.data.duration})`,
      ``,
      `**What Agentik does**`,
      list(p.data.does),
      ``,
      `**What the client gets**`,
      list(p.data.clientGets),
      ``,
      `**Exit gate:** ${p.data.exitGate}`,
      ``,
    );
  }

  out.push(`---`, ``, `## Engagement models`, ``);
  for (const e of engagements) {
    out.push(`### ${e.data.name} — ${e.data.shape}`, ``, `**Suits**`, list(e.data.suits), ``, `**Includes**`, list(e.data.includes), ``);
  }

  out.push(`---`, ``, `## Case study teardowns`, ``);
  for (const w of work) {
    out.push(
      `### ${w.data.title}`,
      ``,
      `Canonical: ${u(`/work/${w.id}/`)}`,
      `Status: ${statusText[w.data.status]}`,
      `Architecture pattern: ${w.data.pattern}`,
      `Stack: ${w.data.stack.join(", ")}`,
      ``,
      `**Summary:** ${w.data.summary}`,
      ``,
      w.data.takeaway ? `**Key takeaway:** ${w.data.takeaway}\n` : ``,
      (w.body ?? "").replace(/^## /gm, "#### ").trim(),
      ``,
    );
  }

  out.push(`---`, ``, `## Technical insights`, ``);
  for (const p of insights) {
    out.push(
      `### ${p.data.title}`,
      ``,
      `Canonical: ${u(`/insights/${p.id}/`)}`,
      `Published: ${p.data.date.toISOString().slice(0, 10)} · Author: ${site.founder} · Tags: ${p.data.tags.join(", ")}`,
      ``,
      `**Summary:** ${p.data.summary}`,
      ``,
      p.data.takeaway ? `**Key takeaway:** ${p.data.takeaway}\n` : ``,
      (p.body ?? "").replace(/^## /gm, "#### ").trim(),
      ``,
    );
  }

  out.push(`---`, ``, `## Contact`, ``, `- Email: ${site.email}`, `- Discovery call: ${site.bookingUrl}`, `- LinkedIn: ${site.linkedinUrl}`, `- GitHub: ${site.githubUrl}`, `- Privacy policy: ${u("/privacy/")}`, ``);

  return new Response(out.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
