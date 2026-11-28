# Deploying VERALICA ERP 100% Free on Vercel + Neon / Supabase Postgres

Your **VERALICA ERP** full-stack app (Website, Super Admin Console, Healthcare & Business Workspaces, GST Invoices, 80mm Slips, and Persistent Logo Uploads) runs natively on **Vercel** at **$0/month**.

## Step 1 — Create a Free Cloud PostgreSQL Database (2 minutes)
1. Sign up free at **https://neon.tech** (or **https://supabase.com**).
2. Create a new project (e.g., `veralica-erp`) and copy your **PostgreSQL Connection String** (`DATABASE_URL`), which looks like:
   `postgresql://user:password@ep-xxxx.us-east-2.aws.neon.tech/neondb?sslmode=require`

## Step 2 — Deploy to Vercel
1. Push this project folder to a GitHub repository (or import via Vercel CLI: `npx vercel --prod`).
2. In **Vercel Dashboard → Project Settings → Environment Variables**, add:
   - `DATABASE_URL` = *(paste your Neon/Supabase Postgres URL)*
   - `JWT_SECRET` = *(any strong random secret string, e.g. `veralica-prod-secret-2026`)*
   - `VITE_MAIN_SITE_URL` = *(optional: your main VERALICA website URL, e.g. `https://veralica.com`)*
3. Click **Deploy**!
   - Vercel automatically runs `client/` build, deploys the Express API to `/api/index.js`, creates all PostgreSQL tables on the first request, and seeds your default Super Admin & demo workspaces automatically.

## Step 3 — Sign In & Manage Everything
- Open your live Vercel URL (e.g. `https://veralica-erp.vercel.app`)
- Click **Sign In** and use your private Super Admin account:
  - **Super Admin**: `superadmin@medbiz.com` / `super123`
  - **Healthcare Demo**: `clinic@medbiz.com` / `clinic123`
  - **Business Demo**: `retail@medbiz.com` / `retail123`
