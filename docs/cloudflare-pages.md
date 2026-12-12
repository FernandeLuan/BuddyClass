# Cloudflare Pages — Buddy Class

## Build settings
- Framework preset: Vite
- Production branch: main
- Build command: npm run build
- Build output directory: dist
- Root directory: /

## Environment variables
Set these in Cloudflare Pages > Settings > Environment variables, for Production and Preview:
- VITE_SUPABASE_URL = https://nbtyuqpuwxlqzjmemgcf.supabase.co
- VITE_SUPABASE_PUBLISHABLE_KEY = the project's sb_publishable_... key

The publishable key is designed for browser use. Never add a Supabase secret key, service_role key, database password, or personal access token to Vite variables.

## Connect GitHub
1. Open Cloudflare Dashboard > Workers & Pages > Create > Pages > Connect to Git.
2. Authorize GitHub if prompted and select FernandeLuan/BuddyClass.
3. Use the build settings above and deploy.
4. Add the environment variables before triggering the first production build if possible.

The Cloudflare account connection and deployment must be completed by the account owner in the Cloudflare dashboard. No Cloudflare credentials are stored in this repository.
