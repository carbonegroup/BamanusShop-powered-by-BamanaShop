/**
 * POST /functions/v1/decode-receipt
 * Body: { imageBase64: string, mimeType?: "image/jpeg" | "image/png" }
 *
 * Décode une photo de reçu côté serveur (aucune bibliothèque native ajoutée
 * à l'application mobile), puis vérifie le code via verify_receipt_code avec
 * le JWT de l'utilisateur : le reçu n'est renvoyé que si ses droits le
 * permettent (propriétaire, vendeur de la boutique ou admin).
 */
import { Buffer } from "node:buffer";
import { createClient } from "npm:@supabase/supabase-js@2";
import jsQR from "npm:jsqr@1.4.0";
import jpeg from "npm:jpeg-js@0.4.4";
import pngjs from "npm:pngjs@7.0.0";
import { corsHeaders, json, methodNotAllowed } from "../_shared/http.ts";

const { PNG } = pngjs;
const MAX_BASE64_LENGTH = 8_000_000;

function decodeImage(
  bytes: Uint8Array,
  mimeType: string,
): { data: Uint8ClampedArray; width: number; height: number } {
  if (mimeType === "image/png") {
    const png = PNG.sync.read(Buffer.from(bytes));
    return {
      data: new Uint8ClampedArray(png.data),
      width: png.width,
      height: png.height,
    };
  }

  const jpegImage = jpeg.decode(Buffer.from(bytes), {
    useTArray: true,
    formatAsRGBA: true,
  });
  return {
    data: new Uint8ClampedArray(jpegImage.data),
    width: jpegImage.width,
    height: jpegImage.height,
  };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (request.method !== "POST") return methodNotAllowed();

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const authorization = request.headers.get("Authorization");

  if (!supabaseUrl || !anonKey) {
    return json({ error: "server_not_configured" }, 500);
  }
  if (!authorization) return json({ error: "unauthorized" }, 401);

  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) return json({ error: "unauthorized" }, 401);

  let body: { imageBase64?: string; mimeType?: string };
  try {
    body = (await request.json()) as { imageBase64?: string; mimeType?: string };
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (
    typeof body.imageBase64 !== "string" ||
    body.imageBase64.length === 0 ||
    body.imageBase64.length > MAX_BASE64_LENGTH
  ) {
    return json({ error: "invalid_image" }, 400);
  }

  const dataUrlMatch = body.imageBase64.match(
    /^data:(image\/(?:jpeg|jpg|png));base64,/i,
  );
  const mimeType = (
    dataUrlMatch?.[1] ??
    body.mimeType ??
    "image/jpeg"
  ).toLowerCase();
  const base64 = body.imageBase64.replace(/^data:image\/[a-z+]+;base64,/i, "");

  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  } catch {
    return json({ error: "invalid_base64" }, 400);
  }

  let image: { data: Uint8ClampedArray; width: number; height: number };
  try {
    image = decodeImage(
      bytes,
      mimeType === "image/png" ? "image/png" : "image/jpeg",
    );
  } catch {
    return json({ error: "unsupported_image" }, 422);
  }

  const qr = jsQR(image.data, image.width, image.height, {
    inversionAttempts: "attemptBoth",
  });

  if (!qr || !qr.data) {
    return json(
      {
        error: "qr_not_found",
        message:
          "Aucun QR code lisible sur la photo. Rapprochez-vous et évitez les reflets.",
      },
      422,
    );
  }

  const { data, error } = await supabase.rpc("verify_receipt_code", {
    p_code: qr.data,
  });

  if (error) {
    return json(
      { error: "receipt_not_verified", message: error.message },
      422,
    );
  }

  return json({ verified: true, qrPayload: qr.data, receipt: data });
});
