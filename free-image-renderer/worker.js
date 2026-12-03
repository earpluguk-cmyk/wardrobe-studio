/**
 * My Wardrobe — free image-to-image clothing render prototype.
 *
 * Deploy as a SEPARATE Cloudflare Worker. Do not replace the existing
 * wardrobe-product-importer Worker.
 *
 * In the Worker settings, add a Workers AI binding:
 *   Variable name: AI
 *
 * Free-tier usage is subject to Cloudflare's daily Workers AI allowance.
 */
const MODEL = "@cf/runwayml/stable-diffusion-v1-5-img2img";
const ALLOWED_ORIGIN = "https://earpluguk-cmyk.github.io";
const MAX_INPUT_BYTES = 8 * 1024 * 1024;

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin",
  };
}

function json(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...headers, "Content-Type": "application/json; charset=utf-8" },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const headers = cors(origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") {
      return json({ success: false, error: "Use POST to render a clothing image." }, 405, headers);
    }
    if (!env.AI || typeof env.AI.run !== "function") {
      return json({ success: false, error: "Workers AI binding named AI is not configured." }, 503, headers);
    }

    try {
      const body = await request.json();
      const encoded = String(body.imageBase64 || "").replace(/^data:image\/[^;]+;base64,/, "");
      if (!encoded) return json({ success: false, error: "No clothing image was supplied." }, 400, headers);

      const binary = atob(encoded);
      if (binary.length > MAX_INPUT_BYTES) {
        return json({ success: false, error: "Image is too large. Please use an image under 8 MB." }, 413, headers);
      }
      const image = new Array(binary.length);
      for (let i = 0; i < binary.length; i++) image[i] = binary.charCodeAt(i);

      const prompt = [
        "Create a premium photorealistic 3D-style studio product photograph of the exact same clothing item shown in the input image.",
        "Preserve the garment identity, exact colour, silhouette, proportions, construction, seams, ribbing, texture, logos, lettering and every visible detail.",
        "Keep the same viewing angle and orientation as the input photograph. If the input shows the back, show the back.",
        "Give the garment believable soft volume, natural fabric folds, subtle dimensional depth and realistic soft studio shadows.",
        "Isolated on a clean warm off-white background, centred, full garment visible, luxury minimalist ecommerce product photography.",
        "Do not add a person, mannequin, hanger, props, labels, extra text, extra logos or extra garment details."
      ].join(" ");

      const result = await env.AI.run(MODEL, {
        prompt,
        negative_prompt: "person, model, mannequin, hanger, extra garment, altered logo, misspelled text, changed colour, changed design, cropped garment, props, watermark, border",
        image,
        width: 768,
        height: 1024,
        num_steps: 20,
        strength: 0.32,
        guidance: 7.5,
      });

      return new Response(result, {
        status: 200,
        headers: {
          ...headers,
          "Content-Type": "image/png",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch (error) {
      return json({
        success: false,
        error: "The free image renderer could not complete this request.",
        detail: String(error && error.message ? error.message : error).slice(0, 240),
      }, 502, headers);
    }
  },
};
