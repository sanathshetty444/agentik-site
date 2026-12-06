import { defineCollection, z } from "astro:content";
import { glob, file } from "astro/loaders";

const work = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/work" }),
  schema: z.object({
    title: z.string(),
    summary: z.string().max(160),
    problem: z.string().max(160),
    stack: z.array(z.string()).min(3).max(5),
    pattern: z.string(),
    status: z.enum(["internal", "client", "anonymised"]),
    order: z.number(),
  }),
});

const insights = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/insights" }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    date: z.coerce.date(),
    readMinutes: z.number(),
    tags: z.array(z.string()).min(1).max(2),
    service: z.enum(["product-engineering", "workflow-automation", "ai-infrastructure", "platform-engineering"]),
    work: z.enum(["agentic-trace-replayer", "ai-authoring-agent", "enterprise-knowledge-assistant"]),
  }),
});

const services = defineCollection({
  loader: file("./src/content/services.json"),
  schema: z.object({
    id: z.string(),
    index: z.string(),
    name: z.string(),
    outcome: z.string(),
    capabilities: z.array(z.string()).length(3),
    problems: z.array(z.string()),
    deliverables: z.array(z.string()),
    stack: z.array(z.string()),
    engagementShape: z.string(),
  }),
});

const process = defineCollection({
  loader: file("./src/content/process.json"),
  schema: z.object({
    id: z.string(),
    index: z.string(),
    name: z.string(),
    duration: z.string(),
    does: z.array(z.string()),
    clientGets: z.array(z.string()),
    exitGate: z.string(),
  }),
});

const engagements = defineCollection({
  loader: file("./src/content/engagements.json"),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    shape: z.string(),
    suits: z.array(z.string()),
    includes: z.array(z.string()),
  }),
});

export const collections = { work, insights, services, process, engagements };
