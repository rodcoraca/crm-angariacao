type MetaOAuthPayload = {
  nonce: string;
  empresaId: string;
  actorAuthUserId: string;
  expiresAt: string;
  redirectUri: string;
};

function base64UrlEncodeBytes(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(value: string) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(normalized + padding);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function textBytes(value: string) {
  return new TextEncoder().encode(value);
}

export async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", textBytes(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function hmacSha256(secret: string, value: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    textBytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, textBytes(value));
  return base64UrlEncodeBytes(new Uint8Array(signature));
}

export async function buildMetaOAuthState(
  secret: string,
  payload: MetaOAuthPayload
) {
  const encodedPayload = base64UrlEncodeBytes(
    textBytes(JSON.stringify(payload))
  );
  const signature = await hmacSha256(secret, encodedPayload);
  return `${encodedPayload}.${signature}`;
}

export async function verifyMetaOAuthState(
  secret: string,
  state: string
): Promise<MetaOAuthPayload | null> {
  const parts = state.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;

  const [encodedPayload, signature] = parts;
  const expected = await hmacSha256(secret, encodedPayload);

  if (signature.length !== expected.length) return null;

  let mismatch = 0;
  for (let index = 0; index < signature.length; index += 1) {
    mismatch |= signature.charCodeAt(index) ^ expected.charCodeAt(index);
  }
  if (mismatch !== 0) return null;

  try {
    const json = new TextDecoder().decode(base64UrlDecode(encodedPayload));
    return JSON.parse(json) as MetaOAuthPayload;
  } catch {
    return null;
  }
}
