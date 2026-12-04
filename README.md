# Shortlist

Search live jobs, score each against your resume, draft cover letters / resume tweaks / outreach emails, and track applications. No database; data lives in your browser.

## Deploy on Netlify
1. Push this folder to GitHub (it must be the repo root) and import it in Netlify. Build settings are read from `netlify.toml`.
2. Site configuration > Environment variables: add `ANTHROPIC_API_KEY`. Optionally add `APP_PASSCODE` so strangers can't spend your API credit.
3. Deploy. Open Profile, paste your resume, then search.

## Run locally
    cp .env.example .env.local   # add your key
    npm install && npm run dev

Job sources: Remotive and Arbeitnow (free, no keys). Add more in `src/app/api/jobs/route.ts`.
Netlify's default function timeout is 10s; the default model is fast enough. Use `ANTHROPIC_MODEL` to change it.
