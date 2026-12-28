import { GoogleGenerativeAI } from "@google/generative-ai";
import * as fs from "fs";
import * as path from "path";
import {
  AgeBand,
  GeneratedStoryResult,
  PuzzleType,
  StoryHistory,
  VocabularyItem,
} from "./types";

const THEMES = [
  "friendship and loyalty",
  "standing up to bullies",
  "discovering hidden talents",
  "overcoming fear of failure",
  "teamwork and cooperation",
  "empathy and kindness",
  "honesty and integrity",
  "taking responsibility",
  "digital balance and outdoor adventures",
  "self-acceptance and body positivity",
  "dealing with peer pressure",
  "resilience after a setback",
  "dealing with cyberbullying",
  "the value of hard work",
  "handling changing friendships",
  "navigating middle school drama",
  "the importance of listening",
  "discovering your passion",
  "forgiving a friend",
  "embracing your uniqueness",
  "the power of a positive attitude",
  "dealing with jealousy",
];

const PUZZLE_TYPES: readonly PuzzleType[] = [
  "riddle",
  "logic",
  "pattern",
  "mystery",
  "word",
];

const PUZZLE_TYPE_GUIDES: Record<PuzzleType, string> = {
  riddle:
    "Write a clever, original riddle describing an everyday object, animal, or idea. Avoid classic overused riddles.",
  logic:
    "Write a short, fun logic question using clues (who sits where, which snack is whose, simple order or counting reasoning) with one clear, unambiguous answer.",
  pattern:
    "Write a playful number, letter, emoji, or sequence pattern challenge where kids figure out what comes next and why.",
  mystery:
    "Write a cozy, non-scary mini mystery with 2–3 clear clues (e.g., who borrowed the cupcake or which key opens the box) that kids can solve by thinking carefully.",
  word:
    "Write a fun word puzzle (such as a scrambled word, anagram, word ladder, rhyming clue, or hidden-word challenge) that avoids overused clichés.",
};

const AGE_BAND_GUIDES: Record<AgeBand, string> = {
  "6-8":
    "Use shorter, bouncy sentences, super clear words, gentle silly humor, and beginner-friendly vocabulary.",
  "9-12":
    "Use slightly richer storytelling, clever humor, relatable school or hobby moments, and engaging intermediate vocabulary.",
  "6-12":
    "Keep sentences clear and readable so both younger (6–8) and older (9–12) kids enjoy the story and learn from the vocabulary.",
};

const PROTAGONISTS = [
  "Maya, a curious 9-year-old inventor",
  "Kofi, a cheerful young drummer",
  "Hana, a clever origami artist",
  "Mateo, a daydreaming soccer goalie",
  "Ananya, an enthusiastic junior botanist",
  "Tessa, a speedy skateboarder with mismatched socks",
  "Ollie, a polite little octopus who loves juggling",
  "Zara, a brave young stargazer",
  "Sora, a gentle fox who writes poems",
  "Nikhil, a giggling pancake-flipping chef",
  "Milo, a tiny blue robot learning how to tell jokes",
  "Amara, a creative cardboard-fort architect",
  "Bram, a determined hedgehog baker",
  "Juniper, a cheerful red panda who collects buttons",
  "Luka, a thoughtful sea otter who repairs wooden toys",
  "Priya, a curious young detective with a magnifying glass",
  "Eli, a shy chameleon who loves watercolor painting",
  "Farah, an energetic mountain goat who loves flying kites",
  "Ravi, a friendly pelican who delivers island postcards",
  "Nadia, a clever young violinist who loves science",
  "Theo, a sleepy sloth who turns out to be a great chess player",
  "Mei, a bright young kite-maker who loves windy days",
  "Samir, a kind-hearted elephant calf who remembers every birthday",
  "Cleo, a cheeky magpie who collects shiny pebbles",
];

const SETTINGS = [
  "a bustling sunlit bakery on Maple Street",
  "a floating treehouse library above a meadow",
  "a cozy neighborhood science fair",
  "a colorful coral reef village",
  "a snowy mountain train chugging past pine valleys",
  "a rainy-day rooftop garden in a big city",
  "a sunny beach town during the annual kite festival",
  "a friendly little space station orbiting a ringed planet",
  "an old-fashioned toyshop with ticking clocks and wind-up birds",
  "a lively weekend farmers' market",
  "a breezy hilltop observatory full of telescopes",
  "a cheerful botanical greenhouse packed with giant ferns",
  "a bustling elementary school art room",
  "a bright desert oasis market with patterned tents",
  "a sleepy harbor village with painted wooden boats",
  "a cozy hillside windmill that grinds cinnamon flour",
  "a sparkling river dock with a community canoe club",
  "a charming puppet theater in the park",
  "a busy community makerspace full of recycled cardboard",
  "a breezy island lighthouse with a spiral staircase",
  "a sunny orchard during apple-picking week",
  "a lively neighborhood ice-skating pond",
];

const DEFAULT_FALLBACK_MODEL = "gemini-3.5-flash-lite";
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2000;

  function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function dedupeRecent(items: string[] = []): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of items) {
      const cleaned = raw.trim();
      const key = cleaned.toLowerCase();
      if (!cleaned || seen.has(key)) continue;
      seen.add(key);
      result.push(cleaned);
    }
    return result;
  }

  function pickFresh(pool: readonly string[], recent: string[] = []): string {
    const excludeWindow = Math.max(1, pool.length - 5);
    const recentKeys = new Set(
      recent.slice(-excludeWindow).map((item) => item.trim().toLowerCase())
    );
    const candidates = pool.filter(
      (item) => !recentKeys.has(item.trim().toLowerCase())
    );
    const source = candidates.length > 0 ? candidates : pool;
    return source[Math.floor(Math.random() * source.length)];
  }

  function pickNextPuzzleType(lastPuzzleType?: string): PuzzleType {
    const normalized = lastPuzzleType?.trim().toLowerCase() as PuzzleType;
    const idx = PUZZLE_TYPES.indexOf(normalized);
    if (idx === -1) {
      return PUZZLE_TYPES[0];
    }
    return PUZZLE_TYPES[(idx + 1) % PUZZLE_TYPES.length];
  }

  function replacePlaceholder(template: string, token: string, value: string): string {
    return template.replaceAll(token, () => value);
  }

  function formatAvoidList(items: string[] | undefined): string {
    const unique = dedupeRecent(items);
    return unique.length > 0 ? unique.join(", ") : "None";
  }

  function requireNonEmptyString(value: unknown, fieldName: string): string {
    if (typeof value !== "string" || value.trim().length === 0) {
      throw new Error(`Invalid Gemini response: "${fieldName}" must be a non-empty string`);
    }
    return value.trim();
  }

  function validateStoryPayload(
    raw: unknown,
    expectedPuzzleType: PuzzleType
  ): Omit<GeneratedStoryResult, "theme" | "protagonist" | "setting" | "age_band"> {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      throw new Error("Invalid Gemini response: root payload must be a JSON object");
    }

    const obj = raw as Record<string, unknown>;
    const title = requireNonEmptyString(obj.title, "title").replace(/[\r\n]+/g, " ");
    const preheader = requireNonEmptyString(obj.preheader, "preheader").replace(
      /[\r\n]+/g,
      " "
    );
    const story = requireNonEmptyString(obj.story, "story");
    const moral = requireNonEmptyString(obj.moral, "moral");

    if (!Array.isArray(obj.vocabulary) || obj.vocabulary.length === 0) {
      throw new Error('Invalid Gemini response: "vocabulary" must be a non-empty array');
    }

    const vocabulary: VocabularyItem[] = obj.vocabulary.map((item, index) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error(`Invalid Gemini response: vocabulary[${index}] must be an object`);
      }
      const v = item as Record<string, unknown>;
      return {
        word: requireNonEmptyString(v.word, `vocabulary[${index}].word`),
        meaning: requireNonEmptyString(v.meaning, `vocabulary[${index}].meaning`),
      };
    });

    if (
      !obj.today_puzzle ||
      typeof obj.today_puzzle !== "object" ||
      Array.isArray(obj.today_puzzle)
    ) {
      throw new Error('Invalid Gemini response: "today_puzzle" must be an object');
    }
    const puzzleObj = obj.today_puzzle as Record<string, unknown>;
    const question = requireNonEmptyString(puzzleObj.question, "today_puzzle.question");

    if (
      !obj.today_puzzle_answer ||
      typeof obj.today_puzzle_answer !== "object" ||
      Array.isArray(obj.today_puzzle_answer)
    ) {
      throw new Error(
        'Invalid Gemini response: "today_puzzle_answer" must be an object'
      );
    }
    const answerObj = obj.today_puzzle_answer as Record<string, unknown>;
    const answer = requireNonEmptyString(
      answerObj.answer,
      "today_puzzle_answer.answer"
    );
    const explanation = requireNonEmptyString(
      answerObj.explanation,
      "today_puzzle_answer.explanation"
    );

    return {
      title,
      preheader,
      story,
      moral,
      vocabulary,
      today_puzzle: {
        type: expectedPuzzleType,
        question,
      },
      today_puzzle_answer: {
        answer,
        explanation,
      },
    };
  }

  export async function generateStory(
    history: StoryHistory = {},
      ageBand: AgeBand = "6-12"
): Promise<GeneratedStoryResult> {
      const apiKey = process.env.GEMINI_API_KEY;
      if(!apiKey) {
        throw new Error("GEMINI_API_KEY is not set in environment variables");
      }

  const genAI = new GoogleGenerativeAI(apiKey);
      const primaryModelName =
        process.env.GEMINI_MODEL?.trim() || DEFAULT_FALLBACK_MODEL;
      const fallbackModelName =
        primaryModelName !== DEFAULT_FALLBACK_MODEL
          ? DEFAULT_FALLBACK_MODEL
          : undefined;

      const randomTheme = pickFresh(THEMES, history.recentThemes);
      const protagonist = pickFresh(PROTAGONISTS, history.recentProtagonists);
      const setting = pickFresh(SETTINGS, history.recentSettings);
      const puzzleType = pickNextPuzzleType(history.lastPuzzleType);
      const puzzleTypeGuide = PUZZLE_TYPE_GUIDES[puzzleType];
      const ageBandGuide = AGE_BAND_GUIDES[ageBand];

      const promptTemplatePath = path.join(__dirname, "prompt.md");
      const promptTemplate = fs.readFileSync(promptTemplatePath, "utf-8");

      const protagonistFirstName = protagonist.split(",")[0]?.trim().toLowerCase();
      const avoidCharacters = (history.recentCharacterNames || []).filter(
        (name) => name.trim().toLowerCase() !== protagonistFirstName
      );

      let prompt = promptTemplate;
      prompt = replacePlaceholder(prompt, "${randomTheme}", randomTheme);
      prompt = replacePlaceholder(prompt, "${ageBand}", ageBand);
      prompt = replacePlaceholder(prompt, "${ageBandGuide}", ageBandGuide);
      prompt = replacePlaceholder(prompt, "${protagonist}", protagonist);
      prompt = replacePlaceholder(prompt, "${setting}", setting);
      prompt = replacePlaceholder(
        prompt,
        "${avoidCharacters}",
        formatAvoidList(avoidCharacters)
      );
      prompt = replacePlaceholder(
        prompt,
        "${avoidVocabWords}",
        formatAvoidList(history.recentVocabWords)
      );
      prompt = replacePlaceholder(prompt, "${puzzleType}", puzzleType);
      prompt = replacePlaceholder(prompt, "${puzzleTypeGuide}", puzzleTypeGuide);
      prompt = replacePlaceholder(
        prompt,
        "${avoidPuzzleAnswers}",
        formatAvoidList(history.recentPuzzleAnswers)
      );

      for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        const activeModelName =
          attempt === MAX_RETRIES && fallbackModelName
            ? fallbackModelName
            : primaryModelName;
        const model = genAI.getGenerativeModel({
          model: activeModelName,
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.95,
          },
        });
        try {
          console.log(
            `Generating story with "${activeModelName}" for theme: "${randomTheme}" | age: "${ageBand}" | protagonist: "${protagonist}" | setting: "${setting}" | puzzle: "${puzzleType}" (Attempt ${attempt}/${MAX_RETRIES})...`
          );
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const text = response.text();

        if (!text) {
          throw new Error("Empty response received from Gemini");
        }

        const parsed: unknown = JSON.parse(text);
        const validated = validateStoryPayload(parsed, puzzleType);

        return {
          theme: randomTheme,
          protagonist,
          setting,
          age_band: ageBand,
          ...validated,
        };
      } catch (error) {
        console.error(`Attempt ${attempt} failed:`, error);
        if (attempt === MAX_RETRIES) {
          throw new Error(`Failed to generate story after ${MAX_RETRIES} attempts.`);
        }
        await sleep(RETRY_DELAY_MS * attempt);
      }
    }
    throw new Error("Unexpected error in generateStory");
  }
