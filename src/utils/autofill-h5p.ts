import type {
  BlanksQuestion,
  CrosswordQuestion,
  DragQuestionQuestion,
  FlashcardsQuestion,
  MultiChoiceQuestion,
  ParsedQuestion,
  TrueFalseQuestion,
} from "../shared/h5p";
import {
  findBlanksItem,
  findCrosswordClue,
  findFlashcardAnswer,
  findMultiChoiceItem,
  matchDragQuestionElements,
  normalizeText,
} from "./highlight-h5p";

interface H5PDraggable {
  initialIndex?: number;
  index?: number;
  insideDropzone?: boolean;
  text?: string;
}

interface H5PDroppable {
  index?: number;
  containedDraggable?: H5PDraggable | null;
}

interface H5PCrosswordWord {
  clueId?: number;
  orientation?: string;
  answer?: string;
}

interface H5PCrosswordInputField {
  clueId?: number;
  orientation?: string;
  inputField?: HTMLInputElement;
}

interface H5PCrosswordContent {
  crosswordLayout?: { result?: H5PCrosswordWord[] };
  handleFieldInput?: (input: {
    clueId?: number;
    orientation?: string;
    cursorPosition?: number;
    text?: string;
    readOffset?: number;
  }) => void;
  inputarea?: {
    inputFields?: H5PCrosswordInputField[];
    setInputFieldValue?: (input: HTMLInputElement, value: string) => void;
  };
}

interface H5PInstanceLike {
  libraryInfo?: { machineName?: string };
  content?: H5PCrosswordContent;
  draggables?: H5PDraggable[];
  droppables?: H5PDroppable[];
  drop?: (draggable: H5PDraggable, droppable: H5PDroppable) => void;
  resetTask?: () => void;
  getInstances?: () => unknown;
  getQuestions?: () => unknown;
}

function toArray(value: unknown): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (value && typeof value === "object") {
    return Object.values(value);
  }
  return [];
}

function collectInstances(win: Window): H5PInstanceLike[] {
  const h5p = (win as unknown as { H5P?: { instances?: unknown } }).H5P;
  const roots = toArray(h5p?.instances);
  const result: H5PInstanceLike[] = [];
  const seen = new Set<unknown>();

  const visit = (value: unknown): void => {
    if (!value || typeof value !== "object" || seen.has(value)) {
      return;
    }
    seen.add(value);

    const instance = value as H5PInstanceLike;
    result.push(instance);

    for (const getter of [instance.getInstances, instance.getQuestions]) {
      if (typeof getter !== "function") {
        continue;
      }
      try {
        for (const child of toArray(getter.call(instance))) {
          visit(child);
        }
      } catch {
        // Некоторые инстансы могут быть ещё не полностью инициализированы.
      }
    }
  };

  for (const root of roots) {
    visit(root);
  }

  return result;
}

function fillMultiChoice(doc: Document, items: MultiChoiceQuestion[]): number {
  let filled = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-multichoice"));

  for (const node of nodes) {
    const item = findMultiChoiceItem(node, items, used);
    if (!item) {
      continue;
    }

    const correctTexts = new Set(item.correct.map(normalizeText).filter(Boolean));
    const answers = Array.from(node.querySelectorAll<HTMLElement>(".h5p-answer"));

    for (const answer of answers) {
      if (answer.getAttribute("aria-disabled") === "true") {
        continue;
      }

      const answerText = normalizeText(
        answer.querySelector(".h5p-alternative-inner")?.textContent ?? "",
      );
      const isCorrect = correctTexts.has(answerText);
      const isSelected =
        answer.classList.contains("h5p-selected") ||
        answer.getAttribute("aria-checked") === "true" ||
        answer.getAttribute("aria-pressed") === "true";

      if (isCorrect && !isSelected) {
        answer.click();
        filled++;
      } else if (!isCorrect && isSelected) {
        answer.click();
      }
    }
  }

  return filled;
}

function fillTrueFalse(doc: Document, items: TrueFalseQuestion[]): number {
  let filled = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-true-false"));

  for (const node of nodes) {
    const introText = normalizeText(
      node.querySelector(".h5p-question-introduction")?.textContent ?? "",
    );
    let itemIndex = -1;

    if (introText.length > 0) {
      itemIndex = items.findIndex((item, index) => {
        if (used.has(index)) {
          return false;
        }
        const question = normalizeText(item.question);
        return (
          question.length > 0 &&
          (introText === question || introText.includes(question) || question.includes(introText))
        );
      });
    }

    if (itemIndex < 0) {
      itemIndex = items.findIndex((_, index) => !used.has(index));
    }
    if (itemIndex < 0) {
      continue;
    }
    used.add(itemIndex);

    const wanted = items[itemIndex].correct ? "true" : "false";
    const answers = Array.from(node.querySelectorAll<HTMLElement>(".h5p-true-false-answer"));

    for (const answer of answers) {
      if (answer.getAttribute("aria-disabled") === "true") {
        continue;
      }

      const answerText = normalizeText(answer.textContent ?? "");
      const value = answerText.startsWith("true")
        ? "true"
        : answerText.startsWith("false")
          ? "false"
          : "";
      if (value !== wanted) {
        continue;
      }

      const isSelected =
        answer.getAttribute("aria-checked") === "true" ||
        answer.classList.contains("h5p-selected");
      if (!isSelected) {
        answer.click();
        filled++;
      }
    }
  }

  return filled;
}

function fillBlanks(doc: Document, items: BlanksQuestion[]): number {
  let filled = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-blanks"));
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

  for (const node of nodes) {
    // В QuestionSet порядок Blanks в DOM может не совпадать с H5PIntegration.
    const item = findBlanksItem(node, items, used);
    if (!item) {
      continue;
    }

    const inputs = Array.from(node.querySelectorAll<HTMLInputElement>("input.h5p-text-input"));
    inputs.forEach((input, inputIndex) => {
      const rawAnswer = item.answers[inputIndex];
      if (!rawAnswer) {
        return;
      }

      // В H5P.Blanks альтернативы разделяются слэшем: "colour/color".
      const value = rawAnswer.split("/")[0].trim();
      if (!value) {
        return;
      }

      if (valueSetter) {
        valueSetter.call(input, value);
      } else {
        input.value = value;
      }
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      filled++;
    });
  }

  return filled;
}

function fillFlashcards(doc: Document, items: FlashcardsQuestion[]): number {
  const cards = items.flatMap((item) => item.cards);
  if (cards.length === 0) {
    return 0;
  }

  let filled = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-flashcards .h5p-card"));
  const cardNodes =
    nodes.length > 0 ? nodes : Array.from(doc.querySelectorAll<HTMLElement>(".h5p-card"));
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

  for (const node of cardNodes) {
    const input = node.querySelector<HTMLInputElement>("input.h5p-textinput");
    if (!input) {
      continue;
    }

    const card = findFlashcardAnswer(node, cards, used);
    if (!card) {
      continue;
    }

    if (valueSetter) {
      valueSetter.call(input, card.answer);
    } else {
      input.value = card.answer;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    filled++;
  }

  return filled;
}

function fillCrosswordInstance(instance: H5PInstanceLike): number {
  const content = instance.content;
  const layout = content?.crosswordLayout?.result;
  const handleFieldInput = content?.handleFieldInput;
  if (!content || !Array.isArray(layout) || typeof handleFieldInput !== "function") {
    return 0;
  }

  let filled = 0;
  for (const word of layout) {
    if (
      !word ||
      typeof word.clueId !== "number" ||
      typeof word.orientation !== "string" ||
      word.orientation === "none" ||
      typeof word.answer !== "string" ||
      word.answer.length === 0
    ) {
      continue;
    }

    const text = word.answer.toUpperCase();
    try {
      // Штатный обработчик H5P.Crossword: заполняет клетки сетки и синхронизирует пересечения.
      handleFieldInput.call(content, {
        clueId: word.clueId,
        orientation: word.orientation,
        cursorPosition: text.length - 1,
        text,
        readOffset: -1,
      });
      filled++;
    } catch {
      // Пропускаем слово, если H5P не принял ввод.
    }
  }

  const inputarea = content.inputarea;
  if (filled > 0 && inputarea && Array.isArray(inputarea.inputFields)) {
    const setValue = inputarea.setInputFieldValue;
    for (const field of inputarea.inputFields) {
      if (
        !field ||
        !field.inputField ||
        typeof field.clueId !== "number" ||
        typeof field.orientation !== "string"
      ) {
        continue;
      }
      const word = layout.find(
        (candidate) =>
          candidate &&
          candidate.clueId === field.clueId &&
          candidate.orientation === field.orientation,
      );
      if (!word || typeof word.answer !== "string" || word.answer.length === 0) {
        continue;
      }
      try {
        if (typeof setValue === "function") {
          setValue.call(inputarea, field.inputField, word.answer);
        } else {
          field.inputField.value = word.answer.toUpperCase();
        }
      } catch {
        // Поле подсказки можно заполнить и без внутреннего метода H5P.
      }
    }
  }

  return filled;
}

function fillCrosswordFallback(doc: Document, items: CrosswordQuestion[]): number {
  const clues = items.flatMap((item) => item.clues);
  if (clues.length === 0) {
    return 0;
  }

  let filled = 0;
  const used = new Set<number>();
  const inputs = Array.from(
    doc.querySelectorAll<HTMLInputElement>(
      "input.h5p-crossword-input-fields-group-input",
    ),
  );
  const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;

  for (const input of inputs) {
    const clue = findCrosswordClue(input, clues, used);
    if (!clue) {
      continue;
    }

    const value = clue.answer.toUpperCase();
    if (valueSetter) {
      valueSetter.call(input, value);
    } else {
      input.value = value;
    }
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
    filled++;
  }

  return filled;
}

function centerOf(element: Element): { x: number; y: number } {
  const rect = element.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
}

function dispatchMouseEvent(
  target: EventTarget,
  type: string,
  point: { x: number; y: number },
  buttons: number,
): void {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    detail: 0,
    screenX: point.x,
    screenY: point.y,
    clientX: point.x,
    clientY: point.y,
    button: 0,
    buttons,
  });

  try {
    Object.defineProperty(event, "pageX", { value: point.x });
    Object.defineProperty(event, "pageY", { value: point.y });
    Object.defineProperty(event, "which", { value: 1 });
  } catch {
    // В некоторых движках поля MouseEvent нельзя переопределить.
  }

  target.dispatchEvent(event);
}

function simulateDragAndDrop(
  win: Window,
  draggable: HTMLElement,
  dropZone: HTMLElement,
): void {
  const doc = win.document;
  const dropTarget =
    dropZone.querySelector<HTMLElement>(".h5p-inner") ?? dropZone;
  const start = centerOf(draggable);
  const end = centerOf(dropTarget);

  dispatchMouseEvent(draggable, "mousedown", start, 1);
  dispatchMouseEvent(doc, "mousemove", { x: start.x + 3, y: start.y + 3 }, 1);
  dispatchMouseEvent(doc, "mousemove", end, 1);
  dispatchMouseEvent(dropTarget, "mouseup", end, 0);
}

function fillDragQuestion(
  doc: Document,
  win: Window,
  items: DragQuestionQuestion[],
): number {
  const pairs = items.flatMap((item) => item.pairs);
  if (pairs.length === 0) {
    return 0;
  }

  let filled = 0;
  for (const match of matchDragQuestionElements(doc, pairs)) {
    simulateDragAndDrop(win, match.draggable, match.dropZone);
    filled++;
  }

  return filled;
}

function fillDragTextInstance(instance: H5PInstanceLike): number {
  const drop = instance.drop;
  if (typeof drop !== "function") {
    return 0;
  }

  const resetTask = instance.resetTask;
  if (typeof resetTask === "function") {
    try {
      resetTask.call(instance);
    } catch {
      // Продолжаем: возможно, сброс не требуется.
    }
  }

  const draggables = instance.draggables ?? [];
  const droppables = instance.droppables ?? [];
  if (draggables.length === 0 || droppables.length === 0) {
    return 0;
  }

  const zones = [...droppables].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  const used = new Set<H5PDraggable>();
  let filled = 0;

  for (const zone of zones) {
    const zoneIndex = zone.index ?? 0;
    let draggable: H5PDraggable | undefined;

    // droppable.index обычно 1..N, а draggable.initialIndex — 0..N-1.
    for (const candidate of [zoneIndex - 1, zoneIndex]) {
      if (candidate < 0) {
        continue;
      }
      draggable = draggables.find(
        (item) => !used.has(item) && item.initialIndex === candidate,
      );
      if (draggable) {
        break;
      }
    }

    if (!draggable) {
      draggable = draggables.find((item) => !used.has(item));
    }
    if (!draggable) {
      continue;
    }

    used.add(draggable);
    try {
      drop.call(instance, draggable, zone);
      filled++;
    } catch {
      // Пропускаем зону, если H5P не принял drop.
    }
  }

  return filled;
}

/**
 * Проставляет правильные ответы в DOM/API H5P:
 * MultiChoice — клики по верным вариантам, Blanks — значения inputs,
 * DragText — штатный drop через H5P-инстанс.
 */
export function autofillH5P(doc: Document, win: Window, items: ParsedQuestion[]): number {
  const multiChoiceItems = items.filter(
    (item): item is MultiChoiceQuestion => item.type === "MultiChoice",
  );
  const blanksItems = items.filter((item): item is BlanksQuestion => item.type === "Blanks");
  const trueFalseItems = items.filter(
    (item): item is TrueFalseQuestion => item.type === "TrueFalse",
  );
  const flashcardsItems = items.filter(
    (item): item is FlashcardsQuestion => item.type === "Flashcards",
  );
  const crosswordItems = items.filter(
    (item): item is CrosswordQuestion => item.type === "Crossword",
  );
  const dragQuestionItems = items.filter(
    (item): item is DragQuestionQuestion => item.type === "DragQuestion",
  );

  let count = 0;
  count += fillMultiChoice(doc, multiChoiceItems);
  count += fillTrueFalse(doc, trueFalseItems);
  count += fillBlanks(doc, blanksItems);
  count += fillFlashcards(doc, flashcardsItems);
  count += fillDragQuestion(doc, win, dragQuestionItems);

  const crosswordInstances = collectInstances(win).filter(
    (instance) => instance.libraryInfo?.machineName === "H5P.Crossword",
  );
  let crosswordFilled = 0;
  for (const instance of crosswordInstances) {
    crosswordFilled += fillCrosswordInstance(instance);
  }
  if (crosswordFilled === 0 && crosswordItems.length > 0) {
    crosswordFilled += fillCrosswordFallback(doc, crosswordItems);
  }
  count += crosswordFilled;

  const dragTextInstances = collectInstances(win).filter(
    (instance) =>
      instance.libraryInfo?.machineName === "H5P.DragText" ||
      (Array.isArray(instance.draggables) && Array.isArray(instance.droppables)),
  );
  for (const instance of dragTextInstances) {
    count += fillDragTextInstance(instance);
  }

  return count;
}
