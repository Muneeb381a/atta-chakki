const cell = (value: string | number | null | undefined) => {
  const text = String(value ?? '');
  // Cells that start with these characters can run as formulas when opened in Excel.
  const safe = /^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text)) ? `'${text}` : text;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** Downloads a table as a CSV file that Excel opens with Urdu and English letters intact. */
export function downloadCsv(name: string, head: string[], rows: (string | number | null | undefined)[][]): void {
  const text = [head, ...rows].map((row) => row.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿', text], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
