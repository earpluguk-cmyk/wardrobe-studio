# My Wardrobe — free image-rendering prototype

This is an isolated prototype for turning a flat clothing product photo into a more dimensional, studio-style image.

## Important

- This is **not** a true 3D model. It produces a new static image.
- It uses Cloudflare Workers AI model `@cf/runwayml/stable-diffusion-v1-5-img2img`.
- Cloudflare documents this as image-to-image and currently lists the model at $0.00 per step. Workers AI's Free plan has a daily allowance; requests stop when the free allowance/limits are exceeded. Check the current account dashboard before use.
- The model may alter fine details, particularly logos and lettering. Review each result before saving it.
- This Worker is separate from the existing `wardrobe-product-importer` Worker. Do not overwrite that Worker.

## Deploy

1. In Cloudflare Dashboard, open **Workers & Pages** and create a new Worker named `my-wardrobe-free-image-renderer`.
2. Paste the contents of `worker.js` into its editor and deploy.
3. In the Worker settings, add a **Workers AI** binding with variable name exactly `AI`.
4. Copy the new Worker URL. Do not put Cloudflare API tokens in the website.
5. The website can then POST JSON `{ "imageBase64": "..." }` to this Worker. It returns a PNG.

The front-end integration is intentionally not enabled until the Worker has been deployed and tested. This keeps the live wardrobe app unchanged if the AI model, binding or free allowance is unavailable.
