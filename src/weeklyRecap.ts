import { escapeHtml } from "./storage";
import { StoryEntry, VocabularyItem } from "./types";

export interface VocabQuizQuestion {
  word: string;
  options: string[];
  correctIndex: number;
  correctMeaning: string;
}

export interface WeeklyRecap {
  windowStart: string;
  windowEnd: string;
  stories: StoryEntry[];
  quiz: VocabQuizQuestion[];
}

function shuffle<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function collectUniqueVocab(entries: StoryEntry[]): VocabularyItem[] {
  const seen = new Set<string>();
  const result: VocabularyItem[] = [];
  for (let i = entries.length - 1; i >= 0; i--) {
    const vocab = entries[i].vocabulary || [];
    for (const item of vocab) {
      const word = item?.word?.trim();
      const meaning = item?.meaning?.trim();
      if (!word || !meaning) continue;
      const key = word.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      result.push({ word, meaning });
    }
  }
  return result;
}

export function buildWeeklyRecap(
  stories: StoryEntry[],
  referenceDate: Date = new Date()
): WeeklyRecap | null {
  const endMs = referenceDate.getTime();
  const startMs = endMs - 7 * 24 * 60 * 60 * 1000;

  const recentStories = stories.filter((entry) => {
    const ts = new Date(entry.date).getTime();
    return !Number.isNaN(ts) && ts >= startMs && ts <= endMs;
  });

  if (recentStories.length < 2) {
    return null;
  }

  const weekVocab = collectUniqueVocab(recentStories);
  const distractorPool = collectUniqueVocab(stories.slice(-40));

  const quizCandidates = shuffle(weekVocab).slice(0, 5);
  const quiz: VocabQuizQuestion[] = [];

  for (const target of quizCandidates) {
    const distractorMeanings = shuffle(
      distractorPool.filter(
        (candidate) =>
          candidate.word.toLowerCase() !== target.word.toLowerCase() &&
          candidate.meaning.toLowerCase() !== target.meaning.toLowerCase()
      )
    )
      .slice(0, 3)
      .map((item) => item.meaning);

    if (distractorMeanings.length < 2) continue;

    const options = shuffle([target.meaning, ...distractorMeanings]);
    const correctIndex = options.indexOf(target.meaning);
    quiz.push({
      word: target.word,
      options,
      correctIndex,
      correctMeaning: target.meaning,
    });
  }

  return {
    windowStart: new Date(startMs).toISOString().slice(0, 10),
    windowEnd: referenceDate.toISOString().slice(0, 10),
    stories: recentStories,
    quiz,
  };
}

const OPTION_LETTERS = ["A", "B", "C", "D"];

export function renderWeeklyRecapHtml(recap: WeeklyRecap): string {
  const storyHighlights = recap.stories
    .map((entry) => {
      const dateLabel = escapeHtml(entry.date.slice(0, 10));
      const themeLabel = escapeHtml(entry.theme);
      return `<li style="margin-bottom:6px;color:#444444;font-size:14px;"><strong>${dateLabel}</strong> &mdash; ${themeLabel}</li>`;
    })
    .join("");

  const quizHtml =
    recap.quiz.length > 0
      ? `
        <h4 style="margin:18px 0 10px 0;color:#4a148c;font-size:16px;">🎯 5-Word Vocabulary Challenge</h4>
        ${recap.quiz
          .map((q, idx) => {
            const optionsList = q.options
              .map(
                (opt, optIdx) =>
                  `<div style="margin:4px 0 4px 12px;font-size:14px;color:#444444;"><strong>${OPTION_LETTERS[optIdx]}.</strong> ${escapeHtml(opt)}</div>`
              )
              .join("");
            return `<div style="margin-bottom:14px;">
              <div style="font-size:15px;color:#222222;margin-bottom:4px;"><strong>${idx + 1}. What does &ldquo;${escapeHtml(q.word)}&rdquo; mean?</strong></div>
              ${optionsList}
            </div>`;
          })
          .join("")}
        <div style="margin-top:14px;padding:12px 14px;background-color:#ede7f6;border-radius:6px;font-size:13px;color:#5e35b1;">
          <strong>Answer Key (peek after trying!):</strong>
          ${recap.quiz
            .map(
              (q, idx) =>
                `${idx + 1}: ${OPTION_LETTERS[q.correctIndex]} (${escapeHtml(q.word)})`
            )
            .join(" &bull; ")}
        </div>`
      : "";

  return `
    <div style="padding:20px;border-radius:8px;margin-bottom:20px;border-left:4px solid #7e57c2;background-color:#f3e5f5;">
      <h3 style="margin:0 0 8px 0;color:#4a148c;font-size:18px;">🎉 Sunday Weekly Recap &amp; Vocab Quiz</h3>
      <p style="margin:0 0 12px 0;font-size:13px;color:#6a1b9a;">Stories from ${escapeHtml(recap.windowStart)} to ${escapeHtml(recap.windowEnd)} (${recap.stories.length} stories)</p>
      <ul style="margin:0;padding-left:20px;">
        ${storyHighlights}
      </ul>
      ${quizHtml}
    </div>`;
}
