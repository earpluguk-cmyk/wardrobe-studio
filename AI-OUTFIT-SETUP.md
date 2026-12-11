# My Wardrobe AI outfit display setup

The app's Photo 2 editor now includes an optional AI generation button. The image worker is separate from GitHub Pages so the Cloudflare AI binding and access token are never placed in the public app source.

## Deploy the Worker

1. Sign in to Cloudflare and open **Workers & Pages**.
2. Create a Worker named `my-wardrobe-ai-outfit`.
3. Open its code editor and paste the complete contents of `ai-outfit-worker.js` from this repository.
4. Open **Settings → Bindings**, add a **Workers AI** binding named exactly `AI`, and deploy.
5. Open **Settings → Variables and Secrets**. Add a secret named `AI_ACCESS_TOKEN`. Choose a long random token and save it. Redeploy if Cloudflare asks.
6. Copy the Worker `workers.dev` URL.

## Connect My Wardrobe

1. Open My Wardrobe → Settings → AI outfit display.
2. Paste the Worker URL.
3. Paste the same token you saved as `AI_ACCESS_TOKEN`.
4. Save connection, then test connection.

## How generation works

- Photo 1 remains your normal outfit photograph.
- Photo 2 can still be uploaded manually, or generated.
- The app sends up to four separate, high-quality product reference images. When more than four products are selected, it groups the selected products into clearly labelled clothing, bottoms, footwear and accessories boards so every selected wardrobe ID is represented.
- The Worker validates that the reference boards account for every selected wardrobe item before calling Cloudflare Workers AI FLUX.2 Klein 4B. The original outfit photo and previous generated photos are not sent to the Worker.
- Boutique presentation is described in the prompt; product identity comes only from the selected wardrobe photographs. The Worker does not use an external product template.
- The generated image is returned to the editor. It is only saved to your outfit when you press the existing Save button.

The Worker accepts requests only from the GitHub Pages origin and requires the secret token. The Cloudflare Workers AI Free plan currently includes 10,000 Neurons per day; when the free daily allowance is exhausted, generation requests fail rather than intentionally switching to paid usage. Check Cloudflare's current pricing before enabling the service.

## Privacy and limits

Selected clothing photos are sent to Cloudflare for image generation. Only the selected outfit's item photos are included; the app's full wardrobe database is not uploaded. AI may still alter garment details, so review each result before saving. The style reference is embedded in the Worker source.
