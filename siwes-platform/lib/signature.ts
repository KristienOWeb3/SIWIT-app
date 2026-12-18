/**
 * Drawn signatures for weekly sign-offs.
 *
 * The signature pad saves a PNG as a data URL. We keep it in Postgres (a few
 * kilobytes to a few dozen) so a signed week and the printed logbook never
 * depend on a separate file store.
 */

const PREFIX = "data:image/png;base64,";
const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Largest drawn signature we accept, in bytes of PNG. */
export const SIGNATURE_MAX_BYTES = 150_000;
/** Same limit as a data URL, which is what the database column checks. */
export const SIGNATURE_MAX_CHARS = PREFIX.length + Math.ceil(SIGNATURE_MAX_BYTES / 3) * 4;

export type SignatureCheck = { ok: true; image: string } | { ok: false; message: string };

export function checkSignature(value: unknown): SignatureCheck {
  if (typeof value !== "string" || !value.startsWith(PREFIX)) {
    return { ok: false, message: "Draw your signature to sign the week." };
  }
  const data = value.slice(PREFIX.length);
  if (value.length > SIGNATURE_MAX_CHARS) return { ok: false, message: "That signature is too large. Clear it and sign again." };
  if (data.length < 40 || data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    return { ok: false, message: "That signature couldn't be read. Clear it and sign again." };
  }
  const bytes = Buffer.from(data, "base64");
  if (!PNG_MAGIC.every((byte, index) => bytes[index] === byte)) {
    return { ok: false, message: "That signature couldn't be read. Clear it and sign again." };
  }
  return { ok: true, image: value };
}
