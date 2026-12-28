import * as fs from "fs";
import * as path from "path";
import { getMonthKey, getReadingTimeMinutes, loadStories } from "./storage";
import { StoryEntry } from "./types";

const OUTPUT_DIR = path.join(__dirname, "..", "_site");
const MONTHS_OUT_DIR = path.join(OUTPUT_DIR, "months");

interface ArchiveIndex {
  months: string[];
  themes: string[];
  puzzleTypes: string[];
  totalStories: number;
  totalVocab: number;
  latestDate: string;
}

function renderIndexHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Daily Story Bot Archive</title>
<style>
  :root {
    --bg: #fffaf3;
    --surface: #ffffff;
    --ink: #2b2d42;
    --muted: #6c757d;
    --accent: #ff6b6b;
    --accent-soft: #fff0f0;
    --blue: #3b82f6;
    --blue-soft: #eff6ff;
    --green: #16a34a;
    --green-soft: #f0fdf4;
    --yellow: #eab308;
    --yellow-soft: #fefce8;
    --purple: #7c3aed;
    --purple-soft: #f5f3ff;
    --border: #ece4d8;
    --radius: 14px;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    background: var(--bg);
    color: var(--ink);
    line-height: 1.6;
  }
  header {
    background: linear-gradient(135deg, #fff3e6 0%, #ffe6eb 100%);
    border-bottom: 2px dashed var(--border);
    padding: 28px 16px 20px;
    text-align: center;
  }
  header h1 { margin: 0; font-size: 2rem; color: #d9485f; }
  header p { margin: 6px 0 14px; color: var(--muted); }
  .stats {
    display: flex;
    gap: 10px;
    justify-content: center;
    flex-wrap: wrap;
    margin-bottom: 16px;
  }
  .stat-pill {
    background: var(--surface);
    border: 1px solid var(--border);
    padding: 4px 12px;
    border-radius: 999px;
    font-size: 0.85rem;
    font-weight: 600;
  }
  .tabs {
    display: inline-flex;
    gap: 6px;
    background: rgba(255,255,255,0.8);
    padding: 4px;
    border-radius: 999px;
    border: 1px solid var(--border);
  }
  .tab-btn {
    border: none;
    background: transparent;
    padding: 8px 18px;
    border-radius: 999px;
    font-weight: 600;
    font-size: 0.95rem;
    cursor: pointer;
    color: var(--muted);
  }
  .tab-btn.active {
    background: var(--accent);
    color: #fff;
  }
  main {
    max-width: 960px;
    margin: 0 auto;
    padding: 20px 16px 48px;
  }
  .controls {
    display: grid;
    grid-template-columns: 2fr 1fr 1fr 1fr;
    gap: 10px;
    margin-bottom: 20px;
  }
  @media (max-width: 720px) {
    .controls { grid-template-columns: 1fr 1fr; }
  }
  input, select {
    width: 100%;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 10px;
    background: var(--surface);
    color: var(--ink);
    font-size: 0.95rem;
  }
  .card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: 22px;
    margin-bottom: 18px;
    box-shadow: 0 3px 12px rgba(0,0,0,0.03);
  }
  .card-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 12px;
    flex-wrap: wrap;
    margin-bottom: 12px;
  }
  .card-title { margin: 0; font-size: 1.25rem; color: #c93b52; text-transform: capitalize; }
  .badges { display: flex; gap: 6px; flex-wrap: wrap; margin-top: 6px; }
  .badge {
    font-size: 0.78rem;
    font-weight: 600;
    padding: 2px 9px;
    border-radius: 999px;
  }
  .badge-date { background: #f3f4f6; color: #4b5563; }
  .badge-read { background: var(--accent-soft); color: #d64545; }
  .badge-age { background: var(--blue-soft); color: #2563eb; }
  .btn {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--ink);
    padding: 7px 14px;
    border-radius: 999px;
    cursor: pointer;
    font-weight: 600;
    font-size: 0.85rem;
  }
  .btn:hover { background: #fff4e8; }
  .btn-primary { background: var(--accent); color: #fff; border-color: var(--accent); }
  .btn-primary:hover { background: #f05252; }
  .story-text p { margin: 0 0 12px; font-size: 1.02rem; }
  .box {
    border-radius: 10px;
    padding: 14px 16px;
    margin-top: 12px;
    border-left: 4px solid var(--blue);
    background: var(--blue-soft);
  }
  .box h4 { margin: 0 0 6px; font-size: 0.98rem; }
  .box-moral { border-left-color: var(--green); background: var(--green-soft); }
  .box-puzzle { border-left-color: var(--yellow); background: var(--yellow-soft); }
  .vocab-list { margin: 0; padding-left: 18px; }
  .puzzle-answer {
    margin-top: 10px;
    padding: 10px 12px;
    background: #fff;
    border-radius: 8px;
    border: 1px dashed #eab308;
    display: none;
  }
  .puzzle-answer.open { display: block; }
  .flashcard-controls {
    display: flex;
    gap: 10px;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    margin-bottom: 18px;
  }
  .flashcard-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 14px;
  }
  .flashcard {
    background: var(--surface);
    border: 2px solid var(--border);
    border-radius: var(--radius);
    padding: 22px 16px;
    min-height: 140px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
    cursor: pointer;
    transition: transform 0.15s ease, border-color 0.15s ease;
  }
  .flashcard:hover { transform: translateY(-2px); border-color: var(--purple); }
  .flashcard.flipped { background: var(--purple-soft); border-color: var(--purple); }
  .flashcard-word { font-size: 1.25rem; font-weight: 700; color: var(--purple); }
  .flashcard-meaning { font-size: 0.95rem; color: var(--ink); }
  .flashcard-hint { font-size: 0.75rem; color: var(--muted); margin-top: 8px; }
  .empty { text-align: center; color: var(--muted); padding: 36px 16px; }
  .hidden { display: none; }
</style>
</head>
<body>
<header>
  <h1>✨ Daily Story Bot Archive</h1>
  <p>Kid-safe inspirational stories, vocabulary builders, and daily brain teasers.</p>
  <div class="stats" id="stats"></div>
  <div class="tabs">
    <button class="tab-btn active" id="tab-stories" type="button">📖 Stories</button>
    <button class="tab-btn" id="tab-vocab" type="button">🃏 Vocabulary Flashcards</button>
  </div>
</header>

<main>
  <section id="view-stories">
    <div class="controls">
      <input type="search" id="search" placeholder="Search stories, morals, or words...">
      <select id="filter-month"></select>
      <select id="filter-theme"></select>
      <select id="filter-puzzle"></select>
    </div>
    <div id="stories-list"></div>
  </section>

  <section id="view-vocab" class="hidden">
    <div class="flashcard-controls">
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        <select id="vocab-month" style="width:auto;"></select>
        <input type="search" id="vocab-search" placeholder="Filter vocabulary..." style="width:220px;">
      </div>
      <button class="btn btn-primary" id="shuffle-vocab" type="button">🔀 Shuffle Cards</button>
    </div>
    <div class="flashcard-grid" id="flashcard-grid"></div>
  </section>
</main>

<script>
(function () {
  var state = {
    index: null,
    monthCache: {},
    currentStories: [],
    currentVocab: [],
    speakingId: null
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function appendFormattedText(parent, text) {
    var input = String(text || "");
    var pattern = /\\*\\*([^\\s*](?:[^*]*[^\\s*])?)\\*\\*|\\*([^\\s*](?:[^*]*[^\\s*])?)\\*/g;
    var lastIndex = 0;
    var match;
    while ((match = pattern.exec(input)) !== null) {
      if (match.index > lastIndex) {
        parent.appendChild(document.createTextNode(input.slice(lastIndex, match.index)));
      }
      if (match[1] !== undefined) {
        parent.appendChild(el("strong", "", match[1]));
      } else if (match[2] !== undefined) {
        parent.appendChild(el("em", "", match[2]));
      }
      lastIndex = pattern.lastIndex;
    }
    if (lastIndex < input.length) {
      parent.appendChild(document.createTextNode(input.slice(lastIndex)));
    }
  }

  function stopSpeaking() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    state.speakingId = null;
    document.querySelectorAll("[data-speak-btn]").forEach(function (btn) {
      btn.textContent = "🔊 Read Aloud";
    });
  }

  function toggleSpeak(id, text, btn) {
    if (!("speechSynthesis" in window)) {
      alert("Sorry, your browser does not support Read Aloud.");
      return;
    }
    if (state.speakingId === id) {
      stopSpeaking();
      return;
    }
    stopSpeaking();
    var utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.92;
    utter.pitch = 1.05;
    utter.onend = stopSpeaking;
    utter.onerror = stopSpeaking;
    state.speakingId = id;
    btn.textContent = "⏹ Stop";
    window.speechSynthesis.speak(utter);
  }

  function loadMonth(monthKey) {
    if (state.monthCache[monthKey]) {
      return Promise.resolve(state.monthCache[monthKey]);
    }
    return fetch("./months/" + monthKey + ".json")
      .then(function (res) { return res.json(); })
      .then(function (data) {
        state.monthCache[monthKey] = data;
        return data;
      });
  }

  function loadSelectedMonths(monthValue) {
    var months = monthValue === "all" ? state.index.months : [monthValue];
    return Promise.all(months.map(loadMonth)).then(function (chunks) {
      var combined = [];
      chunks.forEach(function (arr) { combined = combined.concat(arr); });
      combined.sort(function (a, b) {
        return (b.date || "").localeCompare(a.date || "");
      });
      return combined;
    });
  }

  function renderStories() {
    var container = document.getElementById("stories-list");
    container.innerHTML = "";
    var query = document.getElementById("search").value.trim().toLowerCase();
    var theme = document.getElementById("filter-theme").value;
    var puzzleType = document.getElementById("filter-puzzle").value;

    var filtered = state.currentStories.filter(function (s) {
      if (theme !== "all" && s.theme !== theme) return false;
      var pType = (s.today_puzzle && s.today_puzzle.type) ? String(s.today_puzzle.type).toLowerCase() : "";
      if (puzzleType !== "all" && pType !== puzzleType) return false;
      if (query) {
        var vocabText = (s.vocabulary || []).map(function (v) { return v.word + " " + v.meaning; }).join(" ");
        var haystack = [s.title || "", s.preheader || "", s.theme, s.story, s.moral, vocabText, s.protagonist || "", s.setting || ""].join(" ").toLowerCase();
        if (haystack.indexOf(query) === -1) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      container.appendChild(el("div", "empty", "No stories match your filters yet. Try a different search!"));
      return;
    }

    filtered.forEach(function (s, idx) {
      var card = el("article", "card");
      var header = el("div", "card-header");
      var titleWrap = el("div");
      titleWrap.appendChild(el("h2", "card-title", s.title || s.theme || "Daily Story"));

      var badges = el("div", "badges");
      if (s.story_number) {
        badges.appendChild(el("span", "badge badge-date", "#" + s.story_number));
      }
      badges.appendChild(el("span", "badge badge-date", (s.date || "").slice(0, 10)));
      var readMins = s.reading_time_minutes || Math.max(1, Math.round((s.story || "").split(/\\s+/).length / 130));
      badges.appendChild(el("span", "badge badge-read", "📖 " + readMins + " min read"));
      badges.appendChild(el("span", "badge badge-age", "🧒 Ages " + (s.age_band || "6-12")));
      titleWrap.appendChild(badges);

      var speakBtn = el("button", "btn", "🔊 Read Aloud");
      speakBtn.type = "button";
      speakBtn.setAttribute("data-speak-btn", "1");
      var storyId = (s.date || "") + "-" + idx;
      speakBtn.addEventListener("click", function () {
        var spoken = ((s.story || "") + " The moral is: " + (s.moral || "")).replace(/\\*+/g, "");
        toggleSpeak(storyId, spoken, speakBtn);
      });

      header.appendChild(titleWrap);
      header.appendChild(speakBtn);
      card.appendChild(header);

      var storyDiv = el("div", "story-text");
      String(s.story || "").split(/\\n\\s*\\n/).forEach(function (para) {
        if (para.trim()) {
          var pEl = el("p", "");
          appendFormattedText(pEl, para.trim());
          storyDiv.appendChild(pEl);
        }
      });
      card.appendChild(storyDiv);

      var moralBox = el("div", "box box-moral");
      moralBox.appendChild(el("h4", "", "🌟 The Moral"));
      var moralBody = el("div", "");
      appendFormattedText(moralBody, s.moral || "");
      moralBox.appendChild(moralBody);
      card.appendChild(moralBox);

      if (Array.isArray(s.vocabulary) && s.vocabulary.length > 0) {
        var vocabBox = el("div", "box");
        vocabBox.appendChild(el("h4", "", "📚 New Vocabulary"));
        var ul = el("ul", "vocab-list");
        s.vocabulary.forEach(function (v) {
          var li = el("li");
          li.appendChild(el("strong", "", v.word || ""));
          li.appendChild(document.createTextNode(": " + (v.meaning || "")));
          ul.appendChild(li);
        });
        vocabBox.appendChild(ul);
        card.appendChild(vocabBox);
      }

      if (s.today_puzzle && s.today_puzzle.question) {
        var pBox = el("div", "box box-puzzle");
        pBox.appendChild(el("h4", "", "🧠 Brain Teaser (" + String(s.today_puzzle.type || "riddle").toUpperCase() + ")"));
        pBox.appendChild(el("p", "", s.today_puzzle.question));
        if (s.today_puzzle_answer && s.today_puzzle_answer.answer) {
          var revealBtn = el("button", "btn", "👀 Reveal Answer");
          revealBtn.type = "button";
          var ansDiv = el("div", "puzzle-answer");
          var ansLine = el("div");
          ansLine.appendChild(el("strong", "", "Answer: "));
          ansLine.appendChild(document.createTextNode(s.today_puzzle_answer.answer));
          ansDiv.appendChild(ansLine);
          if (s.today_puzzle_answer.explanation) {
            ansDiv.appendChild(el("div", "", s.today_puzzle_answer.explanation));
          }
          revealBtn.addEventListener("click", function () {
            var isOpen = ansDiv.classList.toggle("open");
            revealBtn.textContent = isOpen ? "🙈 Hide Answer" : "👀 Reveal Answer";
          });
          pBox.appendChild(revealBtn);
          pBox.appendChild(ansDiv);
        }
        card.appendChild(pBox);
      }

      container.appendChild(card);
    });
  }

  function renderVocab() {
    var grid = document.getElementById("flashcard-grid");
    grid.innerHTML = "";
    var q = document.getElementById("vocab-search").value.trim().toLowerCase();
    var items = state.currentVocab.filter(function (item) {
      if (!q) return true;
      return item.word.toLowerCase().indexOf(q) !== -1 || item.meaning.toLowerCase().indexOf(q) !== -1;
    });

    if (items.length === 0) {
      grid.appendChild(el("div", "empty", "No vocabulary cards found."));
      return;
    }

    items.forEach(function (item) {
      var card = el("div", "flashcard");
      var face = el("div", "flashcard-word", item.word);
      var hint = el("div", "flashcard-hint", "Tap to see meaning");
      var flipped = false;
      card.appendChild(face);
      card.appendChild(hint);
      card.addEventListener("click", function () {
        flipped = !flipped;
        card.classList.toggle("flipped", flipped);
        face.className = flipped ? "flashcard-meaning" : "flashcard-word";
        face.textContent = flipped ? item.meaning : item.word;
        hint.textContent = flipped ? "Tap to flip back (" + item.date + ")" : "Tap to see meaning";
      });
      grid.appendChild(card);
    });
  }

  function buildVocabFromStories(stories) {
    var seen = {};
    var out = [];
    stories.forEach(function (s) {
      (s.vocabulary || []).forEach(function (v) {
        if (!v || !v.word || !v.meaning) return;
        var key = String(v.word).trim().toLowerCase();
        if (seen[key]) return;
        seen[key] = true;
        out.push({
          word: String(v.word).trim(),
          meaning: String(v.meaning).trim(),
          date: (s.date || "").slice(0, 10)
        });
      });
    });
    return out;
  }

  function populateSelect(id, labelAll, values) {
    var sel = document.getElementById(id);
    sel.innerHTML = "";
    var allOpt = el("option", "", labelAll);
    allOpt.value = "all";
    sel.appendChild(allOpt);
    values.forEach(function (v) {
      var opt = el("option", "", v);
      opt.value = v;
      sel.appendChild(opt);
    });
  }

  function init() {
    fetch("./archive-index.json")
      .then(function (res) { return res.json(); })
      .then(function (index) {
        state.index = index;
        var stats = document.getElementById("stats");
        stats.appendChild(el("span", "stat-pill", "📚 " + index.totalStories + " stories"));
        stats.appendChild(el("span", "stat-pill", "🧠 " + index.totalVocab + " unique words"));
        stats.appendChild(el("span", "stat-pill", "🗓 Updated " + (index.latestDate || "").slice(0, 10)));

        var monthsDesc = index.months.slice().reverse();
        populateSelect("filter-month", "All months", monthsDesc);
        populateSelect("vocab-month", "All months", monthsDesc);
        populateSelect("filter-theme", "All themes", index.themes);
        populateSelect("filter-puzzle", "All puzzle types", index.puzzleTypes);

        var defaultMonth = monthsDesc[0] || "all";
        document.getElementById("filter-month").value = defaultMonth;
        document.getElementById("vocab-month").value = defaultMonth;

        return loadSelectedMonths(defaultMonth).then(function (stories) {
          state.currentStories = stories;
          state.currentVocab = buildVocabFromStories(stories);
          renderStories();
          renderVocab();
        });
      })
      .catch(function (err) {
        document.getElementById("stories-list").appendChild(
          el("div", "empty", "Could not load archive data: " + err.message)
        );
      });

    document.getElementById("search").addEventListener("input", renderStories);
    document.getElementById("filter-theme").addEventListener("change", renderStories);
    document.getElementById("filter-puzzle").addEventListener("change", renderStories);
    document.getElementById("filter-month").addEventListener("change", function (e) {
      stopSpeaking();
      loadSelectedMonths(e.target.value).then(function (stories) {
        state.currentStories = stories;
        renderStories();
      });
    });

    document.getElementById("vocab-search").addEventListener("input", renderVocab);
    document.getElementById("vocab-month").addEventListener("change", function (e) {
      loadSelectedMonths(e.target.value).then(function (stories) {
        state.currentVocab = buildVocabFromStories(stories);
        renderVocab();
      });
    });
    document.getElementById("shuffle-vocab").addEventListener("click", function () {
      for (var i = state.currentVocab.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = state.currentVocab[i];
        state.currentVocab[i] = state.currentVocab[j];
        state.currentVocab[j] = tmp;
      }
      renderVocab();
    });

    var tabStories = document.getElementById("tab-stories");
    var tabVocab = document.getElementById("tab-vocab");
    var viewStories = document.getElementById("view-stories");
    var viewVocab = document.getElementById("view-vocab");
    tabStories.addEventListener("click", function () {
      tabStories.classList.add("active");
      tabVocab.classList.remove("active");
      viewStories.classList.remove("hidden");
      viewVocab.classList.add("hidden");
    });
    tabVocab.addEventListener("click", function () {
      stopSpeaking();
      tabVocab.classList.add("active");
      tabStories.classList.remove("active");
      viewVocab.classList.remove("hidden");
      viewStories.classList.add("hidden");
    });
  }

  init();
})();
</script>
</body>
</html>
`;
}

function buildSite(): void {
  const stories = loadStories();
  fs.rmSync(OUTPUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(MONTHS_OUT_DIR, { recursive: true });

  const byMonth = new Map<string, StoryEntry[]>();
  const themes = new Set<string>();
  const puzzleTypes = new Set<string>();
  const vocabWords = new Set<string>();

  for (const entry of stories) {
    const month = getMonthKey(entry.date);
    const enriched: StoryEntry = {
      ...entry,
      reading_time_minutes:
        entry.reading_time_minutes || getReadingTimeMinutes(entry.story || ""),
    };
    const bucket = byMonth.get(month) || [];
    bucket.push(enriched);
    byMonth.set(month, bucket);

    if (entry.theme) themes.add(entry.theme);
    if (entry.today_puzzle?.type) {
      puzzleTypes.add(entry.today_puzzle.type.toLowerCase());
    }
    for (const v of entry.vocabulary || []) {
      if (v?.word) vocabWords.add(v.word.trim().toLowerCase());
    }
  }

  const months = Array.from(byMonth.keys()).sort();
  for (const month of months) {
    const entries = byMonth.get(month) || [];
    entries.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    fs.writeFileSync(
      path.join(MONTHS_OUT_DIR, `${month}.json`),
      `${JSON.stringify(entries)}\n`,
      "utf-8"
    );
  }

  const archiveIndex: ArchiveIndex = {
    months,
    themes: Array.from(themes).sort(),
    puzzleTypes: Array.from(puzzleTypes).sort(),
    totalStories: stories.length,
    totalVocab: vocabWords.size,
    latestDate: stories.length > 0 ? stories[stories.length - 1].date : "",
  };

  fs.writeFileSync(
    path.join(OUTPUT_DIR, "archive-index.json"),
    `${JSON.stringify(archiveIndex, null, 2)}\n`,
    "utf-8"
  );
  fs.writeFileSync(path.join(OUTPUT_DIR, "index.html"), renderIndexHtml(), "utf-8");

  console.log(
    `Built static archive in ${OUTPUT_DIR} (${stories.length} stories across ${months.length} months, ${vocabWords.size} unique vocab words).`
  );
}

if (require.main === module) {
  buildSite();
}
