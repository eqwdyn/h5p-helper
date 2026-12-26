import type {
  CrosswordClue,
  DragQuestionPair,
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

function readDragQuestionElementLabel(value: unknown): string {
  if (!isRecord(value) || !isRecord(value.type)) {
    return "";
  }
  const params = isRecord(value.type.params) ? value.type.params : {};
  const candidates = [params.alt, params.title, params.text]
    .map((candidate) => decodeText(readString(candidate)))
    .filter((text) => text.length > 0);

  return candidates[0] ?? "";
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

  // У H5P.Crossword jsonContent — тоже сразу параметры с words, без обёртки.
  if (entryLibrary.startsWith("H5P.Crossword") && isRecord(data)) {
    const clues: CrosswordClue[] = Array.isArray(data.words)
      ? data.words
          .filter(isRecord)
          .map((word) => ({
            clue: decodeText(readString(word.clue)),
            answer: decodeText(readString(word.answer)),
          }))
          .filter((item) => item.clue.length > 0 && item.answer.length > 0)
      : [];

    if (clues.length > 0) {
      items.push({ type: "Crossword", clues });
      return;
    }
  }

  // H5P.DragQuestion хранит параметры так же на верхнем уровне (question.task).
  if (entryLibrary.startsWith("H5P.DragQuestion") && isRecord(data)) {
    const question = isRecord(data.question) ? data.question : {};
    const task = isRecord(question.task) ? question.task : {};
    const elements = Array.isArray(task.elements) ? task.elements : [];
    const dropZones = Array.isArray(task.dropZones) ? task.dropZones : [];
    const pairs: DragQuestionPair[] = [];

    for (const zone of dropZones) {
      if (!isRecord(zone)) {
        continue;
      }

      const dropZoneLabel = decodeText(readString(zone.label));
      const correctElements = Array.isArray(zone.correctElements) ? zone.correctElements : [];

      for (const elementId of correctElements) {
        const index = typeof elementId === "number" ? elementId : Number(elementId);
        if (!Number.isInteger(index) || index < 0 || index >= elements.length) {
          continue;
        }

        const draggableLabel = readDragQuestionElementLabel(elements[index]);
        if (dropZoneLabel.length > 0 && draggableLabel.length > 0) {
          pairs.push({ draggable: draggableLabel, dropZone: dropZoneLabel });
        }
      }
    }

    if (pairs.length > 0) {
      items.push({ type: "DragQuestion", pairs });
      return;
    }
  }

  const itemsBeforeWalk = items.length;
  walkH5P(data, items);

  // У одиночных H5P-заданий (например, H5P.DragText 1.10) jsonContent — сразу
  // параметры, а библиотека указана в записи H5PIntegration.contents.
  if (items.length === itemsBeforeWalk && entryLibrary.length > 0) {
    walkH5P({ library: entryLibrary, params: data }, items);
  }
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
