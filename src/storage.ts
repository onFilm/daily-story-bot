import * as fs from "fs";
import * as path from "path";
import { AgeBand, StoriesIndex, StoryEntry } from "./types";

export const STORIES_DIR = path.join(__dirname, "..", "stories");
export const LEGACY_STORIES_FILE = path.join(__dirname, "..", "stories.json");
export const STORIES_INDEX_FILE = path.join(STORIES_DIR, "index.json");

const MONTH_FILE_RE = /^\d{4}-\d{2}\.json$/;

export function getMonthKey(isoDate: string): string {
  if (/^\d{4}-\d{2}/.test(isoDate)) {
    return isoDate.slice(0, 7);
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString().slice(0, 7);
  }
  return parsed.toISOString().slice(0, 7);
}

export function getUtcDateKey(isoDate: string): string {
  if (/^\d{4}-\d{2}-\d{2}/.test(isoDate)) {
    return isoDate.slice(0, 10);
  }
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return "";
  }
  return parsed.toISOString().slice(0, 10);
}

export function normalizeAgeBand(raw?: string): AgeBand {
  const cleaned = raw?.trim();
  if (cleaned === "6-8" || cleaned === "9-12" || cleaned === "6-12") {
    return cleaned;
  }
  return "6-12";
}

export function getReadingTimeMinutes(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 130));
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function listMonthFiles(): string[] {
  if (!fs.existsSync(STORIES_DIR)) {
    return [];
  }
  return fs
    .readdirSync(STORIES_DIR)
    .filter((file) => MONTH_FILE_RE.test(file))
    .sort();
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, "utf-8");
  fs.renameSync(tmpPath, filePath);
}

export function loadStories(): StoryEntry[] {
  const monthFiles = listMonthFiles();
  if (monthFiles.length > 0) {
    const all: StoryEntry[] = [];
    for (const file of monthFiles) {
      const fullPath = path.join(STORIES_DIR, file);
      const raw = fs.readFileSync(fullPath, "utf-8").trim();
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        all.push(...(parsed as StoryEntry[]));
      }
    }
    return all.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  }

  // Fallback for legacy single-file storage
  if (fs.existsSync(LEGACY_STORIES_FILE)) {
    const raw = fs.readFileSync(LEGACY_STORIES_FILE, "utf-8").trim();
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as StoryEntry[]).sort((a, b) =>
          (a.date || "").localeCompare(b.date || "")
        )
      : [];
  }

  return [];
}

export function hasStoryForDate(stories: StoryEntry[], utcDateKey: string): boolean {
  return stories.some((entry) => getUtcDateKey(entry.date) === utcDateKey);
}

export function saveStoryEntry(entry: StoryEntry): void {
  fs.mkdirSync(STORIES_DIR, { recursive: true });

  const month = getMonthKey(entry.date);
  const monthFilePath = path.join(STORIES_DIR, `${month}.json`);

  let monthEntries: StoryEntry[] = [];
  if (fs.existsSync(monthFilePath)) {
    const raw = fs.readFileSync(monthFilePath, "utf-8").trim();
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        monthEntries = parsed as StoryEntry[];
      }
    }
  }

  monthEntries.push(entry);
  monthEntries.sort((a, b) => (a.date || "").localeCompare(b.date || ""));
  writeJsonAtomic(monthFilePath, monthEntries);

  // Refresh lightweight index metadata
  const allStories = loadStories();
  const months = listMonthFiles().map((file) => file.replace(/\.json$/, ""));
  const index: StoriesIndex = {
    months,
    totalStories: allStories.length,
    latestDate:
      allStories.length > 0 ? allStories[allStories.length - 1].date : entry.date,
  };
  writeJsonAtomic(STORIES_INDEX_FILE, index);
}
