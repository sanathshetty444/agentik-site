import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import site from "../content/site.json";

/* /llms.txt — a concise, curated map of the site for LLM-based search and answer engines (llmstxt.org). */
export const GET: APIRoute = async () => {
  const services = (await getCollection("services")).sort((a, b) => a.data.index.localeCompare(b.data.index));
  const work = (await getCollection("work")).sort((a, b) => a.data.order - b.data.order);
  const insights = (await getCollection("insights")).sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
  const u = (p: string) => `${site.url}${p}`;

  const lines = [
    `# Agentik`,
    ``,
    `> Agentik is a founder-led AI engineering studio based in India and working globally, led by ${site.founder}. It designs, builds and operates production AI systems for startups, CTOs, product and operations teams: retrieval-augmented generation with access control and evaluation, deterministic agent evaluation and replay, intelligent workflow automation with human-in-the-loop review, multi-model orchestration, and the platform engineering underneath. Positioning: "${site.tagline}"`,
    ``,
    `Engagements are project builds (4 to 12 weeks), fractional AI engineering (retained) or architecture advisory. Case studies on this site are anonymised client engagements and internal lab builds; they carry no outcome figures unless a client has approved them.`,
    ``,
    `## Core pages`,
    ``,
    `- [Home](${u("/")}): Positioning, capabilities overview, delivery method and selected work.`,
    `- [Services](${u("/services/")}): Four capabilities with the problems solved, deliverables, typical stack and engagement shape, plus buyer FAQs.`,
    `- [Work](${u("/work/")}): Engineering teardowns of nine systems: problem, architecture, trade-offs, evaluation, lessons.`,
    `- [About](${u("/about/")}): Founder background, engineering principles, delivery method and toolchain.`,
    `- [Insights](${u("/insights/")}): Technical essays on production AI.`,
    `- [Contact](${u("/contact/")}): Enquiry form and discovery call booking; replies within ${site.responseSla}.`,
    ``,
    `## Capabilities`,
    ``,
    ...services.map((s) => `- [${s.data.name}](${u(`/services/#${s.id}`)}): ${s.data.outcome}`),
    ``,
    `## Case study teardowns`,
    ``,
    ...work.map((w) => `- [${w.data.title}](${u(`/work/${w.id}/`)}): ${w.data.summary}`),
    ``,
    `## Technical insights`,
    ``,
    ...insights.map((p) => `- [${p.data.title}](${u(`/insights/${p.id}/`)}): ${p.data.summary}`),
    ``,
    `## Contact`,
    ``,
    `- Email: ${site.email}`,
    `- Book a discovery call: ${site.bookingUrl}`,
    `- LinkedIn: ${site.linkedinUrl}`,
    `- GitHub: ${site.githubUrl}`,
    `- Location: ${site.location}`,
    ``,
    `## Optional`,
    ``,
    `- [Full text reference](${u("/llms-full.txt")}): Every capability, engagement model, case study and essay concatenated as Markdown.`,
    `- [Privacy policy](${u("/privacy/")}): Data handling for enquiries, bookings and analytics.`,
    ``,
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
};
