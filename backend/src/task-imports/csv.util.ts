/**
 * CSV mínimo com as regras que importação exige: aspas duplas (inclusive escapadas ""),
 * CRLF/LF, delimitador `,` ou `;` decidido na primeira linha. Célula é TEXTO — nada é
 * avaliado. Sem dependência nova de propósito (menos superfície, menos supply chain).
 */
export function detectDelimiter(firstLine: string): string {
  const inQuotes = (ch: string, src: string) => {
    let quoted = false;
    for (let i = 0; i < src.length; i++) {
      if (src[i] === '"') quoted = !quoted;
      else if (src[i] === ch && !quoted) return true;
    }
    return false;
  };
  return inQuotes(';', firstLine) ? ';' : ',';
}

export function parseCsv(text: string, delimiter = detectDelimiter(text.split(/\r?\n/)[0] ?? '')): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"') { quoted = true; continue; }
    if (ch === delimiter) { row.push(cell); cell = ''; continue; }
    if (ch === '\r') { if (text[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = []; continue; }
    if (ch === '\n') { row.push(cell); cell = ''; rows.push(row); row = []; continue; }
    cell += ch;
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}
