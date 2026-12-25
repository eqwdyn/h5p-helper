import type { ExtractionResponse, H5PIntegration } from "./shared/h5p";
import { extractFromContents } from "./utils/extract-h5p";

interface H5PWindow extends Window {
  H5PIntegration?: H5PIntegration;
  __MOODLE_ANSWERS_H5P__?: ExtractionResponse;
}

function runExtraction(): ExtractionResponse {
  const pageWindow = window as H5PWindow;
  const contents = pageWindow.H5PIntegration?.contents;

  if (!contents) {
    return { ok: false, error: "H5PIntegration не найден на странице" };
  }

  try {
    return {
      ok: true,
      pageUrl: location.href,
      ...extractFromContents(contents),
    };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

// Результат забирает popup вторым вызовом chrome.scripting.executeScript.
(window as H5PWindow).__MOODLE_ANSWERS_H5P__ = runExtraction();
