import * as crypto from "crypto";
import * as dotenv from "dotenv";
import * as fs from "fs";
import { generateStory } from "./generateStory";
import {
  escapeHtml,
  getReadingTimeMinutes,
  hasStoryForDate,
  loadStories,
  normalizeAgeBand,
  saveStoryEntry,
} from "./storage";
import { StoryEntry, StoryHistory } from "./types";
import { buildWeeklyRecap, renderWeeklyRecapHtml } from "./weeklyRecap";

// Load environment variables for local testing
dotenv.config();

  function buildStoryHistory(stories: StoryEntry[]): StoryHistory {
    const recentThemes = stories
      .map((s) => s?.theme)
      .filter((t): t is string => typeof t === "string" && t.trim().length > 0);

    const recentProtagonists = stories
      .map((s) => s?.protagonist)
      .filter((p): p is string => typeof p === "string" && p.trim().length > 0);

    const recentSettings = stories
      .map((s) => s?.setting)
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0);

    const recentPuzzleAnswers: string[] = [];
    for (let i = stories.length - 1; i >= 0 && recentPuzzleAnswers.length < 40; i--) {
      const answer = stories[i]?.today_puzzle_answer?.answer;
      if (typeof answer === "string" && answer.trim().length > 0) {
        const normalized = answer.trim().toLowerCase();
        if (!recentPuzzleAnswers.some((a) => a.toLowerCase() === normalized)) {
          recentPuzzleAnswers.push(answer.trim());
        }
      }
    }

    const recentVocabWords: string[] = [];
    for (let i = stories.length - 1; i >= 0 && recentVocabWords.length < 50; i--) {
      const vocab = stories[i]?.vocabulary;
      if (!Array.isArray(vocab)) continue;
      for (const item of vocab) {
        const word = item?.word;
        if (typeof word !== "string" || !word.trim()) continue;
        const normalized = word.trim().toLowerCase();
        if (!recentVocabWords.some((w) => w.toLowerCase() === normalized)) {
          recentVocabWords.push(word.trim());
        }
        if (recentVocabWords.length >= 50) break;
      }
    }

    const recentCharacterNames: string[] = [];
    const addCharacterName = (name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
        if (
          !recentCharacterNames.some(
            (n) => n.toLowerCase() === trimmed.toLowerCase()
          )
        ) {
          recentCharacterNames.push(trimmed);
        }
      };
      for (const s of stories.slice(-30)) {
        if (typeof s?.protagonist === "string") {
          const firstName = s.protagonist.split(",")[0]?.trim();
          if (firstName) addCharacterName(firstName);
        }
        if (typeof s?.story === "string") {
          const matches = s.story.matchAll(/\b([A-Z][a-z]{2,})\s+the\s+[A-Z][a-z]+\b/g);
          for (const match of matches) {
            if (match[1]) addCharacterName(match[1]);
          }
        }
      }

      const lastStory = stories[stories.length - 1];
      const lastPuzzleType =
        typeof lastStory?.today_puzzle?.type === "string"
          ? lastStory.today_puzzle.type
          : undefined;

      return {
        recentThemes,
        recentProtagonists,
        recentSettings,
        recentPuzzleAnswers,
        recentVocabWords,
        recentCharacterNames,
        lastPuzzleType,
      };
    }

        function formatInlineMarkdown(raw: string): string {
          // Escape HTML first so raw markup from the model cannot execute
          const escaped = escapeHtml(raw);
          return escaped
            .replace(/\*\*([^\s*](?:[^*]*[^\s*])?)\*\*/g, "<strong>$1</strong>")
            .replace(/(^|[^*])\*([^\s*](?:[^*]*[^\s*])?)\*(?!\*)/g, "$1<em>$2</em>");
        }

        function formatStoryParagraphs(story: string): string {
          const paragraphs = story
            .trim()
            .split(/\n\s*\n/)
            .map((p) => p.trim())
            .filter(Boolean);

          return paragraphs
            .map((paragraph) => {
              const safe = formatInlineMarkdown(paragraph).replaceAll("\n", "<br>");
              return `<p style="margin:0 0 14px 0;font-size:16px;line-height:1.7;color:#444444;">${safe}</p>`;
            })
            .join("\n      ");
        }

        function sanitizeSingleLineEnvValue(value: string): string {
          return value.replace(/[\r\n]+/g, " ").trim();
        }

        function appendGithubEnvMultiline(envFile: string, key: string, value: string): void {
          const delimiter = `EOF_${crypto.randomUUID().replaceAll("-", "")}`;
          fs.appendFileSync(envFile, `${key}<<${delimiter}\n${value}\n${delimiter}\n`, "utf-8");
        }

          function buildEmailHtml(params: {
            storyNumber: number;
            title: string;
            preheader: string;
            theme: string;
            ageBand: string;
            readingTimeMinutes: number;
            story: string;
            moral: string;
            vocabulary: Array<{ word: string; meaning: string }>;
            lastStory?: StoryEntry;
            todayPuzzle?: { type: string; question: string };
            weeklyRecapHtml: string;
          }): string {
            const {
              storyNumber,
              title,
              preheader,
              theme,
              ageBand,
              readingTimeMinutes,
              story,
              moral,
              vocabulary,
              lastStory,
              todayPuzzle,
              weeklyRecapHtml,
            } = params;

          const vocabHtml =
            vocabulary.length > 0
              ? `<div style="padding:20px;border-radius:8px;margin-bottom:20px;border-left:4px solid #4a90e2;background-color:#f0f7ff;">
           <h3 style="margin:0 0 10px 0;color:#2c3e50;font-size:18px;">📚 New Vocabulary</h3>
           <ul style="margin:0;padding-left:20px;color:#333333;font-size:15px;line-height:1.6;">
             ${vocabulary
                .map(
                  (v) =>
                    `<li style="margin-bottom:8px;"><strong>${escapeHtml(v.word)}</strong>: ${formatInlineMarkdown(v.meaning)}</li>`
                )
                .join("")}
           </ul>
         </div>`
              : "";

            const prevQuestion = lastStory?.today_puzzle?.question?.trim();
            const prevAnswer = lastStory?.today_puzzle_answer?.answer?.trim();
            const prevExplanation = lastStory?.today_puzzle_answer?.explanation?.trim();

            const yesterdayPuzzleHtml =
              prevAnswer && prevAnswer.toLowerCase() !== "none"
                ? `<div style="padding:20px;border-radius:8px;margin-bottom:20px;border-left:4px solid #4caf50;background-color:#e8f5e9;">
           <h3 style="margin:0 0 10px 0;color:#1b5e20;font-size:18px;">💡 Yesterday's Reveal</h3>
           ${prevQuestion ? `<p style="margin:0 0 8px 0;font-size:14px;color:#2e7d32;font-style:italic;"><strong>Question:</strong> ${formatInlineMarkdown(prevQuestion)}</p>` : ""}
           <p style="margin:0 0 6px 0;font-size:15px;color:#1b5e20;"><strong>The Answer:</strong> ${escapeHtml(prevAnswer)} 🎉</p>
           ${prevExplanation ? `<p style="margin:0;font-size:14px;color:#2e7d32;line-height:1.5;">${formatInlineMarkdown(prevExplanation)}</p>` : ""}
         </div>`
                : "";

            const todayPuzzleHtml = todayPuzzle
              ? `<div style="padding:20px;border-radius:8px;margin-bottom:20px;border-left:4px solid #fbc02d;background-color:#fff9c4;">
         <h3 style="margin:0 0 10px 0;color:#5d4037;font-size:18px;">🧠 Today's Brain Teaser</h3>
         <p style="margin:0 0 6px 0;font-size:13px;color:#795548;text-transform:uppercase;letter-spacing:0.5px;"><strong>Type:</strong> ${escapeHtml(todayPuzzle.type.toUpperCase())}</p>
         <p style="margin:0 0 10px 0;font-size:15px;color:#333333;line-height:1.6;">${formatInlineMarkdown(todayPuzzle.question)}</p>
         <p style="margin:0;font-size:13px;color:#777777;font-style:italic;">Wait for tomorrow's story to see the answer! 🕵️</p>
       </div>`
              : "";

  const storyHtml = formatStoryParagraphs(story);
  const safeTitle = escapeHtml(title);
  const safePreheader = escapeHtml(preheader);
  const safeTheme = escapeHtml(theme);
  const safeMoral = formatInlineMarkdown(moral);
  const safeAgeBand = escapeHtml(ageBand);
  const readLabel = `${readingTimeMinutes} min read`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${safeTitle}</title>
</head>
<body style="margin:0;padding:16px;background-color:#f9f9f9;font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;line-height:1.6;color:#333333;">
  <div style="display:none;font-size:1px;color:#f9f9f9;line-height:1px;max-height:0px;max-width:0px;opacity:0;overflow:hidden;mso-hide:all;">${safePreheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;margin:0 auto;background-color:#ffffff;border-radius:12px;">
    <tr>
      <td style="padding:28px 24px;">
        <div style="text-align:center;border-bottom:2px dashed #eeeeee;padding-bottom:16px;margin-bottom:24px;">
          <h1 style="margin:0;color:#ff6b6b;font-size:24px;line-height:1.3;">${safeTitle}</h1>
          <p style="margin:6px 0 10px 0;color:#777777;font-style:italic;font-size:15px;">Theme: ${safeTheme}</p>
          <div>
            <span style="display:inline-block;padding:3px 10px;margin:2px;border-radius:999px;background-color:#fff8e1;color:#b45309;font-size:12px;font-weight:bold;">#️⃣ Story #${storyNumber}</span>
            <span style="display:inline-block;padding:3px 10px;margin:2px;border-radius:999px;background-color:#fff0f0;color:#d64545;font-size:12px;font-weight:bold;">📖 ${readLabel}</span>
            <span style="display:inline-block;padding:3px 10px;margin:2px;border-radius:999px;background-color:#eef5ff;color:#3367d6;font-size:12px;font-weight:bold;">🧒 Ages ${safeAgeBand}</span>
          </div>
        </div>

        ${yesterdayPuzzleHtml}

        <div style="margin-bottom:26px;">
          ${storyHtml}
        </div>

        <div style="padding:20px;border-radius:8px;margin-bottom:20px;border-left:4px solid #27ae60;background-color:#f1fbf4;">
          <h3 style="margin:0 0 8px 0;color:#1e8449;font-size:18px;">🌟 The Moral</h3>
          <div style="font-size:16px;font-weight:bold;color:#27ae60;line-height:1.5;">${safeMoral}</div>
        </div>

        ${vocabHtml}

        ${todayPuzzleHtml}

        ${weeklyRecapHtml}

        <div style="text-align:center;font-size:12px;color:#999999;margin-top:28px;border-top:1px solid #eeeeee;padding-top:14px;">
          Generated with ❤️ by Daily Story Bot - Created by Prajwal Acharya
        </div>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function main() {
            try {
              console.log("Starting Daily Story Bot...");
              const isTestMode = process.env.TEST_MODE === "true";
              const forceRun = process.env.FORCE_RUN === "true";
              const ageBand = normalizeAgeBand(process.env.AGE_BAND);
              const now = new Date();
              const todayUtcKey = now.toISOString().slice(0, 10);

              // 1. Load existing stories from monthly archive (with legacy fallback)
              const stories = loadStories();

              // Prevent duplicate generation on accidental same-day reruns
              if (!isTestMode && !forceRun && hasStoryForDate(stories, todayUtcKey)) {
                console.log(
                  `A story for ${todayUtcKey} already exists. Skipping generation (set FORCE_RUN=true to override).`
                );
                if (process.env.GITHUB_ENV) {
                  fs.appendFileSync(process.env.GITHUB_ENV, "story_skipped=true\n", "utf-8");
                }
                return;
              }

              const lastStory = stories[stories.length - 1];
              const history = buildStoryHistory(stories);

              // 2. Generate Story
              const storyNumber = stories.length + 1;
              const result = await generateStory(history, ageBand);
              const readingTimeMinutes = getReadingTimeMinutes(result.story);

              const newEntry: StoryEntry = {
                date: now.toISOString(),
                story_number: storyNumber,
                title: result.title,
                preheader: result.preheader,
                theme: result.theme,
                protagonist: result.protagonist,
                setting: result.setting,
                age_band: result.age_band,
                reading_time_minutes: readingTimeMinutes,
                story: result.story,
                moral: result.moral,
                vocabulary: result.vocabulary,
                today_puzzle: result.today_puzzle,
                today_puzzle_answer: result.today_puzzle_answer,
              };

              console.log(
                `Story #${storyNumber} ("${result.title}") generated successfully (${readingTimeMinutes} min read, ages ${ageBand}).`
              );

              // 3. Save to monthly archive if NOT in test mode
              const allStoriesForRecap = [...stories, newEntry];
              if (!isTestMode) {
                saveStoryEntry(newEntry);
                console.log(`Story saved to stories/${newEntry.date.slice(0, 7)}.json.`);
              } else {
                console.log("Test mode active: skipping archive update.");
              }

              // 4. Optional Sunday Weekly Recap & Vocab Quiz
              const includeWeeklyRecap =
                now.getUTCDay() === 0 || process.env.WEEKLY_RECAP === "true";
              let weeklyRecapHtml = "";
              if (includeWeeklyRecap) {
                const recap = buildWeeklyRecap(allStoriesForRecap, now);
                if (recap) {
                  weeklyRecapHtml = renderWeeklyRecapHtml(recap);
                  console.log(
                    `Included weekly recap (${recap.stories.length} stories, ${recap.quiz.length} quiz questions).`
                  );
                }
              }

              // 5. Set GitHub Actions Environment Variables safely
              if (process.env.GITHUB_ENV) {
                const emailSubject = sanitizeSingleLineEnvValue(
                  `📖 Story #${storyNumber}: ${result.title}`
                );
                const htmlTemplate = buildEmailHtml({
                  storyNumber,
                  title: result.title,
                  preheader: result.preheader,
                  theme: result.theme,
                  ageBand: result.age_band,
                  readingTimeMinutes,
                  story: result.story,
                  moral: result.moral,
                  vocabulary: result.vocabulary,
                  lastStory,
                  todayPuzzle: result.today_puzzle,
                  weeklyRecapHtml,
                });

                appendGithubEnvMultiline(process.env.GITHUB_ENV, "story", htmlTemplate);
                fs.appendFileSync(
                  process.env.GITHUB_ENV,
                  `theme=${sanitizeSingleLineEnvValue(result.theme)}\n`,
                  "utf-8"
                );
                fs.appendFileSync(
                  process.env.GITHUB_ENV,
                  `subject=${emailSubject}\n`,
                  "utf-8"
                );
                fs.appendFileSync(process.env.GITHUB_ENV, "story_skipped=false\n", "utf-8");
                console.log("Set GITHUB_ENV variables.");
              }

              console.log("Daily Story Bot completed successfully.");
            } catch (error) {
              console.error("An error occurred during execution:");
              console.error(error);
              process.exit(1);
            }
          }

          if (require.main === module) {
            main();
          }
