# Scorepath AI Tutor — setup guide

The website stays on GitHub Pages. The AI endpoint runs as a separate Cloudflare Worker so the OpenAI API key is never sent to the browser or committed to GitHub.

## Files
- `worker/index.js`: API proxy with input checks, origin checks, a tutor access code, and a small per-isolate request limit.
- `wrangler.toml`: Worker settings.
- `index.html`: website UI. It must be configured with the deployed Worker URL before the chat can work.

## Before you start
Ask a parent or guardian to help with the Cloudflare and OpenAI accounts and review API billing. ChatGPT subscriptions and API billing are separate. Set a small usage budget/alert in the API account if available. Never put an API key in GitHub, the website HTML, or a browser setting.

## Deploy the Worker
1. Create/sign in to a Cloudflare account with a parent or guardian's help.
2. Install Node.js LTS on your Windows computer if it is not installed.
3. Open PowerShell in your local clone of this repository.
4. Run `npm install -g wrangler` and then `wrangler login`.
5. From the repository root, run `wrangler deploy`.
6. Cloudflare will show a Worker URL like `https://scorepath-sat-tutor.<your-subdomain>.workers.dev`. Keep it private until configured.

## Add secrets in Cloudflare
In Cloudflare Dashboard → Workers & Pages → scorepath-sat-tutor → Settings → Variables and Secrets:
- Add a **Secret** named `OPENAI_API_KEY` with the API key created in the OpenAI API platform.
- Add a **Secret** named `TUTOR_ACCESS_CODE` with a long, unique access code. Do not reuse a password.
- Keep `ALLOWED_ORIGIN` as a normal variable and set it to the exact origin shown in the browser address bar for the published GitHub Pages site. For a project site, the page URL includes `/SAT_Study_Planner_March27/`, but the origin is only `https://kavishff248.github.io`.
- Optional: set `OPENAI_MODEL` as a normal variable to a model enabled for the API account.

Save and deploy the Worker after adding secrets.

## Connect the website
1. Open `index.html` in your repository.
2. Find `const TUTOR_API_URL =` near the tutor JavaScript.
3. Replace the placeholder with the Worker base URL, for example `https://scorepath-sat-tutor.<your-subdomain>.workers.dev` (no trailing slash).
4. Commit the change and wait for GitHub Pages to publish.
5. Open the website, enter the tutor access code, and send a simple test question.

## Test
- Open `https://YOUR-WORKER-URL/health`; it should return a small JSON status response.
- The tutor should work only from the exact allowed GitHub Pages origin and with the access code.
- If the website is still not live on GitHub Pages, enable Pages first and check the exact site origin before testing.

## Security notes
- The Worker never returns the OpenAI API key.
- The access code is entered into the page by the user and sent over HTTPS; anyone who learns that code could use the tutor.
- The in-memory request limit is best-effort per running Worker instance, not a global billing cap. Before sharing the site publicly, add a Cloudflare rate-limiting/WAF rule for `/api/tutor` and set a strict API spending limit/alert. Do not treat the local limit as protection against all abuse.
- This starter does not store conversations on a server. Chat history exists only in the open page.
- The Worker uses the OpenAI Responses API with `store: false`. Review OpenAI's current data controls and account terms before sending personal information.
- Do not upload student IDs, private school records, or other sensitive data to the tutor.

## Official documentation
- OpenAI API quickstart: https://platform.openai.com/docs/quickstart
- OpenAI Responses API: https://platform.openai.com/docs/api-reference/responses
- Cloudflare Worker secrets: https://developers.cloudflare.com/workers/configuration/secrets/
- Cloudflare Wrangler: https://developers.cloudflare.com/workers/wrangler/
