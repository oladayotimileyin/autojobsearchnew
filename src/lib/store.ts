"use client";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";

export function useStored<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [val, setVal] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const s = localStorage.getItem(key); if (s) setVal(JSON.parse(s)); } catch {}
    setReady(true);
  }, [key]);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }, [key, val, ready]);
  return [val, setVal];
}

export async function callAI(task: "match" | "tailor" | "cover" | "outreach", job: unknown, profile: unknown, passcode: string) {
  const r = await fetch("/api/ai", {
    method: "POST",
    headers: { "content-type": "application/json", "x-passcode": passcode },
    body: JSON.stringify({ task, job, profile }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Request failed (${r.status})`);
  return j as { data?: any; text?: string };
}
