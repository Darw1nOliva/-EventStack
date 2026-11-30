export function sanitizeCsvCell(val) {
  let str = String(val ?? '').replace(/\r?\n/g, ' ');
  // Remediación F-03: neutralizar fórmulas peligrosas en Excel / Calc
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

export function downloadSafeCSV(filename, rows) {
  const csvContent =
    '\uFEFF' + rows.map((row) => row.map(sanitizeCsvCell).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}