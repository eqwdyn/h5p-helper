import type {
  ExtractionData,
  Flashcard,
  H5PAnswer,
  H5PContentEntry,
  H5PIntegration,
  ParsedQuestion,
} from "../shared/h5p";
import { parseBlanks } from "./parse-blanks";
import { parseDragTextPairs } from "./parse-drag-text";
import { decodeText, isRecord, readString } from "./text";

function readAnswers(value: unknown): H5PAnswer[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter(isRecord) as H5PAnswer[];
}

function readStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.filter((item): item is string => typeof item === "string");
}

function readBoolean(value: unknown): boolean {
  return value === true || value === "true" || value === 1 || value === "1";
}

function parseNode(node: Record<string, unknown>, out: ParsedQuestion[]): void {
  const library = typeof node.library === "string" ? node.library : "";
  const params = isRecord(node.params) ? node.params : {};

  if (library.startsWith("H5P.MultiChoice")) {
    const question = decodeText(readString(params.question));
    const correct = readAnswers(params.answers)
      .filter((answer) => answer.correct === true)
      .map((answer) => decodeText(readString(answer.text)));

    out.push({ type: "MultiChoice", question, correct });
  }

  if (library.startsWith("H5P.DragText")) {
    out.push({ type: "DragText", pairs: parseDragTextPairs(params.textField) });
  }

  if (library.startsWith("H5P.Blanks")) {
    const questions = readStringArray(params.questions);
    const firstQuestion = questions[0] ?? "";
    out.push({
      type: "Blanks",
      question: decodeText(firstQuestion.replace(/\*[^*]+\*/g, "")),
      answers: parseBlanks(firstQuestion),
    });
  }

  if (library.startsWith("H5P.TrueFalse")) {
    out.push({
      type: "TrueFalse",
      question: decodeText(readString(params.question)),
      correct: readBoolean(params.correct),
    });
  }

  for (const value of Object.values(node)) {
    if (typeof value === "object" && value !== null) {
      walkH5P(value, out);
    }
  }
}

/** Рекурсивно обходит H5P-дерево (объекты и массивы) и собирает вопросы. */
export function walkH5P(node: unknown, out: ParsedQuestion[] = []): ParsedQuestion[] {
  if (Array.isArray(node)) {
    for (const item of node) {
      walkH5P(item, out);
    }
    return out;
  }

  if (!isRecord(node)) {
    return out;
  }

  parseNode(node, out);
  return out;
}

function parseContent(
  id: string,
  content: H5PContentEntry | undefined,
  items: ParsedQuestion[],
  errors: string[],
): void {
  const raw = content?.jsonContent;
  if (typeof raw !== "string" || raw.length === 0) {
    return;
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(`Ошибка JSON в контенте «${id}»: ${message}`);
    return;
  }

  // У H5P.Flashcards jsonContent — это сразу объект параметров с cards,
  // без обёртки { library, params }, а библиотека указана в записи контента.
  const entryLibrary = typeof content?.library === "string" ? content.library : "";
  if (entryLibrary.startsWith("H5P.Flashcards") && isRecord(data)) {
    const cards: Flashcard[] = Array.isArray(data.cards)
      ? data.cards
          .filter(isRecord)
          .map((card) => ({
            text: decodeText(readString(card.text)),
            answer: decodeText(readString(card.answer)),
          }))
          .filter((card) => card.text.length > 0 && card.answer.length > 0)
      : [];

    if (cards.length > 0) {
      items.push({ type: "Flashcards", cards });
      return;
    }
  }

  walkH5P(data, items);
}

/** Разбирает все записи `H5PIntegration.contents`. */
export function extractFromContents(contents: H5PIntegration["contents"]): ExtractionData {
  const items: ParsedQuestion[] = [];
  const errors: string[] = [];
  const entries = contents ? Object.entries(contents) : [];

  for (const [id, content] of entries) {
    parseContent(id, content, items, errors);
  }

  return { items, contentCount: entries.length, errors };
}
