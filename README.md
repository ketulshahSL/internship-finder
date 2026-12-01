# Internship Finder

AI-assisted internship discovery, resume parsing, cover letters, live job feeds, auth, and a safe apply agent for college students.

## Features

### Discovery & ranking
- Student profile (skills, preferences, bio, resume)
- Match scoring 0–100 with reasons
- **Live job feeds**: Remotive + Greenhouse public boards (Stripe, Airbnb, Figma, …), filtered for intern / early-career roles
- Demo listings always available as fallback

### AI helpers
- Resume PDF/TXT parse + skill extraction (`/api/parse-resume`)
- Tailored cover letters (`/api/generate-cover-letter`) — OpenAI-compatible when `OPENAI_API_KEY` is set
- Form field map for applications (`/api/form-fill`)

### Apply flow
- Application tracker (status + notes)
- **Apply Agent**: prepare materials → review → open official form → confirm applied
- **Playwright fill helper** (local): fills fields from a map, **never submits**

### Auth & data
- Optional **Supabase** auth (password + magic link) + cloud profile/apps
- Works offline with localStorage when Supabase is not configured

## Quick start

```bash
cd internship-finder
cp .env.example .env.local
npm install
npm run dev
```

Open http://localhost:3000

### Optional env

| Variable | Purpose |
|----------|---------|
| `OPENAI_API_KEY` | Cover letters, smart resume parse, form-fill |
| `OPENAI_BASE_URL` / `OPENAI_MODEL` | Compatible APIs (e.g. xAI) |
| `NEXT_PUBLIC_SUPABASE_URL` | Auth + DB |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser client |

### Supabase

1. Create a project  
2. Run `supabase/schema.sql` in the SQL editor  
3. Enable Email provider  
4. Add URL + anon key to `.env.local`  
5. Sign in at `/auth`

## Live jobs

`GET /api/jobs?live=1&mock=1` merges:
- Remotive remote software jobs matching intern-like keywords  
- Greenhouse boards: stripe, airbnb, figma, discord, cloudflare, databricks, notion, robinhood, spotify  

Toggle **Live feeds** on the Internships page. Credit Remotive when displaying their listings (link to their URL).

## Form-fill helper (local only)

```bash
npm install -D playwright
npx playwright install chromium

# 1) Call POST /api/form-fill with profile (+ optional page HTML) → save JSON
# 2) Run:
node scripts/playwright-fill-helper.mjs --url "https://company.com/apply" --map scripts/sample-fill-map.json
```

The script fills inputs and leaves the browser open. **You** click Submit after review.

## Project layout

```
src/app/
  auth/                 # Sign in / sign up / magic link
  api/jobs/             # Live + demo listings
  api/parse-resume/
  api/generate-cover-letter/
  api/form-fill/
  apply-agent/          # Guided apply flow
  internships/          # Ranked list + detail
  applications/
  profile/
  dashboard/
src/lib/jobs/sources.ts # Remotive + Greenhouse adapters
scripts/playwright-fill-helper.mjs
supabase/schema.sql
```

## Design choices

- No silent auto-submit to third-party ATS (ToS + CAPTCHA + ban risk).
- Ranking is transparent and runs client-side so you can tune it.
- Demo mode needs zero API keys.
