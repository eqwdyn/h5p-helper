import type { DragTextPair } from "../shared/h5p";
import { decodeText, readString, splitNonEmptyLines } from "./text";

const NUMBER_PREFIX_RE = /^\s*\d+\s*[.)]?\s*/;
const WORD_RE = /\*([^*]+)\*/g;

/**
 * Разбирает DragText в форматах Moodle:
 * 1) `*He doesn't like fast food.* Oh, so he won't...` — фраза и текст после неё;
 * 2) нумерованный список: `2. *Steve - Oh, that sounds nice...*`.
 * В обоих случаях `left` — правильная перетаскиваемая фраза, `right` — текст после неё.
 */
export function parseDragTextPairs(textField: unknown): DragTextPair[] {
  const lines = splitNonEmptyLines(readString(textField).replace(/\\n/g, "\n"));
  const pairs: DragTextPair[] = [];

  for (const rawLine of lines) {
    const line = rawLine.replace(NUMBER_PREFIX_RE, "");
    WORD_RE.lastIndex = 0;

    let match: RegExpExecArray | null;
    while ((match = WORD_RE.exec(line)) !== null) {
      const after = line.slice(WORD_RE.lastIndex);
      const rightRaw = after.split("*")[0].trim();

      pairs.push({
        left: decodeText(match[1]),
        right: decodeText(rightRaw),
      });
    }
  }

  return pairs;
}
