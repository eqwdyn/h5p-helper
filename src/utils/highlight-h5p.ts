import type {
  BlanksQuestion,
  CrosswordClue,
  CrosswordQuestion,
  DragQuestionPair,
  DragQuestionQuestion,
  DragTextQuestion,
  Flashcard,
  FlashcardsQuestion,
  MultiChoiceQuestion,
  ParsedQuestion,
  TrueFalseQuestion,
} from "../shared/h5p";

const HIGHLIGHT_CLASS = "moodle-answers-highlight";
const HINT_CLASS = "moodle-answers-hint";
const STYLE_ID = "moodle-answers-highlight-style";

const HIGHLIGHT_CSS = `
.${HIGHLIGHT_CLASS} {
  outline: 3px solid #16a34a !important;
  outline-offset: 2px !important;
  box-shadow: 0 0 0 3px rgba(22, 163, 74, 0.22) !important;
  border-radius: 6px !important;
}
.h5p-answer.${HIGHLIGHT_CLASS} {
  background-color: rgba(22, 163, 74, 0.14) !important;
}
.h5p-answer.${HIGHLIGHT_CLASS} .h5p-alternative-container {
  background-color: rgba(22, 163, 74, 0.2) !important;
}
.h5p-true-false-answer.${HIGHLIGHT_CLASS} {
  background-color: rgba(22, 163, 74, 0.16) !important;
}
.h5p-drag-dropzone-container.${HIGHLIGHT_CLASS} {
  background-color: rgba(22, 163, 74, 0.16) !important;
}
.h5p-text-input.${HIGHLIGHT_CLASS},
.h5p-textinput.${HIGHLIGHT_CLASS} {
  background-color: rgba(22, 163, 74, 0.16) !important;
  border-color: #16a34a !important;
}
.h5p-draggable.${HIGHLIGHT_CLASS} {
  overflow: visible !important;
}
.h5p-draggable .${HINT_CLASS},
.h5p-dropzone > .${HINT_CLASS} {
  position: absolute !important;
  left: 50% !important;
  bottom: 4px !important;
  transform: translateX(-50%) !important;
  z-index: 10 !important;
  max-width: calc(100% - 8px) !important;
  margin: 0 !important;
  box-sizing: border-box !important;
  text-align: center !important;
  pointer-events: none !important;
}
.${HINT_CLASS} {
  display: inline-block !important;
  margin: 2px 4px !important;
  padding: 1px 7px !important;
  border-radius: 999px !important;
  background: #15803d !important;
  color: #ffffff !important;
  font: 600 12px/1.5 "Segoe UI", system-ui, sans-serif !important;
  white-space: normal !important;
  vertical-align: middle !important;
}
`;

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

function ensureStyle(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) {
    return;
  }

  const style = doc.createElement("style");
  style.id = STYLE_ID;
  style.textContent = HIGHLIGHT_CSS;
  (doc.head ?? doc.documentElement).append(style);
}

function clearHighlights(doc: Document): void {
  doc.querySelectorAll(`.${HIGHLIGHT_CLASS}`).forEach((element) => {
    element.classList.remove(HIGHLIGHT_CLASS);
  });
  doc.querySelectorAll(`.${HINT_CLASS}`).forEach((element) => element.remove());
}

function createHint(doc: Document, text: string): HTMLElement {
  const hint = doc.createElement("span");
  hint.className = HINT_CLASS;
  hint.textContent = `✓ ${text}`;
  return hint;
}

export function findMultiChoiceItem(
  node: HTMLElement,
  items: MultiChoiceQuestion[],
  used: Set<number>,
): MultiChoiceQuestion | undefined {
  const introText = normalizeText(
    node.querySelector(".h5p-question-introduction")?.textContent ?? "",
  );
  const answerTexts = new Set(
    Array.from(node.querySelectorAll<HTMLElement>(".h5p-answer"))
      .map((answer) =>
        normalizeText(answer.querySelector(".h5p-alternative-inner")?.textContent ?? ""),
      )
      .filter(Boolean),
  );

  let bestIndex = -1;
  let bestScore = 0;

  items.forEach((item, index) => {
    if (used.has(index)) {
      return;
    }

    const question = normalizeText(item.question);
    const questionMatch =
      question.length > 0 &&
      introText.length > 0 &&
      (introText === question || introText.includes(question) || question.includes(introText));
    const answerMatches = item.correct.reduce(
      (total, correct) => total + (answerTexts.has(normalizeText(correct)) ? 1 : 0),
      0,
    );

    // Тексты вопросов могут повторяться, поэтому приоритет — совпадению варианта ответа.
    let score = 0;
    if (questionMatch && answerMatches > 0) {
      score = 100 + answerMatches;
    } else if (answerMatches > 0) {
      score = 50 + answerMatches;
    } else if (questionMatch) {
      score = 10;
    }

    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });

  if (bestIndex >= 0) {
    used.add(bestIndex);
    return items[bestIndex];
  }

  const fallbackIndex = items.findIndex((_, index) => !used.has(index));
  if (fallbackIndex >= 0) {
    used.add(fallbackIndex);
    return items[fallbackIndex];
  }

  return undefined;
}

function highlightMultiChoice(doc: Document, items: MultiChoiceQuestion[]): number {
  let count = 0;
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
      const answerText = normalizeText(
        answer.querySelector(".h5p-alternative-inner")?.textContent ?? "",
      );
      if (correctTexts.has(answerText)) {
        answer.classList.add(HIGHLIGHT_CLASS);
        count++;
      }
    }
  }

  return count;
}

function getElementTextWithoutHiddenRead(node: HTMLElement): string {
  const clone = node.cloneNode(true) as HTMLElement;
  clone.querySelectorAll(".h5p-hidden-read").forEach((hidden) => hidden.remove());
  return normalizeText(clone.textContent ?? "");
}

function findDragTextItem(
  node: HTMLElement,
  items: DragTextQuestion[],
  used: Set<number>,
): DragTextQuestion | undefined {
  const draggableTexts = new Set(
    Array.from(node.querySelectorAll<HTMLElement>(".h5p-drag-draggable, .ui-draggable"))
      .map((element) => getElementTextWithoutHiddenRead(element))
      .filter(Boolean),
  );

  let bestIndex = -1;
  let bestScore = 0;

  items.forEach((item, index) => {
    if (used.has(index)) {
      return;
    }
    const score = item.pairs.reduce(
      (total, pair) => total + (draggableTexts.has(normalizeText(pair.left)) ? 1 : 0),
      0,
    );
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
    }
  });

  if (bestIndex >= 0) {
    used.add(bestIndex);
    return items[bestIndex];
  }

  const fallbackIndex = items.findIndex((_, index) => !used.has(index));
  if (fallbackIndex >= 0) {
    used.add(fallbackIndex);
    return items[fallbackIndex];
  }

  return undefined;
}

function highlightDragText(doc: Document, items: DragTextQuestion[]): number {
  let count = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-drag-text"));

  for (const node of nodes) {
    // Внутри QuestionSet несколько DragText-вопросов, поэтому сопоставляем по тексту draggable-слов.
    const item = findDragTextItem(node, items, used);
    if (!item) {
      continue;
    }

    const dropzones = Array.from(
      node.querySelectorAll<HTMLElement>(".h5p-drag-dropzone-container"),
    );
    dropzones.forEach((zone, zoneIndex) => {
      const pair = item.pairs[zoneIndex];
      if (!pair) {
        return;
      }
      zone.classList.add(HIGHLIGHT_CLASS);
      zone.append(createHint(doc, pair.left));
      count++;
    });

    const correctTexts = new Set(
      item.pairs.map((pair) => normalizeText(pair.left)).filter(Boolean),
    );
    const draggables = Array.from(
      node.querySelectorAll<HTMLElement>(
        ".h5p-drag-draggables-container .h5p-drag-draggable, " +
          ".h5p-drag-draggables-container .ui-draggable, " +
          ".h5p-drag-draggable",
      ),
    );
    for (const draggable of draggables) {
      if (correctTexts.has(getElementTextWithoutHiddenRead(draggable))) {
        draggable.classList.add(HIGHLIGHT_CLASS);
        count++;
      }
    }
  }

  return count;
}

function highlightTrueFalse(doc: Document, items: TrueFalseQuestion[]): number {
  let count = 0;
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
      const answerText = normalizeText(answer.textContent ?? "");
      const value = answerText.startsWith("true")
        ? "true"
        : answerText.startsWith("false")
          ? "false"
          : "";
      if (value === wanted) {
        answer.classList.add(HIGHLIGHT_CLASS);
        count++;
      }
    }
  }

  return count;
}

export function findBlanksItem(
  node: HTMLElement,
  items: BlanksQuestion[],
  used: Set<number>,
): BlanksQuestion | undefined {
  const contentText = normalizeText(
    node.querySelector(".h5p-question-content")?.textContent ?? "",
  );

  if (contentText.length > 0) {
    const matchedIndex = items.findIndex((item, index) => {
      if (used.has(index)) {
        return false;
      }
      const question = normalizeText(item.question);
      return (
        question.length > 0 &&
        (contentText === question ||
          contentText.includes(question) ||
          question.includes(contentText))
      );
    });

    if (matchedIndex >= 0) {
      used.add(matchedIndex);
      return items[matchedIndex];
    }
  }

  const fallbackIndex = items.findIndex((_, index) => !used.has(index));
  if (fallbackIndex >= 0) {
    used.add(fallbackIndex);
    return items[fallbackIndex];
  }

  return undefined;
}

function highlightBlanks(doc: Document, items: BlanksQuestion[]): number {
  let count = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-blanks"));

  for (const node of nodes) {
    // В QuestionSet порядок Blanks в DOM может не совпадать с H5PIntegration.
    const item = findBlanksItem(node, items, used);
    if (!item) {
      continue;
    }

    const inputs = Array.from(node.querySelectorAll<HTMLInputElement>("input.h5p-text-input"));
    inputs.forEach((input, inputIndex) => {
      const answer = item.answers[inputIndex];
      if (!answer) {
        return;
      }

      input.classList.add(HIGHLIGHT_CLASS);
      input.title = `Правильный ответ: ${answer}`;

      const hint = createHint(doc, answer);
      const wrapper = input.closest(".h5p-input-wrapper");
      if (wrapper) {
        wrapper.insertAdjacentElement("afterend", hint);
      } else {
        input.insertAdjacentElement("afterend", hint);
      }
      count++;
    });
  }

  return count;
}

function flattenFlashcards(items: FlashcardsQuestion[]): Flashcard[] {
  return items.flatMap((item) => item.cards);
}

/** Находит данные flashcard-карточки по её тексту в DOM. */
export function findFlashcardAnswer(
  node: HTMLElement,
  cards: Flashcard[],
  used: Set<number>,
): Flashcard | undefined {
  const clueText = normalizeText(node.querySelector(".h5p-imagetext")?.textContent ?? "");

  let matchedIndex = -1;
  if (clueText.length > 0) {
    matchedIndex = cards.findIndex((card, index) => {
      if (used.has(index)) {
        return false;
      }
      const text = normalizeText(card.text);
      return text.length > 0 && (text === clueText || clueText.includes(text) || text.includes(clueText));
    });
  }

  if (matchedIndex < 0) {
    matchedIndex = cards.findIndex((_, index) => !used.has(index));
  }
  if (matchedIndex < 0) {
    return undefined;
  }

  used.add(matchedIndex);
  return cards[matchedIndex];
}

function highlightFlashcards(doc: Document, items: FlashcardsQuestion[]): number {
  const cards = flattenFlashcards(items);
  if (cards.length === 0) {
    return 0;
  }

  let count = 0;
  const used = new Set<number>();
  const nodes = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-flashcards .h5p-card"));
  const cardNodes =
    nodes.length > 0 ? nodes : Array.from(doc.querySelectorAll<HTMLElement>(".h5p-card"));

  for (const node of cardNodes) {
    const input = node.querySelector<HTMLInputElement>("input.h5p-textinput");
    if (!input) {
      continue;
    }

    const card = findFlashcardAnswer(node, cards, used);
    if (!card) {
      continue;
    }

    input.classList.add(HIGHLIGHT_CLASS);
    input.title = `Правильный ответ: ${card.answer}`;

    const hint = createHint(doc, card.answer);
    const host =
      input.closest(".h5p-answer") ?? input.closest(".h5p-input") ?? input;
    host.insertAdjacentElement("afterend", hint);
    count++;
  }

  return count;
}

function flattenCrosswordClues(items: CrosswordQuestion[]): CrosswordClue[] {
  return items.flatMap((item) => item.clues);
}

/** Находит данные подсказки кроссворда по её тексту в DOM. */
export function findCrosswordClue(
  node: HTMLElement,
  clues: CrosswordClue[],
  used: Set<number>,
): CrosswordClue | undefined {
  const wrapper =
    node.closest(".h5p-crossword-input-fields-group-wrapper") ?? node;
  const clueText = normalizeText(
    wrapper.querySelector(".h5p-crossword-input-fields-group-clue")?.textContent ??
      node.getAttribute("aria-label") ??
      "",
  );

  let matchedIndex = -1;
  if (clueText.length > 0) {
    matchedIndex = clues.findIndex((clue, index) => {
      if (used.has(index)) {
        return false;
      }
      const text = normalizeText(clue.clue);
      return (
        text.length > 0 &&
        (text === clueText || clueText.includes(text) || text.includes(clueText))
      );
    });
  }

  if (matchedIndex < 0) {
    matchedIndex = clues.findIndex((_, index) => !used.has(index));
  }
  if (matchedIndex < 0) {
    return undefined;
  }

  used.add(matchedIndex);
  return clues[matchedIndex];
}

function highlightCrossword(doc: Document, items: CrosswordQuestion[]): number {
  const clues = flattenCrosswordClues(items);
  if (clues.length === 0) {
    return 0;
  }

  let count = 0;
  const used = new Set<number>();
  const inputs = Array.from(
    doc.querySelectorAll<HTMLInputElement>(
      "input.h5p-crossword-input-fields-group-input",
    ),
  );

  for (const input of inputs) {
    const clue = findCrosswordClue(input, clues, used);
    if (!clue) {
      continue;
    }

    input.classList.add(HIGHLIGHT_CLASS);
    input.title = `Правильный ответ: ${clue.answer}`;

    const hint = createHint(doc, clue.answer);
    const host =
      input.closest(".h5p-crossword-input-fields-group-wrapper") ?? input;
    host.insertAdjacentElement("afterend", hint);
    count++;
  }

  return count;
}

function getDragQuestionDraggableLabel(node: HTMLElement): string {
  const image = node.querySelector<HTMLImageElement>("img");
  const imageLabel = normalizeText(
    image?.alt || node.getAttribute("aria-label") || "",
  );
  if (imageLabel.length > 0) {
    return imageLabel;
  }

  const clone = node.cloneNode(true) as HTMLElement;
  clone
    .querySelectorAll(".h5p-hidden-read, .moodle-answers-hint")
    .forEach((extra) => extra.remove());
  const textLabel = normalizeText(clone.textContent ?? "");
  if (textLabel.length > 0) {
    return textLabel;
  }

  return normalizeText(node.getAttribute("title") ?? "");
}

function getDragQuestionDropZoneLabel(node: HTMLElement): string {
  return normalizeText(
    node.querySelector(".h5p-label")?.textContent ??
      node.getAttribute("title") ??
      node.getAttribute("aria-label") ??
      "",
  );
}

export interface DragQuestionMatch {
  draggable: HTMLElement;
  dropZone: HTMLElement;
  pair: DragQuestionPair;
}

/** Сопоставляет пары DragQuestion с DOM-карточками и зонами сброса. */
export function matchDragQuestionElements(
  doc: Document,
  pairs: DragQuestionPair[],
): DragQuestionMatch[] {
  const draggables = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-draggable"));
  const dropZones = Array.from(doc.querySelectorAll<HTMLElement>(".h5p-dropzone"));
  const usedDraggables = new Set<HTMLElement>();
  const usedDropZones = new Set<HTMLElement>();
  const dropZoneByLabel = new Map<string, HTMLElement>();
  const matches: DragQuestionMatch[] = [];

  const findElement = (
    nodes: HTMLElement[],
    used: Set<HTMLElement>,
    wantedLabel: string,
    getLabel: (node: HTMLElement) => string,
  ): HTMLElement | undefined => {
    if (wantedLabel.length > 0) {
      const exact = nodes.find(
        (node) => !used.has(node) && getLabel(node) === wantedLabel,
      );
      if (exact) {
        return exact;
      }

      const partial = nodes.find((node) => {
        if (used.has(node)) {
          return false;
        }
        const label = getLabel(node);
        return (
          label.length > 0 &&
          (label.includes(wantedLabel) || wantedLabel.includes(label))
        );
      });
      if (partial) {
        return partial;
      }
    }

    return nodes.find((node) => !used.has(node));
  };

  for (const pair of pairs) {
    const dropZoneLabel = normalizeText(pair.dropZone);
    let dropZone =
      dropZoneLabel.length > 0 ? dropZoneByLabel.get(dropZoneLabel) : undefined;

    if (!dropZone) {
      dropZone = findElement(
        dropZones,
        usedDropZones,
        dropZoneLabel,
        getDragQuestionDropZoneLabel,
      );
      if (!dropZone) {
        continue;
      }

      usedDropZones.add(dropZone);
      if (dropZoneLabel.length > 0) {
        dropZoneByLabel.set(dropZoneLabel, dropZone);
      }
    }

    const draggable = findElement(
      draggables,
      usedDraggables,
      normalizeText(pair.draggable),
      getDragQuestionDraggableLabel,
    );
    if (!draggable) {
      continue;
    }

    usedDraggables.add(draggable);
    matches.push({ draggable, dropZone, pair });
  }

  return matches;
}

function highlightDragQuestion(doc: Document, items: DragQuestionQuestion[]): number {
  const pairs = items.flatMap((item) => item.pairs);
  if (pairs.length === 0) {
    return 0;
  }

  const matches = matchDragQuestionElements(doc, pairs);
  const dropZoneCounts = new Map<HTMLElement, number>();
  for (const match of matches) {
    dropZoneCounts.set(match.dropZone, (dropZoneCounts.get(match.dropZone) ?? 0) + 1);
  }

  let count = 0;
  for (const match of matches) {
    match.dropZone.classList.add(HIGHLIGHT_CLASS);
    match.draggable.classList.add(HIGHLIGHT_CLASS);
    match.draggable.title = `Правильный ответ: ${match.pair.dropZone}`;

    if (match.draggable.querySelector("img")) {
      // Карточка с картинкой: подпись-подсказка должна быть на ней.
      match.draggable.append(createHint(doc, match.pair.draggable));
    } else if ((dropZoneCounts.get(match.dropZone) ?? 0) > 1) {
      // Зона принимает несколько карточек: на каждой карточке пишем категорию.
      match.draggable.append(createHint(doc, match.pair.dropZone));
    } else {
      // Текстовая карточка и отдельная зона: подсказка ставится на цель.
      const hint = createHint(doc, match.pair.draggable);
      const labelHost = match.dropZone.querySelector(".h5p-label");
      (labelHost ?? match.dropZone).append(hint);
    }
    count++;
  }

  return count;
}

/** Подсвечивает правильные ответы в DOM H5P. Возвращает число подсвеченных элементов. */
export function highlightH5P(doc: Document, items: ParsedQuestion[]): number {
  ensureStyle(doc);
  clearHighlights(doc);

  const multiChoiceItems = items.filter(
    (item): item is MultiChoiceQuestion => item.type === "MultiChoice",
  );
  const dragTextItems = items.filter(
    (item): item is DragTextQuestion => item.type === "DragText",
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
  count += highlightMultiChoice(doc, multiChoiceItems);
  count += highlightDragText(doc, dragTextItems);
  count += highlightBlanks(doc, blanksItems);
  count += highlightTrueFalse(doc, trueFalseItems);
  count += highlightFlashcards(doc, flashcardsItems);
  count += highlightCrossword(doc, crosswordItems);
  count += highlightDragQuestion(doc, dragQuestionItems);
  return count;
}
