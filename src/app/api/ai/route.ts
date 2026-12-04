
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const cut = (s: unknown, n: number) => String(s ?? "").slice(0, n);

const SYSTEM =
  "You are a precise, plain-spoken job-search assistant. Use only facts present in the resume; never invent employers, titles, degrees, tools or numbers. Avoid cliches like 'passionate' or 'excited to apply'.";

function build(task: string, p: any, j: any) {
  const resume = cut(p?.resume, 12000);
  const name = cut(p?.name, 80) || "the candidate";

  const job = `JOB: ${cut(j?.title, 200)} at ${cut(j?.company, 200)} (${cut(j?.location, 100)})\n${cut(j?.description, 5000)}`;

  const ctx = `RESUME:\n${resume}\n\n${job}`;

  switch (task) {
    case "match":
      return {
        max: 600,
        json: true,
        prompt: `${ctx}\n\nScore how well this resume fits this job. Be honest: 80+ strong fit, 60-79 plausible, below 60 stretch.\nReturn ONLY JSON: {"score":<integer 0-100>,"verdict":"<one sentence>","strengths":["<max 3>"],"gaps":["<max 3>"],"keywords":["<up to 6 important job keywords the resume lacks or underplays>"]}`
      };

    case "tailor":
      return {
        max: 900,
        json: true,
        prompt: `${ctx}\n\nTailor the resume to this job without inventing anything.\nReturn ONLY JSON: {"summary":"<2-3 sentence professional summary for this role>","bullets":["<up to 5 existing resume achievements reworded to match the job's language>"],"keywords":["<up to 8 keywords to weave in where truthful>"]}`
      };

    case "cover":
      return {
        max: 700,
        json: false,
        prompt: `${ctx}\n\nWrite a cover letter from ${name}, under 220 words, three short paragraphs, specific to this company and role, grounded in the resume. Start with "Dear Hiring Team," and end with the name. Output the letter only.`
      };

    case "outreach":
      return {
        max: 400,
        json: false,
        prompt: `${ctx}\n\nWrite a short cold email from ${name} to a hiring manager or recruiter at this company about this role. Start with "Subject: ...", then a body under 110 words with one concrete proof point from the resume and one clear ask. Output the email only.`
      };

    default:
      return null;
  }
}

export async function POST(req: NextRequest) {
  const code = process.env.APP_PASSCODE;

  if (code && req.headers.get("x-passcode") !== code) {
    return NextResponse.json(
      { error: "Wrong or missing access code. Enter it in Profile." },
      { status: 401 }
    );
  }

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    return NextResponse.json(
      { error: "GEMINI_API_KEY is not set on the server." },
      { status: 500 }
    );
  }

  const { task, job, profile } = await req.json().catch(() => ({}));

  if (!profile?.resume || String(profile.resume).trim().length < 50) {
    return NextResponse.json(
      { error: "Paste your resume in Profile first." },
      { status: 400 }
    );
  }

  const spec = build(task, profile, job);

  if (!spec) {
    return NextResponse.json(
      { error: "Unknown task." },
      { status: 400 }
    );
  }

  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const r = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: spec.prompt }]
          }
        ],
        generationConfig: {
          maxOutputTokens: spec.max,
          temperature: 0.3,
          ...(spec.json
            ? { responseMimeType: "application/json" }
            : {})
        }
      })
    }
  ).catch(() => null);

  if (!r) {
    return NextResponse.json(
      { error: "Could not reach the Gemini API." },
      { status: 502 }
    );
  }

  const out = await r.json().catch(() => ({}));

  if (!r.ok) {
    return NextResponse.json(
      {
        error:
          out?.error?.message ||
          `Gemini API error ${r.status}`
      },
      { status: 502 }
    );
  }

  const text = (out?.candidates?.[0]?.content?.parts ?? [])
    .filter((b: any) => typeof b.text === "string")
    .map((b: any) => b.text)
    .join("")
    .trim();

  if (!text) {
    return NextResponse.json(
      { error: "Gemini returned an empty response. Try again." },
      { status: 502 }
    );
  }

  if (!spec.json) {
    return NextResponse.json({ text });
  }

  try {
    const data = JSON.parse(
      text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)
    );

    if (task === "match") {
      data.score = Math.max(
        0,
        Math.min(100, Math.round(Number(data.score) || 0))
      );
    }

    return NextResponse.json({ data });

  } catch {
    return NextResponse.json(
      { error: "The AI reply was not valid JSON. Try again." },
      { status: 502 }
    );
  }
}
