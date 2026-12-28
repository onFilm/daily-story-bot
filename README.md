# Daily Story Bot

A GitHub Actions based automation system that generates a daily inspirational story for kids using Google's Gemini API, stores it in a monthly JSON archive, builds a searchable GitHub Pages archive (with flashcards & Read Aloud), and delivers it via email.

## Features
- **Kids-Focused AI Stories:** Uses Google's Gemini API (`gemini-3.5-flash-lite` by default, configurable via `GEMINI_MODEL` with automatic fallback) to create engaging, funny, and uplifting stories with configurable age bands (`6-8`, `9-12`, or `6-12`) and an automatic reading-time badge.
- **Anti-Repetition Engine:** Rotates through 22 themes, 24 diverse protagonists, 22 imaginative settings, and 5 puzzle types (`riddle`, `logic`, `pattern`, `mystery`, `word`), while feeding recent vocabulary words, puzzle answers, and character names into the prompt as a "do not repeat" list.
- **Validated Structured Output:** Enforces JSON shape at runtime before persisting or emailing, automatically retrying on malformed responses.
- **Accurate Daily Brain Teasers:** Reuses yesterday's stored puzzle question, answer, and explanation directly (no LLM regeneration), and schedules today's new puzzle answer for tomorrow's reveal.
- **Sunday Weekly Recap & Vocab Quiz:** Every Sunday (UTC), appends a recap of the past 7 days of stories plus a 5-word multiple-choice vocabulary quiz with an answer key.
- **Email-Client-Friendly HTML:** Escapes all generated content, uses properly wrapped `<p>` tags, and applies inline CSS styles for consistent rendering across Gmail and Outlook.
- **Monthly Archive Storage:** Splits stories into `stories/YYYY-MM.json` files with a lightweight `stories/index.json` metadata file to keep daily git diffs small.
- **Static Web Archive (`_site/`):** Generates a responsive, zero-dependency site with search, theme/month/puzzle filters, click-to-reveal puzzle answers, interactive vocabulary flashcards, and browser-native Read Aloud (`speechSynthesis`).
- **Safe Workflow Execution:** Includes concurrency locking, duplicate same-day run protection (override with `FORCE_RUN`), TypeScript build verification, and secret-based email recipients.

## Architecture Overview
- `src/prompt.md`: Externalized Markdown storyteller prompt template.
- `src/types.ts`: Shared TypeScript interfaces.
- `src/storage.ts`: Monthly archive loader/saver (`stories/YYYY-MM.json`), HTML escaping, reading-time calculation, and date/age helpers.
- `src/generateStory.ts`: Gemini API orchestration, anti-repetition selection, placeholder replacement, and strict runtime JSON validation.
- `src/weeklyRecap.ts`: Sunday weekly recap and 5-word vocabulary quiz builder/renderer.
- `src/buildSite.ts`: Static GitHub Pages archive generator (`npm run build:site` → `_site/`).
- `src/index.ts`: Main entrypoint managing history loading, duplicate-day checks, persistence, HTML email rendering, and safe `GITHUB_ENV` output.
- `.github/workflows/daily-story.yml`: Daily cron job (`07:00 UTC`), builds, commits `stories/`, and sends email via `dawidd6/action-send-mail@v3`.
- `.github/workflows/deploy-pages.yml`: Builds and deploys the static web archive to GitHub Pages.

## Local Setup

### Prerequisites
- Node.js (v18+)
- A Google Gemini API Key (Get one from [Google AI Studio](https://aistudio.google.com/))

### 1. Installation
```bash
npm install
cp .env.example .env
```

### 2. Environment Variables
Edit `.env`:
```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
AGE_BAND=6-12
TEST_MODE=false
FORCE_RUN=false
WEEKLY_RECAP=false
```

### 3. Run Locally
```bash
npm run build       # TypeScript compile check
npm start           # Generate a story and save to stories/YYYY-MM.json
npm run build:site  # Generate the static web archive in _site/
```
> Email delivery is handled by GitHub Actions; running `npm start` locally generates and stores the story only.

## GitHub Actions Deployment

Go to **Settings** → **Secrets and variables** → **Actions** and configure:

- **Secrets:**
  - `GEMINI_API_KEY`: Your Google Gemini API Key
  - `EMAIL_USERNAME`: Your Gmail address
  - `EMAIL_PASSWORD`: Your 16-character Gmail App Password
  - `EMAIL_TO`: Comma-separated list of recipient email addresses
  - `EMAIL_BCC`: (Optional) Comma-separated BCC email addresses
  - `TEST_EMAIL_TO`: Email address used when triggering **Test Mode**
- **Variables (Optional):**
  - `GEMINI_MODEL`: Defaults to `gemini-3.5-flash-lite`
  - `AGE_BAND`: Defaults to `6-12` (`6-8`, `9-12`, or `6-12`)

To enable the static archive website, go to **Settings** → **Pages** → **Source** and select **GitHub Actions**.

## Optional Future Extensions
- **AI illustrations / hosted TTS:** Because this repo intentionally avoids external cloud storage, Read Aloud uses the browser's built-in Web Speech API. If you want generated thumbnails or MP3 audio in emails, you can plug in an object store (e.g., Cloudflare R2 or S3) and persist media URLs on each `StoryEntry`.
- **SDK Migration:** `@google/generative-ai` (`0.11.x`) is in maintenance mode; when running in an environment with `npm`, consider migrating to `@google/genai`.
