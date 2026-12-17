export function escapeCsvCell(val) {
  if (val === null || val === undefined) return '';
  const str = typeof val === 'object' ? JSON.stringify(val) : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function rowsToCsv(columns, rows) {
  const header = columns.map((c) => escapeCsvCell(c.label || c.key)).join(',');
  const lines = rows.map((row) => columns.map((c) => escapeCsvCell(row[c.key])).join(','));
  return [header, ...lines].join('\r\n');
}

export function buildStructuredCsv(sections) {
  const parts = [];
  for (const sec of sections) {
    if (!sec.rows || sec.rows.length === 0) continue;
    parts.push(`=== ${sec.title} (${sec.rows.length} records) ===`);
    const cols = sec.columns || Object.keys(sec.rows[0]).map((k) => ({ key: k, label: k }));
    parts.push(rowsToCsv(cols, sec.rows));
    parts.push('');
  }
  if (parts.length === 0) {
    return 'Message\r\nNo records found';
  }
  return '\uFEFF' + parts.join('\r\n');
}
