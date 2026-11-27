/**
 * Parse access codes pasted by staff or uploaded as CSV: one code per line,
 * or a CSV whose `code` column (or, with no such header, first column) holds
 * them. Pure, so the dashboard previews what the server will import.
 */

export const MAX_IMPORT_CODES = 5000;
export const MAX_CODE_LENGTH = 128;

export type InvalidCode = { line: number; value: string; reason: string };

export type ParsedCodes = {
  /** Unique valid codes, in input order. */
  codes: string[];
  /** Repeats of a code already seen in this input. */
  duplicates: number;
  invalid: InvalidCode[];
  /** Set when there are more than MAX_IMPORT_CODES unique codes. */
  error: string | null;
};

/** Split one CSV line into fields: quoted fields, `""` escapes. */
export function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += char;
      }
    } else if (char === '"' && field.trim() === "") {
      field = "";
      quoted = true;
    } else if (char === ",") {
      fields.push(field);
      field = "";
    } else {
      field += char;
    }
  }
  fields.push(field);
  return fields.map((value) => value.trim());
}

// Control, format, unassigned and surrogate characters aren't printable.
const UNPRINTABLE = /\p{C}/u;

export function validateCode(code: string): string | null {
  if (code.length === 0) return "Empty code.";
  if (code.length > MAX_CODE_LENGTH) {
    return `Longer than ${MAX_CODE_LENGTH} characters.`;
  }
  if (UNPRINTABLE.test(code)) return "Contains characters that can't be shown.";
  return null;
}

export function parseCodes(text: string): ParsedCodes {
  const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);

  let column = 0;
  let start = 0;
  const firstIndex = lines.findIndex((line) => line.trim() !== "");
  if (firstIndex >= 0) {
    const header = parseCsvLine(lines[firstIndex]!).map((field) =>
      field.toLowerCase()
    );
    const codeColumn = header.indexOf("code");
    if (codeColumn >= 0) {
      column = codeColumn;
      start = firstIndex + 1;
    }
  }

  const seen = new Set<string>();
  const codes: string[] = [];
  const invalid: InvalidCode[] = [];
  let duplicates = 0;

  for (let i = start; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.trim() === "") continue;
    const value = parseCsvLine(line)[column] ?? "";
    const reason = validateCode(value);
    if (reason) {
      invalid.push({ line: i + 1, value: value.slice(0, 40), reason });
      continue;
    }
    if (seen.has(value)) {
      duplicates++;
      continue;
    }
    seen.add(value);
    codes.push(value);
  }

  return {
    codes,
    duplicates,
    invalid,
    error:
      codes.length > MAX_IMPORT_CODES
        ? `Import up to ${MAX_IMPORT_CODES.toLocaleString("en")} codes at a time (this has ${codes.length.toLocaleString("en")}).`
        : null,
  };
}
