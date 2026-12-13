const MESES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

function parseLocalDate(isoDateStr) {
  if (!isoDateStr || typeof isoDateStr !== 'string') return null;
  const parts = isoDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  return { year: parts[0], month: parts[1] - 1, day: parts[2] };
}

export function formatEventDateRange(fechaInicio, fechaFin) {
  const start = parseLocalDate(fechaInicio);
  if (!start) return '';

  const end = parseLocalDate(fechaFin) || start;

  const isSameDay =
    start.year === end.year &&
    start.month === end.month &&
    start.day === end.day;

  if (isSameDay) {
    return `${start.day} de ${MESES_ES[start.month]} de ${start.year}`;
  }

  if (start.year === end.year && start.month === end.month) {
    return `${start.day} – ${end.day} de ${MESES_ES[start.month]} de ${start.year}`;
  }

  if (start.year === end.year) {
    return `${start.day} de ${MESES_ES[start.month]} — ${end.day} de ${MESES_ES[end.month]} de ${start.year}`;
  }

  return `${start.day} de ${MESES_ES[start.month]} de ${start.year} — ${end.day} de ${MESES_ES[end.month]} de ${end.year}`;
}
