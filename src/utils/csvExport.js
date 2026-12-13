/**
 * Neutraliza caracteres iniciales peligrosos (=, +, -, @, \t, \r)
 * para prevenir CSV / Formula Injection (CWE-1236) al abrir reportes en Excel o Calc.
 */
export function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  const trimmedStart = str.replace(/^[\s\u00A0]+/, '');
  if (/^[=+\-@\t\r]/.test(trimmedStart)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Escapa comillas, comas y saltos de línea según el estándar RFC 4180.
 */
function escapeCsvField(value) {
  const safe = sanitizeCsvCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Dispara la descarga del archivo CSV con codificación UTF-8 BOM.
 */
function triggerCsvDownload(filename, csvContent) {
  const blob = new Blob(['\uFEFF' + csvContent], {
    type: 'text/csv;charset=utf-8;',
  });

  const safeFilename =
    typeof filename === 'string' && filename.trim()
      ? filename.trim().endsWith('.csv')
        ? filename.trim()
        : `${filename.trim()}.csv`
      : 'reporte_eventosAD.csv';

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', safeFilename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Exporta un arreglo de objetos a CSV seguro (usado por AdminDashboard.jsx).
 */
export function exportToCsv(filename, rows) {
  if (!Array.isArray(rows) || rows.length === 0) return;

  const headersSet = new Set();
  rows.forEach((row) => {
    if (row && typeof row === 'object') {
      Object.keys(row).forEach((key) => headersSet.add(key));
    }
  });
  const headers = Array.from(headersSet);
  if (headers.length === 0) return;

  const csvLines = [
    headers.map(escapeCsvField).join(','),
    ...rows.map((row) => headers.map((h) => escapeCsvField(row?.[h])).join(',')),
  ];

  triggerCsvDownload(filename, csvLines.join('\r\n'));
}

/**
 * Exportación CSV compatible con BillingDashboard.jsx.
 * Soporta firmas:
 *  - downloadSafeCSV(filename, rows)
 *  - downloadSafeCSV(rows, filename)
 *  - downloadSafeCSV(headers, rows, filename)
 */
export function downloadSafeCSV(arg1, arg2, arg3) {
  // Firma de 3 argumentos: (headers, rowsMatrix, filename)
  if (Array.isArray(arg1) && Array.isArray(arg2)) {
    const headerLine = arg1.map(escapeCsvField).join(',');
    const bodyLines = arg2.map((row) =>
      Array.isArray(row)
        ? row.map(escapeCsvField).join(',')
        : arg1.map((h) => escapeCsvField(row?.[h])).join(',')
    );
    triggerCsvDownload(arg3, [headerLine, ...bodyLines].join('\r\n'));
    return;
  }

  // Firma de 2 argumentos: (rows, filename)
  if (Array.isArray(arg1)) {
    exportToCsv(arg2, arg1);
    return;
  }

  // Firma de 2 argumentos: (filename, rows)
  exportToCsv(arg1, arg2);
}

export default downloadSafeCSV;