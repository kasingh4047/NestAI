# NestAI – Backend (AI design service)

Spring Boot 4.2 · Java 21 · Maven (wrapper included, no Maven install needed).

This first backend slice provides **AI interior design image generation** using the OpenAI Images API.
The rest of the app (accounts, projects, catalogue, budget) still runs on the frontend's mock data
until its phase.

## 1. Add your OpenAI API key (server only)

The key must never go in the frontend or in source control. Use **one** of these:

**Option A – environment variable** (current PowerShell window only):
```powershell
$env:OPENAI_API_KEY = "sk-..."
```

**Option B – local config file** (persists; ignored by git): create
`backend/config/application.properties` containing:
```properties
nestai.ai.openai-api-key=sk-...
```

Your OpenAI organisation may need to complete **API Organization Verification** in the OpenAI
dashboard before GPT Image models can be used. Each concept is one paid image request, so one
"Generate designs" click is **3 image requests**.

## 2. Run

```powershell
cd C:\Users\Ashok.K\Downloads\flowpilot\NestAI\backend
$env:Path = "$env:SystemRoot\System32\WindowsPowerShell\v1.0;$env:Path"   # the Maven wrapper needs this
.\mvnw.cmd spring-boot:run
```

The API listens on `http://127.0.0.1:8080` (this machine only). Start the frontend
(`npm run dev` in `../frontend`); the AI Design Studio shows **Live AI** when the backend is running
and the key is set, and **Demo mode** with the reason otherwise.

Run the tests (they use a local fake of the OpenAI API, so no key or credit is needed):
```powershell
.\mvnw.cmd test
```

## Settings (`src/main/resources/application.properties`)

| Property | Default | Notes |
|---|---|---|
| `nestai.ai.image-model` | `gpt-image-2.6-sunburst` | Any GPT Image model your account can use |
| `nestai.ai.image-size` | `1536x1024` | Landscape room view |
| `nestai.ai.image-quality` | `medium` | `low` is cheaper/faster for drafts; `high` for final renders |
| `nestai.ai.output-compression` | `85` | JPEG quality |
| `nestai.ai.request-timeout` | `PT3M` | Per image request |
| `nestai.ai.max-concurrent-jobs` | `2` | Extra requests get "try again in a minute" |
| `nestai.ai.storage-dir` | `storage` | Generated images are saved here (ignored by git) |
| `nestai.ai.partial-images` | `2` | Live previews streamed per image (0–3). Each preview adds a small extra cost; `0` turns live previews off |

## API

| Method | Path | Purpose |
|---|---|---|
| GET  | `/api/v1/ai/status` | `{ available, provider, model, reason }` (never returns the key) |
| POST | `/api/v1/rooms/{roomId}/designs/generate` | multipart: `request` (JSON brief) + optional `photo`; returns a job (202) |
| GET  | `/api/v1/generation-jobs/{jobId}` | `QUEUED → PROCESSING → COMPLETED / FAILED`, progress, per-variant previews, designs |
| GET  | `/api/v1/generation-jobs/{jobId}/events` | **Real-time** Server-Sent Events: a `job` event with the full status on every change |
| GET  | `/api/v1/design-images/{file}` | Generated JPEG |

## How generation works

- **Photo-based:** the room photo is checked by its content (JPEG/JFIF or PNG), resized to at most
  1536 px and re-encoded as PNG. This also removes EXIF metadata such as GPS location. It is then
  sent to OpenAI's image **edit** endpoint with instructions to keep the room's walls, windows,
  doors, ceiling and camera viewpoint and redesign only the interior.
- **Dimension-based:** a text prompt built from room type, size, style, palette, materials and budget.
- Each job creates three variants in parallel (Signature, Soft, Statement). A safety block or failure
  in one variant still returns the others, with a warning.
- **Real time:** requests use OpenAI streaming (`stream: true`, `partial_images`). Each partial preview
  is saved and pushed to the browser immediately over Server-Sent Events, so customers watch each
  concept sharpen into the final image. If the event connection drops, the browser falls back to polling.
  Partial previews are temporary and are deleted when the job expires (after an hour); final images are kept.
- Provider errors (bad key, no credit, safety block, rate limit) become clear customer-facing
  messages; details go to the server log only, and the key is never logged.

## Security notes for this stage

There is **no login on the API yet** (it arrives with Phase 2). To protect your AI credit, the server
binds to `127.0.0.1` only and limits concurrent jobs. Do not expose it to a network until authentication
is in place. Generated images are stored on local disk behind a small storage service, so cloud storage
can replace it later.

## Live online-store prices (Amazon.in, Flipkart)

The Shop Online page shows **sample prices** until a store's official partner API is configured here.
Credentials stay on this server; the browser never sees them.

| Store | API | Status of this connector |
|---|---|---|
| Amazon.in | **Amazon Creators API** (Amazon retired Product Advertising API 5.0; old PA-API keys no longer work) | Built from the current Creators API docs |
| Flipkart | Flipkart Affiliate API (product search) | Built to the long-standing v1.0 format. Flipkart's public docs page was offline when this was written; confirm the search URL in your affiliate dashboard |

### Amazon.in
1. Join Amazon Associates for **amazon.in**. The Creators API needs at least **10 qualifying sales in the past 30 days**.
2. In Associates Central, open **Tools > Creators API** and create a credential. Note the **Credential ID**, the **Credential Secret** and your **partner tag** (for example `yourtag-21`).
3. Put them in `backend/config/application.properties` (git-ignored), or set the environment variables
   `AMAZON_CREATORS_CREDENTIAL_ID`, `AMAZON_CREATORS_CREDENTIAL_SECRET` and `AMAZON_PARTNER_TAG`:
   ```properties
   nestai.ecommerce.amazon.credential-id=...
   nestai.ecommerce.amazon.credential-secret=...
   nestai.ecommerce.amazon.partner-tag=yourtag-21
   ```
4. India credentials are **version 3.2**, which uses the EU token endpoint `https://api.amazon.co.uk/auth/o2/token` (the default here). If sign-in fails, check the version shown for your credential. Amazon's own example uses `https://api.amazon.com/auth/o2/token`; to try that, set `nestai.ecommerce.amazon.token-url`.

Limits and rules this connector follows:
- New accounts start at 1 request per second and 8,640 requests per day.
- Offer data is cached for at most 1 hour (`nestai.ecommerce.cache-ttl`).
- The OAuth token is reused until it expires.
- Product links are used exactly as Amazon returns them, so you get credit for sales.
- Items whose manufacturer restricts advertised prices show "price on Amazon only".

### Flipkart
1. Register at affiliate.flipkart.com and generate an API token.
2. Add the affiliate ID and token:
   ```properties
   nestai.ecommerce.flipkart.affiliate-id=...
   nestai.ecommerce.flipkart.affiliate-token=...
   # only if your dashboard lists a different endpoint:
   # nestai.ecommerce.flipkart.search-url=https://affiliate-api.flipkart.net/affiliate/1.0/search.json
   ```

Restart the backend after any change. Each configured store then shows **Live** on Shop Online, and a "Live listings" section appears above the sample comparison tables.

Endpoints:
- `GET /api/v1/ecommerce/live/platforms`
- `GET /api/v1/ecommerce/live/search?q=sofa&platforms=amazon,flipkart`

If one store fails (for example because of rate limits or ineligibility), its error appears next to the other store's results. Errors are never cached.

## Free AI design images (Cloudflare Workers AI)

NestAI can draw design concepts for free with **Cloudflare Workers AI** (model `@cf/black-forest-labs/flux-1-schnell`).

**What the free plan gives you**
- Cloudflare's Workers Free plan includes 10,000 "neurons" of AI compute a day, reset at 00:00 UTC (5:30 AM IST). That is roughly 100+ images a day at the default settings, or 3 per Generate.
- Cloudflare states that this model keeps no copy of your data ("zero data retention").

**Limitation:** this free model draws from a text description only (room type, size, style, palette, notes). It cannot redesign an uploaded room photo. The studio explains this and keeps photos with the brief.

**Setup**
1. Create a free account at dash.cloudflare.com.
2. Go to **AI > Workers AI** and choose **Use REST API**. Copy your **Account ID** (32 characters) and create an API token with **Workers AI - Read** and **Workers AI - Edit** permissions.
3. From the `backend` folder, run:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\set-cloudflare-ai.ps1
   ```
   It asks for the Account ID, then the token (typed hidden). It updates only those two lines in `config/application.properties`.
4. Restart the backend. The AI Design Studio then shows **Live AI · Cloudflare Workers AI (free)**.

**Choosing the service:** `nestai.ai.provider=auto` (the default) uses OpenAI when an OpenAI key is set, otherwise Cloudflare. To force one, set `openai` or `cloudflare`.

**When the daily allowance is used up**, generation fails with a message that it resets at 5:30 AM IST. Nothing is charged on the Free plan.

## AI design images with Google Gemini

NestAI can generate designs with Google Gemini (`gemini-nano-banana-2.1`). Unlike the free Cloudflare option, Gemini can **redesign an uploaded room photo**. It keeps the walls, windows and viewpoint and restyles the interior.

**Cost:** Google's pricing page lists image output as **not available on the free tier**. It is billed at roughly $0.034 (about ₹3) per 1K image, so one Generate (3 concepts) costs about ₹10. New Google Cloud accounts may have free-trial credits that cover this.

**Setup**
1. Go to aistudio.google.com and choose **Get API key**. Create a key, and set up billing (or free-trial credits) on its Google project.
2. From the `backend` folder, in Command Prompt, run:
   ```
   %SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe -ExecutionPolicy Bypass -File .\set-gemini-key.ps1
   ```
   Paste the key; typing is hidden. Only the Gemini line in `config/application.properties` changes.
3. Restart the backend. The studio shows **Live AI · Google Gemini**.

**Which service is used:** with `nestai.ai.provider=auto`, the backend uses the first configured service in this order: OpenAI, Gemini, Cloudflare. Set `nestai.ai.provider=gemini` to force Gemini.

**Notes**
- The connector uses the Gemini Interactions API (`POST /v1beta/interactions`, `Api-Revision: 2026-05-20`).
- Google's docs don't show the exact error format, so error messages are best-effort. If generation fails, the backend log shows Google's reason.
- If the account has no billing, the studio says that image generation isn't in Gemini's free tier.
