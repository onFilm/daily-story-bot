export type AgeBand = "6-8" | "9-12" | "6-12";

export type PuzzleType = "riddle" | "logic" | "pattern" | "mystery" | "word";

export interface VocabularyItem {
  word: string;
  meaning: string;
}

export interface PuzzleQuestion {
  type: PuzzleType | string;
  question: string;
}

export interface PuzzleAnswer {
  answer: string;
  explanation: string;
}

export interface StoryEntry {
  date: string;
  story_number?: number;
  title?: string;
  preheader?: string;
  theme: string;
  protagonist?: string;
  setting?: string;
  age_band?: AgeBand;
  reading_time_minutes?: number;
  story: string;
  moral: string;
  vocabulary: VocabularyItem[];
  today_puzzle?: PuzzleQuestion;
  today_puzzle_answer?: PuzzleAnswer;
}

export interface StoriesIndex {
  months: string[];
  totalStories: number;
  latestDate: string;
}

export interface StoryHistory {
  recentThemes?: string[];
  recentPuzzleAnswers?: string[];
  recentVocabWords?: string[];
  recentProtagonists?: string[];
  recentSettings?: string[];
  recentCharacterNames?: string[];
  lastPuzzleType?: string;
}

export interface GeneratedStoryResult {
  title: string;
  preheader: string;
  theme: string;
  protagonist: string;
  setting: string;
  age_band: AgeBand;
  story: string;
  moral: string;
  vocabulary: VocabularyItem[];
  today_puzzle: PuzzleQuestion;
  today_puzzle_answer: PuzzleAnswer;
}
