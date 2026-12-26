export interface H5PIntegration {
  contents?: Record<string, H5PContentEntry>;
}

export interface H5PContentEntry {
  jsonContent?: string;
  [key: string]: unknown;
}

export interface H5PAnswer {
  text?: string;
  correct?: boolean;
  [key: string]: unknown;
}

export interface DragTextPair {
  left: string;
  right: string;
}

export interface MultiChoiceQuestion {
  type: "MultiChoice";
  question: string;
  correct: string[];
}

export interface DragTextQuestion {
  type: "DragText";
  pairs: DragTextPair[];
}

export interface BlanksQuestion {
  type: "Blanks";
  question: string;
  answers: string[];
}

export interface TrueFalseQuestion {
  type: "TrueFalse";
  question: string;
  correct: boolean;
}

export interface Flashcard {
  text: string;
  answer: string;
}

export interface FlashcardsQuestion {
  type: "Flashcards";
  cards: Flashcard[];
}

export type ParsedQuestion =
  | MultiChoiceQuestion
  | DragTextQuestion
  | BlanksQuestion
  | TrueFalseQuestion
  | FlashcardsQuestion;

export interface ExtractionData {
  items: ParsedQuestion[];
  contentCount: number;
  errors: string[];
}

export interface ExtractionSuccess extends ExtractionData {
  ok: true;
  pageUrl: string;
}

export interface ExtractionFailure {
  ok: false;
  error: string;
}

export type ExtractionResponse = ExtractionSuccess | ExtractionFailure;
