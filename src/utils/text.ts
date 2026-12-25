const ENTITY_REPLACEMENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/&#039;/g, "'"],
  [/&quot;/g, '"'],
  [/&amp;/g, "&"],
  [/&nbsp;/g, " "],
];

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Декодирует сущности, убирает HTML-теги и обрезает пробелы. */
export function decodeText(value = ""): string {
  let result = value;

  for (const [pattern, replacement] of ENTITY_REPLACEMENTS) {
    result = result.replace(pattern, replacement);
  }

  return result.replace(/<[^>]+>/g, "").trim();
}

/** Разбивает строку на непустые обрезанные строки (для DragText). */
export function splitNonEmptyLines(value = ""): string[] {
  return value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
