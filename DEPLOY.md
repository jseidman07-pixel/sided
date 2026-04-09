# Seided Deployment Runbook

## 1) Backend (Render)

1. Push this project to GitHub.
2. In Render, create a new **Blueprint** and point to the repo root.
3. Render will detect [`render.yaml`](/Users/jennaseidman/Documents/Claude/Projects/new buisness/render.yaml) and create `seided-api`.
4. In Render service env vars, set:
   - `ANTHROPIC_API_KEY`
   - `RENTCAST_API_KEY` (recommended)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_KEY`
   - `STRIPE_SECRET_KEY`
   - `STRIPE_PRICE_ID_PRO`
   - `APP_BASE_URL` (your frontend domain, e.g. `https://seided.ai`)
5. Confirm health:
   - `https://<your-render-domain>/api/health`

## 2) Supabase

1. Open Supabase SQL editor.
2. Run [`seided-api/supabase_schema.sql`](/Users/jennaseidman/Documents/Claude/Projects/new buisness/seided-api/supabase_schema.sql).
3. Verify `waitlist_leads` and `analytics_events` tables exist.

## 3) Frontend (Netlify)

1. Connect this repo to Netlify.
2. Netlify reads [`netlify.toml`](/Users/jennaseidman/Documents/Claude/Projects/new buisness/netlify.toml).
3. Edit `netlify.toml` and replace:
   - `https://YOUR-SEIDED-API-ON-RENDER.onrender.com`
   with your real Render API host.
4. Deploy.

## 4) Stripe checkout URLs

Set in backend env vars:

- `STRIPE_SUCCESS_URL=https://<frontend-domain>/Seided%20Sample%20Report.html?checkout=success`
- `STRIPE_CANCEL_URL=https://<frontend-domain>/Seided%20Landing%20Page.html#pricing`

## 5) Smoke test after deploy

1. `GET /api/health`
2. `POST /api/analyze` with a known address
3. `POST /api/waitlist` with test email
4. `POST /api/track` with a test event
5. Click **Get Full Report** and confirm Stripe redirect starts
