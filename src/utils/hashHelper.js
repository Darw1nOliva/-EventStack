/**
 * Genera un hash SHA-256 en formato hexadecimal minúsculo (64 caracteres)
 * utilizando la Web Crypto API nativa del navegador.
 * Compatible con la validación ^[a-f0-9]{64}$ de firestore.rules.
 */
export async function sha256Text(text) {
  const normalized = String(text ?? '');
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const sha256 = sha256Text;
export const hashSHA256 = sha256Text;
export const hashText = sha256Text;
export const hashString = sha256Text;

export default sha256Text;