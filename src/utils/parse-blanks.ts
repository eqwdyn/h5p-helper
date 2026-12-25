import { decodeText, readString } from "./text";

const BLANK_RE = /\*([^*]+)\*/g;

/** Извлекает ответы Blanks из HTML с маркерами `*ответ*`. */
export function parseBlanks(html: unknown): string[] {
  const source = readString(html);
  const answers: string[] = [];

  BLANK_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = BLANK_RE.exec(source)) !== null) {
    answers.push(decodeText(match[1]));
  }

  return answers;
}
