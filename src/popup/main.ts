import "./style.css";
import type { ExtractionResponse, ExtractionSuccess, ParsedQuestion } from "../shared/h5p";

function requireElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Не найден элемент интерфейса popup: ${selector}`);
  }
  return element;
}

const extractButton = requireElement<HTMLButtonElement>("#extract");
const autofillButton = requireElement<HTMLButtonElement>("#autofill");
const statusEl = requireElement<HTMLParagraphElement>("#status");

type StatusKind = "info" | "success" | "error";

function setStatus(text: string, kind: StatusKind = "info"): void {
  statusEl.textContent = text;
  statusEl.dataset.kind = kind;
}

function isExtractionResponse(value: unknown): value is ExtractionResponse {
  return typeof value === "object" && value !== null && "ok" in value;
}

function isSuccess(response: ExtractionResponse): response is ExtractionSuccess {
  return response.ok;
}

/** Объединяет результаты из всех фреймов: H5P-контент Moodle часто в iframe. */
function combineResponses(responses: ExtractionResponse[]): ExtractionResponse {
  const successes = responses.filter(isSuccess);

  if (successes.length === 0) {
    return {
      ok: false,
      error:
        "H5PIntegration не найден ни в одном фрейме страницы. " +
        "Откройте страницу с H5P-тестом и попробуйте снова.",
    };
  }

  return {
    ok: true,
    pageUrl: successes.find((item) => item.items.length > 0)?.pageUrl ?? successes[0].pageUrl,
    items: successes.flatMap((item) => item.items),
    contentCount: successes.reduce((sum, item) => sum + item.contentCount, 0),
    errors: successes.flatMap((item) => item.errors),
  };
}

async function getActiveTabId(): Promise<number> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    throw new Error("Активная вкладка не найдена");
  }
  return tab.id;
}

async function extractOnActiveTab(tabId: number): Promise<ExtractionResponse> {
  // allFrames: H5P-тест может быть в iframe (в том числе вложенном или cross-origin).
  const target = { tabId, allFrames: true };

  // Выполняем собранный IIFE в MAIN-мире каждого фрейма: там доступен window.H5PIntegration.
  await chrome.scripting.executeScript({
    target,
    world: "MAIN",
    files: ["extractor.js"],
  });

  // Забираем результат, который extractor.js положил в window конкретного фрейма.
  const injections = await chrome.scripting.executeScript({
    target,
    world: "MAIN",
    func: () => {
      const holder = window as unknown as { __MOODLE_ANSWERS_H5P__?: unknown };
      return holder.__MOODLE_ANSWERS_H5P__ ?? null;
    },
  });

  const responses = injections
    .map((injection) => injection.result)
    .filter(isExtractionResponse);

  return combineResponses(responses);
}

type ResultKey = "__MOODLE_ANSWERS_HIGHLIGHTED__" | "__MOODLE_ANSWERS_FILLED__";

async function injectItemsAndRun(
  tabId: number,
  items: ParsedQuestion[],
  scriptFile: string,
  resultKey: ResultKey,
): Promise<number> {
  const target = { tabId, allFrames: true };

  // Передаём ответы во все фреймы: данные H5PIntegration и DOM могут находиться в разных фреймах.
  await chrome.scripting.executeScript({
    target,
    world: "MAIN",
    func: (parsedItems: ParsedQuestion[]) => {
      const holder = window as unknown as { __MOODLE_ANSWERS_ITEMS__?: ParsedQuestion[] };
      holder.__MOODLE_ANSWERS_ITEMS__ = parsedItems;
    },
    args: [items],
  });

  await chrome.scripting.executeScript({
    target,
    world: "MAIN",
    files: [scriptFile],
  });

  const counts = await chrome.scripting.executeScript({
    target,
    world: "MAIN",
    func: (key: string) => {
      const holder = window as unknown as Record<string, unknown>;
      return typeof holder[key] === "number" ? holder[key] : 0;
    },
    args: [resultKey],
  });

  return counts.reduce(
    (sum, injection) => sum + (typeof injection.result === "number" ? injection.result : 0),
    0,
  );
}

async function runAction(
  scriptFile: string,
  resultKey: ResultKey,
  loadingText: string,
  resultLabel: string,
): Promise<void> {
  extractButton.disabled = true;
  autofillButton.disabled = true;
  setStatus(loadingText);

  try {
    const tabId = await getActiveTabId();
    const response = await extractOnActiveTab(tabId);

    if (!response.ok) {
      setStatus(response.error, "error");
      return;
    }

    let count = 0;
    if (response.items.length > 0) {
      try {
        count = await injectItemsAndRun(tabId, response.items, scriptFile, resultKey);
      } catch (error) {
        console.warn(`Не удалось выполнить ${scriptFile}:`, error);
      }
    }

    if (count > 0) {
      setStatus(`Готово: ${resultLabel} — ${count}.`, "success");
    } else {
      setStatus("Готово, но подходящих элементов H5P на странице не найдено.", "info");
    }
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    setStatus(
      `Не удалось выполнить скрипт на этой вкладке. Откройте страницу с H5P-тестом и попробуйте снова. (${details})`,
      "error",
    );
  } finally {
    extractButton.disabled = false;
    autofillButton.disabled = false;
  }
}

extractButton.addEventListener("click", () => {
  void runAction(
    "highlighter.js",
    "__MOODLE_ANSWERS_HIGHLIGHTED__",
    "Разбираю H5P и подсвечиваю ответы на странице…",
    "подсвечено элементов",
  );
});

autofillButton.addEventListener("click", () => {
  void runAction(
    "autofill.js",
    "__MOODLE_ANSWERS_FILLED__",
    "Разбираю H5P и проставляю ответы…",
    "проставлено ответов",
  );
});
