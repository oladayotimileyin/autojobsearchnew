"use client";
import { useEffect, useMemo, useState } from "react";
import { callAI, useStored } from "@/lib/store";
import { STATUSES, type Job, type Match, type Profile, type Status, type Tracked } from "@/lib/types";

type Tab = "find" | "tracker" | "profile";
const ago = (iso: string) => {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  return isNaN(d) ? "" : d <= 0 ? "today" : d === 1 ? "1 day ago" : d < 60 ? `${d} days ago` : `${Math.round(d / 30)} months ago`;
};

function Gauge({ score }: { score: number }) {
  const c = score >= 75 ? "#0E7C66" : score >= 55 ? "#B7791F" : "#9AA5AB";
  return (
    <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full" title={`Match ${score}/100`}
      style={{ background: `conic-gradient(${c} ${score * 3.6}deg,#E1E7E5 0)` }}>
      <div className="grid h-8 w-8 place-items-center rounded-full bg-white text-xs font-semibold">{score}</div>
    </div>
  );
}

function Copy({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return <button className="btn" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}>{done ? "Copied" : "Copy"}</button>;
}

export default function App() {
  const [tab, setTab] = useState<Tab>("find");
  const [profile, setProfile] = useStored<Profile>("sl.profile", { name: "", resume: "", roles: "" });
  const [tracked, setTracked] = useStored<Record<string, Tracked>>("sl.tracked", {});
  const [matches, setMatches] = useStored<Record<string, Match>>("sl.matches", {});
  const [passcode, setPasscode] = useStored<string>("sl.passcode", "");
  const [q, setQ] = useState("");
  const [jobs, setJobs] = useState<Job[]>([]);
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [warn, setWarn] = useState<string[]>([]);
  const [err, setErr] = useState("");
  const [minScore, setMinScore] = useState(0);
  const [progress, setProgress] = useState("");
  const [open, setOpen] = useState<Job | null>(null);

  useEffect(() => { if (profile.roles && !q) setQ(profile.roles.split(",")[0].trim()); }, [profile.roles]); // eslint-disable-line

  async function search() {
    setLoading(true); setErr(""); setWarn([]);
    try {
      const r = await fetch(`/api/jobs?q=${encodeURIComponent(q)}`);
      const d = await r.json();
      setJobs(d.jobs ?? []); setWarn(d.errors ?? []); setSearched(true);
    } catch { setErr("Search failed. Check your connection and try again."); }
    setLoading(false);
  }

  async function score(job: Job) {
    const { data } = await callAI("match", job, profile, passcode);
    setMatches((p) => ({ ...p, [job.id]: data }));
  }

  async function scoreAll() {
    const todo = shown.filter((j) => !matches[j.id]).slice(0, 12);
    if (!todo.length) return;
    setErr(""); let done = 0, failed = "";
    setProgress(`Scoring 0/${todo.length}`);
    const queue = [...todo];
    await Promise.all([0, 1, 2].map(async () => {
      while (queue.length && !failed) {
        const j = queue.shift()!;
        try { await score(j); } catch (e: any) { failed = e.message; }
        setProgress(`Scoring ${++done}/${todo.length}`);
      }
    }));
    setProgress(""); if (failed) setErr(failed);
  }

  const save = (job: Job, status: Status = "saved") =>
    setTracked((p) => (p[job.id] ? p : { ...p, [job.id]: { job, status, notes: "", updated: Date.now() } }));
  const patch = (job: Job, change: Partial<Tracked>) =>
    setTracked((p) => ({ ...p, [job.id]: { ...(p[job.id] ?? { job, status: "saved", notes: "" }), ...change, updated: Date.now() } as Tracked }));

  const shown = useMemo(
    () => jobs.filter((j) => (matches[j.id]?.score ?? 100) >= minScore).sort((a, b) => (matches[b.id]?.score ?? -1) - (matches[a.id]?.score ?? -1) || 0),
    [jobs, matches, minScore]
  );
  const hasScores = jobs.some((j) => matches[j.id]);

  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-6">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold tracking-tight">Shortlist</h1>
        <nav className="flex gap-1 rounded-lg border border-line bg-white p-1">
          {([["find", "Find jobs"], ["tracker", `Tracker (${Object.keys(tracked).length})`], ["profile", "Profile"]] as [Tab, string][]).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-md px-3 py-1.5 text-sm font-medium ${tab === k ? "bg-ink text-white" : "text-slate2 hover:bg-mist"}`}>{l}</button>
          ))}
        </nav>
      </header>

      {tab === "find" && (
        <section>
          <form onSubmit={(e) => { e.preventDefault(); search(); }} className="flex gap-2">
            <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Role or skill, e.g. data analyst, product manager" aria-label="Search jobs" />
            <button className="btn btn-pine px-5" disabled={loading}>{loading ? "Searching…" : "Search"}</button>
          </form>
          {warn.map((w) => <p key={w} className="mt-2 text-sm text-amber">{w}</p>)}
          {err && <p className="mt-2 text-sm text-red-700">{err}</p>}

          {jobs.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
              <button className="btn" onClick={scoreAll} disabled={!!progress}>{progress || "Score top 12 against my resume"}</button>
              {hasScores && (
                <label className="flex items-center gap-2 text-slate2">Min score {minScore}
                  <input type="range" min={0} max={90} step={5} value={minScore} onChange={(e) => setMinScore(+e.target.value)} />
                </label>
              )}
              <span className="text-slate2">{shown.length} jobs</span>
            </div>
          )}

          <ul className="mt-4 space-y-2">
            {shown.map((j) => (
              <li key={j.id}>
                <div role="button" tabIndex={0} onClick={() => setOpen(j)} onKeyDown={(e) => e.key === "Enter" && setOpen(j)}
                  className="flex cursor-pointer items-center gap-3 rounded-lg border border-line bg-white p-3 hover:border-pine">
                  {matches[j.id] ? <Gauge score={matches[j.id].score} /> : <div className="h-11 w-11 shrink-0 rounded-full border border-dashed border-line" title="Not scored yet" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{j.title}</p>
                    <p className="truncate text-sm text-slate2">{j.company} · {j.location} · {j.source}{j.posted ? ` · ${ago(j.posted)}` : ""}</p>
                  </div>
                  <button className="btn" onClick={(e) => { e.stopPropagation(); save(j); }} disabled={!!tracked[j.id]}>{tracked[j.id] ? "Saved" : "Save"}</button>
                </div>
              </li>
            ))}
          </ul>
          {!loading && searched && jobs.length === 0 && !warn.length && <p className="mt-6 text-slate2">No matches. Try a broader keyword, such as “analyst” instead of “senior data analyst”.</p>}
          {!searched && <p className="mt-6 text-slate2">Search live remote and Europe-based listings, then score them against your resume. Add your resume in Profile first.</p>}
        </section>
      )}

      {tab === "tracker" && (
        <section className="grid gap-3 overflow-x-auto md:grid-cols-5">
          {STATUSES.map((s) => {
            const items = Object.values(tracked).filter((t) => t.status === s.key).sort((a, b) => b.updated - a.updated);
            return (
              <div key={s.key} className="min-w-[200px] rounded-lg bg-white/60 p-2">
                <h2 className="mb-2 px-1 text-sm font-semibold">{s.label} <span className="font-normal text-slate2">{items.length}</span></h2>
                <ul className="space-y-2">
                  {items.map((t) => (
                    <li key={t.job.id}>
                      <button onClick={() => setOpen(t.job)} className="w-full rounded-md border border-line bg-white p-2 text-left hover:border-pine">
                        <span className="flex items-start justify-between gap-2">
                          <span className="min-w-0"><span className="block truncate text-sm font-medium">{t.job.title}</span><span className="block truncate text-xs text-slate2">{t.job.company}</span></span>
                          {matches[t.job.id] && <span className="text-sm font-semibold text-pine">{matches[t.job.id].score}</span>}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
          {!Object.keys(tracked).length && <p className="text-slate2 md:col-span-5">Nothing saved yet. Save jobs from Find jobs and they appear here.</p>}
        </section>
      )}

      {tab === "profile" && (
        <section className="max-w-2xl space-y-4">
          <label className="block text-sm font-medium">Your name
            <input className="field mt-1" value={profile.name} onChange={(e) => setProfile({ ...profile, name: e.target.value })} />
          </label>
          <label className="block text-sm font-medium">Target roles (comma separated)
            <input className="field mt-1" value={profile.roles} onChange={(e) => setProfile({ ...profile, roles: e.target.value })} placeholder="product manager, data analyst" />
          </label>
          <label className="block text-sm font-medium">Resume (plain text)
            <textarea className="field mt-1 h-64 font-mono text-xs" value={profile.resume} onChange={(e) => setProfile({ ...profile, resume: e.target.value })} placeholder="Paste your resume here" />
          </label>
          <input type="file" accept=".txt,.md" aria-label="Upload resume text file" className="text-sm"
            onChange={async (e) => { const f = e.target.files?.[0]; if (f) setProfile({ ...profile, resume: await f.text() }); }} />
          <label className="block text-sm font-medium">Access code (only if the site owner set one)
            <input className="field mt-1" type="password" value={passcode} onChange={(e) => setPasscode(e.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2 border-t border-line pt-4">
            <button className="btn" onClick={() => {
              const blob = new Blob([JSON.stringify({ profile, tracked, matches }, null, 2)], { type: "application/json" });
              const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "shortlist-backup.json"; a.click();
            }}>Download backup</button>
            <label className="btn cursor-pointer">Restore backup
              <input type="file" accept=".json" className="hidden" onChange={async (e) => {
                const f = e.target.files?.[0]; if (!f) return;
                try { const d = JSON.parse(await f.text()); if (d.profile) setProfile(d.profile); if (d.tracked) setTracked(d.tracked); if (d.matches) setMatches(d.matches); } catch { setErr("That file is not a valid backup."); }
              }} />
            </label>
          </div>
          <p className="text-xs text-slate2">Everything is stored in this browser only. Download a backup before clearing browser data.</p>
        </section>
      )}

      {open && <Panel job={open} onClose={() => setOpen(null)} t={tracked[open.id]} match={matches[open.id]}
        save={save} patch={patch} score={score} profile={profile} passcode={passcode} />}
    </div>
  );
}

function Panel({ job, onClose, t, match, save, patch, score, profile, passcode }: {
  job: Job; onClose: () => void; t?: Tracked; match?: Match; save: (j: Job) => void;
  patch: (j: Job, c: Partial<Tracked>) => void; score: (j: Job) => Promise<void>; profile: Profile; passcode: string;
}) {
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { const h = (e: KeyboardEvent) => e.key === "Escape" && onClose(); window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h); }, [onClose]);

  async function run(kind: "score" | "cover" | "tailor" | "outreach") {
    setBusy(kind); setErr("");
    try {
      if (kind === "score") await score(job);
      else {
        save(job);
        const r = await callAI(kind, job, profile, passcode);
        patch(job, kind === "tailor" ? { tailor: r.data } : kind === "cover" ? { cover: r.text } : { outreach: r.text });
      }
    } catch (e: any) { setErr(e.message); }
    setBusy("");
  }

  return (
    <div className="fixed inset-0 z-10 flex justify-end bg-ink/40" onClick={onClose}>
      <aside className="h-full w-full max-w-xl overflow-y-auto bg-white p-5" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={job.title}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold leading-snug">{job.title}</h2>
            <p className="text-sm text-slate2">{job.company} · {job.location}{job.salary ? ` · ${job.salary}` : ""}</p>
          </div>
          <button className="btn" onClick={onClose}>Close</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <a className="btn btn-pine" href={job.url} target="_blank" rel="noopener noreferrer">Open listing</a>
          {t ? (
            <select className="btn" value={t.status} onChange={(e) => patch(job, { status: e.target.value as Status })} aria-label="Status">
              {STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          ) : <button className="btn" onClick={() => save(job)}>Save to tracker</button>}
        </div>
        {err && <p className="mt-3 text-sm text-red-700">{err}</p>}

        <div className="mt-5 rounded-lg border border-line p-3">
          {match ? (
            <div className="flex gap-3">
              <Gauge score={match.score} />
              <div className="min-w-0 text-sm">
                <p className="font-medium">{match.verdict}</p>
                {match.strengths.length > 0 && <p className="mt-2"><b>Strengths:</b> {match.strengths.join("; ")}</p>}
                {match.gaps.length > 0 && <p className="mt-1"><b>Gaps:</b> {match.gaps.join("; ")}</p>}
                {match.keywords.length > 0 && <p className="mt-1"><b>Add keywords:</b> {match.keywords.join(", ")}</p>}
              </div>
            </div>
          ) : <button className="btn" onClick={() => run("score")} disabled={!!busy}>{busy === "score" ? "Scoring…" : "Score my fit"}</button>}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button className="btn" onClick={() => run("cover")} disabled={!!busy}>{busy === "cover" ? "Writing…" : "Write cover letter"}</button>
          <button className="btn" onClick={() => run("tailor")} disabled={!!busy}>{busy === "tailor" ? "Tailoring…" : "Tailor resume"}</button>
          <button className="btn" onClick={() => run("outreach")} disabled={!!busy}>{busy === "outreach" ? "Writing…" : "Draft outreach email"}</button>
        </div>

        {t?.cover && <Out title="Cover letter" text={t.cover} />}
        {t?.tailor && <Out title="Resume tailoring" text={`SUMMARY\n${t.tailor.summary}\n\nBULLETS\n${t.tailor.bullets.map((b) => `• ${b}`).join("\n")}\n\nKEYWORDS\n${t.tailor.keywords.join(", ")}`} />}
        {t?.outreach && <Out title="Outreach email" text={t.outreach} />}

        {t && (
          <label className="mt-4 block text-sm font-medium">Notes
            <textarea className="field mt-1 h-20" value={t.notes} onChange={(e) => patch(job, { notes: e.target.value })} placeholder="Contact, deadline, next step" />
          </label>
        )}
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium">Job description</summary>
          <p className="mt-2 whitespace-pre-line text-slate2">{job.description}</p>
        </details>
      </aside>
    </div>
  );
}

function Out({ title, text }: { title: string; text: string }) {
  return (
    <div className="mt-4">
      <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-semibold">{title}</h3><Copy text={text} /></div>
      <pre className="whitespace-pre-wrap rounded-md border border-line bg-mist p-3 font-sans text-sm leading-relaxed">{text}</pre>
    </div>
  );
}
