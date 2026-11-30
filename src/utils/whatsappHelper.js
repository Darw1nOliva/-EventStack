export function openSafeWhatsApp({ codigoPais, telefono, nombre, apellido, id }) {
  const cleanCode = String(codigoPais || '').replace(/\D/g, '');
  const cleanPhone = String(telefono || '').replace(/\D/g, '');
  const eventName = import.meta.env.VITE_EVENT_NAME || 'EventStack 2026';

  const message = `¡Hola ${nombre} ${apellido}! Tu inscripción a ${eventName} está CONFIRMADA. Tu código de pase es *${id}*. Presenta tu código QR en la entrada.`;
  const waUrl = `https://wa.me/${cleanCode}${cleanPhone}?text=${encodeURIComponent(message)}`;

  window.open(waUrl, '_blank', 'noopener,noreferrer');
  return waUrl;
}