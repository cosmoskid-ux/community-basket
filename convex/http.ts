import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { auth } from "./auth";

const http = httpRouter();
auth.addHttpRoutes(http);

const allowedOrigin = "https://cosmoskid-ux.github.io";
function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

http.route({
  path: "/uploadProductImage",
  method: "OPTIONS",
  handler: httpAction(async (_ctx, request) => {
    if (request.headers.get("Origin") !== allowedOrigin) {
      return new Response("Origin not allowed", { status: 403 });
    }
    return new Response(null, { status: 204, headers: corsHeaders() });
  })
});

http.route({
  path: "/uploadProductImage",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const origin = request.headers.get("Origin");
    if (origin !== allowedOrigin) {
      return new Response(JSON.stringify({ error: "Origin not allowed" }), {
        status: 403,
        headers: { ...corsHeaders(), "Content-Type": "application/json" }
      });
    }

    const identity = await ctx.auth.getUserIdentity();
    if (!identity) {
      return new Response(JSON.stringify({ error: "You must be signed in to upload a product photo." }), {
        status: 401,
        headers: { ...corsHeaders(), "Content-Type": "application/json" }
      });
    }

    const contentType = request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (!["image/jpeg", "image/png", "image/webp"].includes(contentType)) {
      return new Response(JSON.stringify({ error: "Choose a JPG, PNG, or WebP image." }), {
        status: 415,
        headers: { ...corsHeaders(), "Content-Type": "application/json" }
      });
    }

    const image = await request.blob();
    if (image.size === 0 || image.size > 20 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "The image must be between 1 byte and 20 MB." }), {
        status: 413,
        headers: { ...corsHeaders(), "Content-Type": "application/json" }
      });
    }

    const storageId = await ctx.storage.store(new Blob([image], { type: contentType }));
    return new Response(JSON.stringify({ storageId }), {
      status: 200,
      headers: { ...corsHeaders(), "Content-Type": "application/json" }
    });
  })
});

export default http;
