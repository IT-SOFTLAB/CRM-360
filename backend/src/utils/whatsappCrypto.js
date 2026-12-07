const crypto = require("crypto");

const ALGORITHM = "aes-256-gcm";

function getKey() {
  const rawKey = process.env.WHATSAPP_ENCRYPTION_KEY;
  if (!rawKey) {
    throw new Error("WHATSAPP_ENCRYPTION_KEY is not configured in .env");
  }
  // Normalize any length secret into an exact 32-byte AES-256 key
  return crypto.createHash("sha256").update(String(rawKey)).digest();
}

function encrypt(plainText) {
  if (!plainText) return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plainText), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decrypt(cipherText) {
  if (!cipherText) return null;
  const parts = String(cipherText).split(":");
  if (parts.length !== 3) return cipherText; // Fallback if unencrypted legacy value
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    getKey(),
    Buffer.from(ivHex, "hex")
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function verifyWebhookSignature(rawBodyBuffer, signatureHeader, appSecret) {
  if (!appSecret) return true; // Skip only if no app secret is configured
  if (!signatureHeader || !rawBodyBuffer) return false;

  const expected =
    "sha256=" +
    crypto
      .createHmac("sha256", appSecret)
      .update(rawBodyBuffer)
      .digest("hex");

  const sigBuf = Buffer.from(signatureHeader);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

module.exports = {
  encrypt,
  decrypt,
  verifyWebhookSignature,
};