# Render, Vercel and Supabase

NEXORA uses SQLite by default. Setting DATABASE_URL selects PostgreSQL. NEXORA creates its own nexora schema at startup. Attachments, recordings and generated deliverables are stored in that database and count against the database quota. Use a single Render instance.

1. Create a Supabase project. Copy its Session pooler connection string from Connect.
2. Create a Render web service using the repository root. Use Node 24.12 or newer, build command `npm ci --include=dev && npm run build`, start command `npm start`, and health path `/health`.
3. Set Render environment variables HOST=0.0.0.0, NODE_ENV=production, DATABASE_URL, ORIGIN, MASTER_KEY and SIGNUP_CODE. Render sets PORT. Set ORIGIN to the exact production Vercel HTTPS origin. Generate a persistent MASTER_KEY with 32 random bytes encoded in base64. Store the database URL and master key exclusively on the backend and in a secret manager.
4. Set the external rewrite destinations in vercel.json to your Render hostname. Deploy the Vercel project from the repo root. Verify /health returns ok and /api/session returns a JSON session.
5. Set EXPO_PUBLIC_NEXORA_URL to the Vercel origin for production mobile builds.

A PostgreSQL deployment starts with an empty workspace. Existing SQLite data stays local. Back up the PostgreSQL database separately and retain the matching MASTER_KEY. Render Free can sleep while idle, and Vercel's proxy can close long-lived requests. The browser reconnects event streams after disconnects.
