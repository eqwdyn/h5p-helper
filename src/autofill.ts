import type { ParsedQuestion } from "./shared/h5p";
import { autofillH5P } from "./utils/autofill-h5p";

interface AutofillWindow extends Window {
  __MOODLE_ANSWERS_ITEMS__?: ParsedQuestion[];
  __MOODLE_ANSWERS_FILLED__?: number;
}

const autofillWindow = window as AutofillWindow;
const items = Array.isArray(autofillWindow.__MOODLE_ANSWERS_ITEMS__)
  ? autofillWindow.__MOODLE_ANSWERS_ITEMS__
  : [];

autofillWindow.__MOODLE_ANSWERS_FILLED__ = autofillH5P(document, window, items);
