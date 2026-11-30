import { ref, uploadBytes } from 'firebase/storage';
import { storage } from '../config/firebase';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export async function uploadSafeReceipt(inscripcionId, file) {
  if (!file) throw new Error('No se seleccionó ningún archivo.');
  if (!ALLOWED_MIME_TYPES.includes(file.type)) {
    throw new Error('Formato no permitido. Solo se aceptan imágenes JPG, PNG o WEBP.');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error('La imagen excede el límite máximo de 5 MB.');
  }

  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
  const path = `comprobantes/${inscripcionId}/respaldo_${Date.now()}.${ext}`;
  await uploadBytes(ref(storage, path), file, { contentType: file.type });
  return path;
}