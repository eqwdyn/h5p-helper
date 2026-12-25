import type { ParsedQuestion } from "./shared/h5p";
import { highlightH5P } from "./utils/highlight-h5p";

interface HighlightWindow extends Window {
  __MOODLE_ANSWERS_ITEMS__?: ParsedQuestion[];
  __MOODLE_ANSWERS_HIGHLIGHTED__?: number;
}

const highlightWindow = window as HighlightWindow;
const items = Array.isArray(highlightWindow.__MOODLE_ANSWERS_ITEMS__)
  ? highlightWindow.__MOODLE_ANSWERS_ITEMS__
  : [];

highlightWindow.__MOODLE_ANSWERS_HIGHLIGHTED__ = highlightH5P(document, items);
