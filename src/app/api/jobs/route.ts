import { NextRequest, NextResponse } from "next/server";
import type { Job } from "@/lib/types";

export const dynamic = "force-dynamic";

const strip = (html: string) =>
  html.replace(/<[^>]*>/g, " ").replace(/&nbsp;|&#160;/g, " ").replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;|&#34;/g, '"').replace(/&#39;|&rsquo;/g, "'")
    .replace(/\s+/g, " ").trim();

async function getJSON(url: string) {
  const r = await fetch(url, { signal: AbortSignal.timeout(7000), headers: { accept: "application/json" }, cache: "no-store" });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

async function remotive(q: string): Promise<Job[]> {
  const d = await getJSON(`https://remotive.com/api/remote-jobs?limit=60${q ? `&search=${encodeURIComponent(q)}` : ""}`);
  return (d.jobs ?? []).map((j: any): Job => ({
    id: `remotive:${j.id}`, source: "Remotive", title: j.title ?? "", company: j.company_name ?? "",
    location: j.candidate_required_location || "Remote", url: j.url, posted: j.publication_date ?? "",
    tags: [j.category, j.job_type].filter(Boolean), salary: j.salary || undefined,
    description: strip(j.description ?? "").slice(0, 4000),
  }));
}

async function arbeitnow(q: string): Promise<Job[]> {
  const d = await getJSON("https://www.arbeitnow.com/api/job-board-api");
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  return (d.data ?? [])
    .map((j: any): Job => ({
      id: `arbeitnow:${j.slug}`, source: "Arbeitnow", title: j.title ?? "", company: j.company_name ?? "",
      location: j.remote ? `Remote · ${j.location ?? ""}`.replace(/ · $/, "") : j.location ?? "",
      url: j.url, posted: j.created_at ? new Date(j.created_at * 1000).toISOString() : "",
      tags: [...(j.tags ?? []).slice(0, 3), ...(j.job_types ?? []).slice(0, 1)],
      description: strip(j.description ?? "").slice(0, 4000),
    }))
    .filter((j: Job) => !terms.length || terms.every((t) => `${j.title} ${j.company} ${j.tags.join(" ")} ${j.description}`.toLowerCase().includes(t)));
}

export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 100);
  const sources = { Remotive: remotive, Arbeitnow: arbeitnow };
  const names = Object.keys(sources) as (keyof typeof sources)[];
  const results = await Promise.allSettled(names.map((n) => sources[n](q)));
  const errors: string[] = [];
  const seen = new Set<string>();
  const jobs: Job[] = [];
  results.forEach((r, i) => {
    if (r.status === "rejected") { errors.push(`${names[i]} unavailable (${r.reason?.message ?? "error"})`); return; }
    for (const j of r.value) {
      const key = `${j.title}|${j.company}`.toLowerCase();
      if (!j.url || seen.has(key)) continue;
      seen.add(key); jobs.push(j);
    }
  });
  jobs.sort((a, b) => (b.posted > a.posted ? 1 : -1));
  return NextResponse.json({ jobs: jobs.slice(0, 80), errors });
}
