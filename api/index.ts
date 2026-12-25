import "dotenv/config";
import express from "express";
import { GoogleGenAI } from "@google/genai";

const PRIMARY_MODEL = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
const FALLBACK_MODEL =
  PRIMARY_MODEL === "gemini-helium" ? "gemini-3.5-flash-lite" : "gemini-helium";
const modelCooldownUntil = new Map<string, number>();

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } },
});

const MODE_DESCRIPTIONS: Record<string, string> = {
  Standard:
    "Rewrite naturally to keep the exact original meaning while improving clarity, phrasing variety, and sentence flow.",
  Fluency:
    "Ensure spotless grammar, smooth transitions, and effortless readability with minimal alteration of the author's voice.",
  Formal:
    "Elevate tone to polished, executive, professional prose suitable for business reports, leadership memos, and official correspondence. Avoid contractions and slang.",
  Academic:
    "Transform into scholarly, objective, precise academic writing with disciplined terminology, neutral tone, and rigorous sentence structure. Avoid first-person informality.",
  Simple:
    "Simplify into crisp, plain, everyday language that anyone can understand quickly. Break apart dense phrasing and choose familiar words.",
  Creative:
    "Reimagine with vivid, expressive, engaging language and varied cadence while faithfully preserving the core message and facts.",
  Expand:
    "Thoughtfully enrich and elaborate the text with clarifying nuance, smoother context, and fuller phrasing while remaining faithful to the core facts (do not invent false statistics).",
  Shorten:
    "Condense ruthlessly to the essential meaning. Remove filler, redundancy, and wordy clauses while keeping every critical point intact.",
  Friendly:
    "Rewrite in a warm, welcoming, conversational tone that sounds genuine, approachable, and human without being unprofessional.",
  Custom:
    "Follow the user's requested custom tone, audience, and style instructions closely while keeping all original facts accurate.",
};

const WORD_LEVEL_DESCRIPTIONS: Record<string, string> = {
  Any: "Use any natural level of vocabulary that best suits the tone and context — do not artificially restrict or inflate word choice.",
  Elementary: "Use simple, familiar, concrete words easily understood by ages 8–12 (CEFR A1–A2). Prefer short words and straightforward phrasing.",
  Everyday: "Use clear, accessible, conversational vocabulary common in daily speech and popular writing (CEFR B1).",
  Professional: "Use crisp, polished, business-ready vocabulary suitable for workplaces, newsletters, and educated general readers (CEFR B2).",
  Advanced: "Use sophisticated, precise, nuanced vocabulary with varied diction and expressive idioms (CEFR C1).",
  Scholarly: "Use elevated, rigorous, discipline-appropriate academic lexicon and formal syntactic precision (CEFR C2).",
  Literary: "Use evocative, artful, classic author-grade vocabulary rich in texture, cadence, and figurative nuance.",
  "Rare & Erudite": "Incorporate uncommon, erudite, high-register, and intellectually rare English words where genuinely apt and accurate.",
};

const SYNONYM_LEVEL_DESCRIPTIONS: Record<number, string> = {
  1: "Light changes: keep most original phrasing and structure intact, polishing only awkward words or minor phrasing.",
  2: "Balanced changes: substitute noticeable vocabulary and subtly reshape select clauses while keeping the original structure recognizable.",
  3: "Strong changes: actively restructure sentences and replace common phrasing with fresh synonyms and idiomatic alternatives.",
  4: "Maximum rephrasing: deeply rework syntax, sentence boundaries, and vocabulary for maximum linguistic freshness while strictly preserving meaning.",
};

function sanitizeJsonText(raw: string | undefined): string {
  if (!raw) return "{}";
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return fenced ? fenced[1].trim() : trimmed;
}

function isQuotaError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || "")).toLowerCase();
  return msg.includes("resource_exhausted") || msg.includes("429") || msg.includes("quota") || msg.includes("rate limit");
}

function parseRetryDelayMs(message: string): number {
  const match = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (!match) {
    return /per day|free tier|daily/i.test(message) ? 15 * 60_000 : 60_000;
  }
  const hours = Number(match[1] || 0);
  const mins = Number(match[2] || 0);
  const secs = Number(match[3] || 0);
  const totalMs = (hours * 3600 + mins * 60 + secs) * 1000;
  return totalMs > 0 ? Math.min(totalMs, 60 * 60_000) : 60_000;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const rawMessage =
    err instanceof Error ? err.message : typeof err === "string" ? err : "Unexpected server error";
  const lower = rawMessage.toLowerCase();
  console.error("[InkAlchemy API Error]", rawMessage.slice(0, 500));

  if (!process.env.GEMINI_API_KEY) {
    return {
      status: 500,
      message: "GEMINI_API_KEY is not configured. Please add it in Settings > Secrets (or your hosting environment variables).",
    };
  }
  if (lower.includes("api_key_invalid") || lower.includes("permission_denied") || lower.includes("403")) {
    return {
      status: 403,
      message: "API key permission error. Please check your GEMINI_API_KEY configuration.",
    };
  }
  if (lower.includes("resource_exhausted") || lower.includes("429") || lower.includes("quota") || lower.includes("rate limit")) {
    const retryMatch = rawMessage.match(/retry in\s+([0-9hms.\s]+)/i);
    const retryHint = retryMatch ? ` Retry in about ${retryMatch[1].trim()}.` : "";
    if (lower.includes("per day") || lower.includes("daily") || lower.includes("free tier")) {
      return {
        status: 429,
        message: `Daily Gemini API Free Tier quota reached.${retryHint} Upgrading your API key to a paid tier in Google AI Studio removes this daily cap.`,
      };
    }
    return {
      status: 429,
      message: `API rate limit reached.${retryHint || " Please wait about 60 seconds and try again."}`,
    };
  }
  return { status: 500, message: rawMessage };
}

async function runWithRetry<T>(
  fn: (model: string) => Promise<T>,
  retries = 1
): Promise<T> {
  const now = Date.now();
  const orderedModels = [PRIMARY_MODEL, FALLBACK_MODEL].filter((m, i, arr) => arr.indexOf(m) === i);
  const availableModels = orderedModels.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  const candidates = availableModels.length > 0 ? availableModels : orderedModels;

  let lastError: unknown;
  for (const model of candidates) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await fn(model);
      } catch (err) {
        lastError = err;
        const msg = err instanceof Error ? err.message : "";
        const lower = msg.toLowerCase();

        if (isQuotaError(err)) {
          modelCooldownUntil.set(model, Date.now() + parseRetryDelayMs(msg));
          break;
        }

        const transient =
          lower.includes("503") ||
          lower.includes("502") ||
          lower.includes("unavailable") ||
          lower.includes("timeout") ||
          lower.includes("econnreset");
        if (!transient || attempt === retries) break;
        await new Promise((resolve) => setTimeout(resolve, 400 * Math.pow(2, attempt)));
      }
    }
  }
  throw lastError;
}

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "4mb" }));

// Safe baseline headers (without X-Frame-Options so preview iframes work)
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Lightweight sliding-window per-IP rate limiter for public traffic protection
const rateLimitBuckets = new Map<string, number[]>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 60;

app.use("/api", (req, res, next) => {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  const now = Date.now();
  const timestamps = (rateLimitBuckets.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
  if (timestamps.length >= RATE_LIMIT_MAX_REQ) {
    res.status(429).json({
      error: "Too many requests in a short time. Please pause for a few seconds and try again.",
    });
    return;
  }
  timestamps.push(now);
  rateLimitBuckets.set(ip, timestamps);
  if (rateLimitBuckets.size > 2000) {
    for (const [key, list] of rateLimitBuckets.entries()) {
      if (list.length === 0 || now - list[list.length - 1] > RATE_LIMIT_WINDOW_MS) {
        rateLimitBuckets.delete(key);
      }
    }
  }
  next();
});

app.post("/api/paraphrase", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      mode?: unknown;
      customTone?: unknown;
      wordLevel?: unknown;
      synonymLevel?: unknown;
      frozenWords?: unknown;
    };

    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Please enter some text to paraphrase." });
      return;
    }
    if (text.length > 50000) {
      res.status(400).json({ error: "Text exceeds the 50,000-character limit for a single pass." });
      return;
    }

    const mode = typeof body.mode === "string" && body.mode in MODE_DESCRIPTIONS ? body.mode : "Standard";
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";
    const customTone = typeof body.customTone === "string" ? body.customTone.trim().slice(0, 300) : "";
    const levelRaw = typeof body.synonymLevel === "number" ? Math.round(body.synonymLevel) : 2;
    const synonymLevel = Math.min(4, Math.max(1, levelRaw));
    const frozenWords = Array.isArray(body.frozenWords)
      ? body.frozenWords
          .filter((w): w is string => typeof w === "string" && w.trim().length > 0)
          .map((w) => w.trim())
          .slice(0, 40)
      : [];

    const modeGuide =
      mode === "Custom" && customTone
        ? `Custom style instruction: ${customTone}. Preserve factual meaning.`
        : MODE_DESCRIPTIONS[mode];

    const wordLevelGuide = WORD_LEVEL_DESCRIPTIONS[wordLevel];
    const levelGuide = SYNONYM_LEVEL_DESCRIPTIONS[synonymLevel];
    const freezeRule =
      frozenWords.length > 0
        ? `\nCRITICAL: Keep these exact words/phrases unchanged verbatim wherever they appear: ${frozenWords
            .map((w) => `"${w}"`)
            .join(", ")}.`
        : "";

    const systemInstruction = `You are InkAlchemy, an expert human editor and paraphrasing tool.
Your task is to paraphrase and rewrite the user's text faithfully and gracefully.

Mode (${mode}): ${modeGuide}
Vocabulary / Word Level (${wordLevel}): ${wordLevelGuide}
Rewrite intensity (${synonymLevel}/4): ${levelGuide}${freezeRule}

Rules:
- Preserve every factual claim, number, date, URL, and proper noun accurately.
- Honor the Vocabulary / Word Level strictly — whether elementary everyday words, advanced C1 diction, scholarly terminology, literary craft, or rare/erudite words.
- Maintain paragraph breaks matching the source text whenever appropriate.
- Do not add commentary, preamble, quotes around the output, or markdown code fences inside the rewritten text.
- For every sentence in the output (up to 16 sentences), provide 2 genuinely distinct alternative phrasings in the same tone and vocabulary level so the writer can cycle between versions.
- Identify up to 20 prominent replaced or key vocabulary words/short phrases that appear verbatim in the "paraphrased" text and supply 4-5 strong contextual synonyms for each, spanning the chosen vocabulary level and subtle nuances.`;

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Paraphrase the following text:\n\n${text}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              paraphrased: {
                type: "string",
                description: "The complete paraphrased text, preserving paragraph breaks with \\n\\n.",
              },
              detectedTone: {
                type: "string",
                description: "Short 1-2 word label describing the original text's tone.",
              },
              appliedTone: {
                type: "string",
                description: "Short 1-2 word label describing the rewritten text's tone.",
              },
              summaryNote: {
                type: "string",
                description: "One concise sentence describing the key stylistic and vocabulary adjustments made.",
              },
              sentences: {
                type: "array",
                description: "Sentence-by-sentence breakdown aligned to the paraphrased text.",
                items: {
                  type: "object",
                  properties: {
                    original: { type: "string" },
                    rewritten: { type: "string" },
                    alternatives: {
                      type: "array",
                      items: { type: "string" },
                      description: "Two alternate ways to phrase this sentence in the selected mode and word level.",
                    },
                  },
                  required: ["original", "rewritten", "alternatives"],
                },
              },
              synonyms: {
                type: "array",
                description: "Key vocabulary words appearing verbatim in paraphrased with contextual synonyms.",
                items: {
                  type: "object",
                  properties: {
                    word: { type: "string" },
                    alternatives: {
                      type: "array",
                      items: { type: "string" },
                    },
                  },
                  required: ["word", "alternatives"],
                },
              },
            },
            required: ["paraphrased", "detectedTone", "appliedTone", "summaryNote", "sentences", "synonyms"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/synonyms", async (req, res) => {
  try {
    const body = req.body as {
      word?: unknown;
      sentence?: unknown;
      mode?: unknown;
      wordLevel?: unknown;
    };
    const word = typeof body.word === "string" ? body.word.trim() : "";
    const sentence = typeof body.sentence === "string" ? body.sentence.trim().slice(0, 1200) : "";
    const mode = typeof body.mode === "string" ? body.mode.trim() : "Standard";
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";

    if (!word) {
      res.status(400).json({ error: "A target word is required." });
      return;
    }

    const levelInstruction = WORD_LEVEL_DESCRIPTIONS[wordLevel];

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: `You are a contextual thesaurus inside a paraphrasing and book-editing studio. Provide 7 natural, grammatically compatible replacement words or short phrases for the target word as used in the given sentence, matching the "${mode}" style and "${wordLevel}" vocabulary level (${levelInstruction}). Include a genuine range of precision at that level (or across everyday to rare if "Any"). Preserve capitalization if the original word is capitalized. Do not include the original word itself.`,
        input: `Target word: "${word}"\nSentence context: "${sentence}"`,
        generation_config: { thinking_level: "minimal" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              word: { type: "string" },
              partOfSpeech: { type: "string" },
              alternatives: {
                type: "array",
                items: { type: "string" },
              },
            },
            required: ["word", "partOfSpeech", "alternatives"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/compare", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      modes?: unknown;
      wordLevel?: unknown;
      synonymLevel?: unknown;
    };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Please enter some text to compare tones." });
      return;
    }
    if (text.length > 15000) {
      res.status(400).json({ error: "Comparison text exceeds the 15,000-character limit." });
      return;
    }

    const modes = Array.isArray(body.modes)
      ? body.modes
          .filter((m): m is string => typeof m === "string" && m in MODE_DESCRIPTIONS && m !== "Custom")
          .slice(0, 4)
      : ["Formal", "Simple", "Creative", "Shorten"];

    const selectedModes = modes.length > 0 ? modes : ["Formal", "Simple", "Creative", "Shorten"];
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";
    const levelRaw = typeof body.synonymLevel === "number" ? Math.round(body.synonymLevel) : 2;
    const synonymLevel = Math.min(4, Math.max(1, levelRaw));

    const modeSpecs = selectedModes
      .map((m) => `- ${m}: ${MODE_DESCRIPTIONS[m]}`)
      .join("\n");

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: `You are InkAlchemy, a multi-tone rewriting editor. Rewrite the user's source passage into each requested tone distinctly while preserving all core facts.\nVocabulary / Word Level (${wordLevel}): ${WORD_LEVEL_DESCRIPTIONS[wordLevel]}\nRewrite intensity (${synonymLevel}/4): ${SYNONYM_LEVEL_DESCRIPTIONS[synonymLevel]}\n\nRequested tones:\n${modeSpecs}`,
        input: `Source text:\n\n${text}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              variants: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    mode: { type: "string" },
                    rewritten: { type: "string" },
                    note: { type: "string", description: "Short 5-8 word note explaining the shift." },
                  },
                  required: ["mode", "rewritten", "note"],
                },
              },
            },
            required: ["variants"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/summarize", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      format?: unknown;
      length?: unknown;
    };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Please enter some text to summarize." });
      return;
    }
    if (text.length > 40000) {
      res.status(400).json({ error: "Text exceeds the 40,000-character limit." });
      return;
    }

    const format = body.format === "bullets" ? "bullets" : "paragraph";
    const length =
      body.length === "short" || body.length === "detailed" ? body.length : "medium";

    const lengthGuide =
      length === "short"
        ? "Keep it very concise (around 15-25% of original length)."
        : length === "detailed"
          ? "Retain important nuance and supporting context (around 45-60% of original length)."
          : "Strike a clear, crisp balance (around 30-40% of original length).";

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: `You are InkAlchemy, an expert editorial summarizer. Produce an accurate, faithful summary of the user's text without fabricating details.\nFormat preference: ${format}.\nLength target: ${lengthGuide}`,
        input: `Summarize the following text:\n\n${text}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              summary: {
                type: "string",
                description: "Cohesive paragraph summary of the text.",
              },
              keyPoints: {
                type: "array",
                items: { type: "string" },
                description: "3 to 7 crisp takeaway bullet points.",
              },
              readingTheme: {
                type: "string",
                description: "Short 2-4 word topic label for the text.",
              },
            },
            required: ["summary", "keyPoints", "readingTheme"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/book/write", async (req, res) => {
  try {
    const body = req.body as {
      bookTitle?: unknown;
      genre?: unknown;
      pov?: unknown;
      tense?: unknown;
      tone?: unknown;
      wordLevel?: unknown;
      premise?: unknown;
      notes?: unknown;
      chapterTitle?: unknown;
      chapterContent?: unknown;
      instruction?: unknown;
      length?: unknown;
    };

    const instruction = typeof body.instruction === "string" ? body.instruction.trim() : "";
    const chapterContent = typeof body.chapterContent === "string" ? body.chapterContent.trim().slice(-8000) : "";
    const bookTitle = typeof body.bookTitle === "string" ? body.bookTitle.trim() : "Untitled Book";
    const genre = typeof body.genre === "string" ? body.genre.trim() : "Fiction";
    const pov = typeof body.pov === "string" ? body.pov.trim() : "Third person limited";
    const tense = typeof body.tense === "string" ? body.tense.trim() : "Past tense";
    const tone = typeof body.tone === "string" && body.tone in MODE_DESCRIPTIONS ? body.tone : "Creative";
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";
    const premise = typeof body.premise === "string" ? body.premise.trim().slice(0, 1500) : "";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 2000) : "";
    const chapterTitle = typeof body.chapterTitle === "string" ? body.chapterTitle.trim() : "Untitled Chapter";
    const length =
      body.length === "short" ? "1 concise paragraph (~90-140 words)" :
      body.length === "chapter" ? "a rich multi-paragraph scene/chapter draft (~550-800 words)" :
      "2-3 polished paragraphs (~220-340 words)";

    if (!instruction && !chapterContent) {
      res.status(400).json({ error: "Provide a scene direction or existing chapter text to continue." });
      return;
    }

    const systemInstruction = `You are a seasoned book author and developmental ghostwriter working inside InkAlchemy Book Studio.
Write seamlessly in the author's established voice, keeping absolute continuity with prior text, characters, setting, POV, and tense.

Book metadata:
- Title: ${bookTitle}
- Genre: ${genre}
- Point of View: ${pov}
- Tense: ${tense}
- Style / Tone (${tone}): ${MODE_DESCRIPTIONS[tone]}
- Vocabulary / Word Level (${wordLevel}): ${WORD_LEVEL_DESCRIPTIONS[wordLevel]}
${premise ? `- Premise: ${premise}` : ""}
${notes ? `- Worldbuilding / Character Notes: ${notes}` : ""}

Target output length: ${length}.
Rules:
- Return only the prose ready to drop into the manuscript (no headings, no meta commentary, no markdown fences).
- Maintain paragraph breaks with blank lines (\\n\\n).
- Use grounded sensory details, vivid verbs, crisp pacing, and natural dialogue.
- Strictly honor the requested Vocabulary / Word Level.`;

    const promptParts = [
      `Chapter: ${chapterTitle}`,
      chapterContent ? `Existing chapter text (continue smoothly from the end):\n${chapterContent}` : "This is the opening of the chapter.",
      instruction ? `Author direction:\n${instruction}` : "Continue the scene naturally with momentum and emotional resonance.",
    ];

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: promptParts.join("\n\n"),
        generation_config: { thinking_level: "low" },
        store: false,
      })
    );

    const prose = (interaction.output_text ?? "").trim();
    if (!prose) {
      res.status(502).json({ error: "The model returned empty prose. Please try again." });
      return;
    }
    res.json({ text: prose });
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

const BOOK_EDIT_GUIDES: Record<string, string> = {
  "Line Edit":
    "Elevate sentence rhythm, clarity, emotional resonance, vivid verbs, and show-don't-tell craft while preserving the author's voice and meaning.",
  "Copy Edit":
    "Fix grammar, punctuation, spelling, awkward syntax, and tense/POV consistency slips with surgical respect for the author's style.",
  "Dialogue Polish":
    "Make dialogue sound distinct, natural, and subtext-rich. Trim clunky dialogue tags and stiff exposition while keeping character voices authentic.",
  "Expand Scene":
    "Deepen sensory atmosphere, interiority, blocking, and pacing so the passage breathes vividly without padding or losing forward momentum.",
  "Tighten Prose":
    "Cut redundant modifiers, filter words, filler adverbs, and bloated clauses to make every sentence leaner, sharper, and more punchy.",
  "Tone & Style Rewrite":
    "Recast the passage to strongly embody the selected Tone and Vocabulary / Word Level while retaining every core plot point and fact.",
};

app.post("/api/book/edit", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      editType?: unknown;
      tone?: unknown;
      wordLevel?: unknown;
      genre?: unknown;
      pov?: unknown;
      tense?: unknown;
      notes?: unknown;
    };

    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Select a passage or write chapter text before running the editor." });
      return;
    }
    if (text.length > 40000) {
      res.status(400).json({ error: "Passage exceeds the 40,000-character limit for a single edit pass." });
      return;
    }

    const editType =
      typeof body.editType === "string" && body.editType in BOOK_EDIT_GUIDES
        ? body.editType
        : "Line Edit";
    const tone = typeof body.tone === "string" && body.tone in MODE_DESCRIPTIONS ? body.tone : "Creative";
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";
    const genre = typeof body.genre === "string" ? body.genre.trim() : "Fiction";
    const pov = typeof body.pov === "string" ? body.pov.trim() : "Third person limited";
    const tense = typeof body.tense === "string" ? body.tense.trim() : "Past tense";
    const notes = typeof body.notes === "string" ? body.notes.trim().slice(0, 1200) : "";

    const systemInstruction = `You are a senior book editor performing a "${editType}" pass inside InkAlchemy Book Studio.
Editorial goal: ${BOOK_EDIT_GUIDES[editType]}

Context:
- Genre: ${genre}
- Point of View: ${pov}
- Tense: ${tense}
- Target Tone (${tone}): ${MODE_DESCRIPTIONS[tone]}
- Vocabulary / Word Level (${wordLevel}): ${WORD_LEVEL_DESCRIPTIONS[wordLevel]}
${notes ? `- Author notes: ${notes}` : ""}

Rules:
- Produce a complete, publication-grade "revisedText" preserving paragraph breaks (\\n\\n).
- Provide a candid, constructive "editorialSummary" (2 sentences max).
- List 2-3 brief "strengths" worth keeping.
- Provide 4-8 concrete "suggestions" quoting exact short snippets from the ORIGINAL input text ("original"), a sharper "suggested" replacement matching the target Word Level, a short plain-English "reason", and a "category" label (e.g. "Pacing", "Word Choice", "Grammar", "Dialogue", "Clarity", "POV / Tense").`;

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Edit the following manuscript passage:\n\n${text}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              revisedText: { type: "string" },
              editorialSummary: { type: "string" },
              strengths: {
                type: "array",
                items: { type: "string" },
              },
              suggestions: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    original: { type: "string" },
                    suggested: { type: "string" },
                    reason: { type: "string" },
                    category: { type: "string" },
                  },
                  required: ["original", "suggested", "reason", "category"],
                },
              },
            },
            required: ["revisedText", "editorialSummary", "strengths", "suggestions"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/book/outline", async (req, res) => {
  try {
    const body = req.body as {
      title?: unknown;
      genre?: unknown;
      premise?: unknown;
      chapterCount?: unknown;
      wordLevel?: unknown;
    };

    const title = typeof body.title === "string" ? body.title.trim() : "Untitled Book";
    const genre = typeof body.genre === "string" ? body.genre.trim() : "Fiction";
    const premise = typeof body.premise === "string" ? body.premise.trim() : "";
    const countRaw = typeof body.chapterCount === "number" ? Math.round(body.chapterCount) : 8;
    const chapterCount = Math.min(20, Math.max(3, countRaw));
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";

    if (!premise) {
      res.status(400).json({ error: "Enter a book premise or summary first to generate an outline." });
      return;
    }

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: `You are a developmental book editor. Build a cohesive, compelling ${chapterCount}-chapter outline tailored to the book's genre (${genre}) and target vocabulary tone (${wordLevel}). Each chapter needs a clear title, a 1-sentence narrative goal, and 3 concrete scene beats.`,
        input: `Title: ${title}\nGenre: ${genre}\nPremise: ${premise}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              outline: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    chapterNumber: { type: "integer" },
                    title: { type: "string" },
                    goal: { type: "string" },
                    beats: {
                      type: "array",
                      items: { type: "string" },
                    },
                  },
                  required: ["chapterNumber", "title", "goal", "beats"],
                },
              },
            },
            required: ["outline"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

const HUMANIZE_GOAL_GUIDES: Record<string, string> = {
  "Natural & Human":
    "Eliminate robotic cadence, formulaic transitions (like 'furthermore', 'moreover', 'in conclusion', 'it is important to note', 'delve into', 'tapestry'), repetitive sentence openers, and stiff phrasing. Rewrite so it genuinely reads like an experienced, thoughtful human author speaking with organic rhythm, varied sentence lengths, and authentic clarity.",
  "Clear & Easy to Read":
    "Untangle long, convoluted, or ambiguous sentences into crystal-clear prose that any reader understands on the very first read. Clarify pronouns, smooth logical transitions, replace bloated phrasing with direct concrete language, and preserve every core idea accurately.",
  "Warm & Engaging":
    "Infuse natural warmth, empathy, conversational flow, and forward momentum. Make explanations feel relatable and vivid so the reader stays hooked from paragraph to paragraph without sacrificing substance or credibility.",
  "Publication Polish":
    "Elevate to finished, book-ready editorial excellence. Refine pacing, precision, verb strength, emotional resonance, and clarity while honoring the author's unique voice so every paragraph reads effortlessly and memorably.",
  "Storyteller Voice":
    "Transform flat or dry exposition into compelling narrative flow with grounded concreteness, varied cadence, crisp imagery, and natural voice while remaining completely faithful to the original meaning and facts.",
  "Simple & Accessible":
    "Break down dense jargon, abstract phrasing, and heavy syntax into crisp, plain, everyday language that feels smart, respectful, and immediately clear to any audience.",
};

const HUMANIZE_STRENGTH_GUIDES: Record<string, string> = {
  Gentle:
    "Keep the author's existing sentence structure and wording closely intact; smooth only stiff phrasing, awkward rhythm, and unclear clauses.",
  Balanced:
    "Substantively rework rhythm, phrasing, and transitions to sound unmistakably human and clearer while keeping the author's core structure and voice.",
  "Deep Rewrite":
    "Freely reconstruct sentences, paragraph cadence, and phrasing from the ground up so the passage reads like a fresh, perfected human draft that carries 100% of the original meaning and facts.",
};

app.post("/api/book/humanize", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      goal?: unknown;
      strength?: unknown;
      wordLevel?: unknown;
      tone?: unknown;
      voiceNote?: unknown;
      preserveFacts?: unknown;
      genre?: unknown;
      chapterTitle?: unknown;
    };

    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Provide chapter or book text to humanize." });
      return;
    }
    if (text.length > 20000) {
      res.status(400).json({ error: "This section exceeds 20,000 characters. Split it into smaller chapters first." });
      return;
    }

    const goal =
      typeof body.goal === "string" && body.goal in HUMANIZE_GOAL_GUIDES
        ? body.goal
        : "Natural & Human";
    const strength =
      typeof body.strength === "string" && body.strength in HUMANIZE_STRENGTH_GUIDES
        ? body.strength
        : "Balanced";
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";
    const tone =
      typeof body.tone === "string" && body.tone in MODE_DESCRIPTIONS
        ? body.tone
        : "Standard";
    const voiceNote = typeof body.voiceNote === "string" ? body.voiceNote.trim().slice(0, 400) : "";
    const genre = typeof body.genre === "string" ? body.genre.trim().slice(0, 120) : "Book";
    const chapterTitle = typeof body.chapterTitle === "string" ? body.chapterTitle.trim().slice(0, 200) : "";
    const preserveFacts = body.preserveFacts !== false;

    const systemInstruction = `You are a master book editor and ghostwriter specializing in transforming existing drafts, rough manuscripts, or stiff/robotic prose into seamless, natural, deeply understandable human writing.

Rewriting Goal (${goal}): ${HUMANIZE_GOAL_GUIDES[goal]}
Rewrite Depth (${strength}): ${HUMANIZE_STRENGTH_GUIDES[strength]}
Tone / Style (${tone}): ${MODE_DESCRIPTIONS[tone]}
Vocabulary / Word Level (${wordLevel}): ${WORD_LEVEL_DESCRIPTIONS[wordLevel]}
Genre / Context: ${genre}${chapterTitle ? ` · ${chapterTitle}` : ""}
${voiceNote ? `Custom Author Voice Direction: ${voiceNote}` : ""}

Critical Rules:
- ${preserveFacts ? "Preserve every name, fact, quote, statistic, event, and core argument accurately — do not omit important points or fabricate new facts." : "You may freely enrich phrasing and flow while keeping the core message intact."}
- Avoid clichés, overused filler openers, mechanical listicle cadence, and repetitive sentence lengths. Mix short crisp sentences with natural flowing ones.
- Write so every sentence is unmistakably human, clear, and effortless to understand.
- Preserve paragraph breaks cleanly using blank lines (\\n\\n).
- Do NOT include preamble, notes, markdown fences, or chapter headings inside "humanizedText" unless they were present in the body.
- List 2-4 crisp bullet takeaways in "improvements" explaining what you specifically made clearer or more human.`;

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Humanize and perfect the following book text:\n\n${text}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              humanizedText: {
                type: "string",
                description: "The fully humanized, clear, perfected rewrite preserving paragraph breaks with \\n\\n.",
              },
              improvements: {
                type: "array",
                items: { type: "string" },
                description: "2-4 concise plain-language notes describing what was improved.",
              },
              readabilityNote: {
                type: "string",
                description: "One short sentence assessing the clarity and flow improvement.",
              },
            },
            required: ["humanizedText", "improvements", "readabilityNote"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/grammar", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      dialect?: unknown;
    };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Enter or paste text to proofread." });
      return;
    }
    if (text.length > 35000) {
      res.status(400).json({ error: "Text exceeds the 35,000-character limit." });
      return;
    }
    const dialect =
      body.dialect === "UK" || body.dialect === "CA" || body.dialect === "AU"
        ? body.dialect
        : "US";
    const dialectName =
      dialect === "UK"
        ? "British English"
        : dialect === "CA"
          ? "Canadian English"
          : dialect === "AU"
            ? "Australian English"
            : "American English";

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: `You are a meticulous proofreader and copy editor specializing in ${dialectName}.
Check the user's text for spelling, grammar, punctuation, clarity, and awkward phrasing.
Rules:
- Preserve the author's voice, meaning, and paragraph breaks (\\n\\n) in "correctedText".
- Return every genuine issue in "issues" quoting the exact short snippet from the original input ("original"), the exact fix ("suggested"), the category ("Grammar" | "Spelling" | "Punctuation" | "Clarity" | "Style"), and a brief 1-sentence explanation ("reason").
- If the text is already clean, return an empty "issues" array and keep "correctedText" faithful to the input.`,
        input: `Proofread the following text:\n\n${text}`,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              correctedText: { type: "string" },
              overallNote: { type: "string" },
              issues: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    original: { type: "string" },
                    suggested: { type: "string" },
                    category: { type: "string" },
                    reason: { type: "string" },
                  },
                  required: ["original", "suggested", "category", "reason"],
                },
              },
            },
            required: ["correctedText", "overallNote", "issues"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/translate", async (req, res) => {
  try {
    const body = req.body as {
      text?: unknown;
      sourceLang?: unknown;
      targetLang?: unknown;
      tone?: unknown;
      wordLevel?: unknown;
    };
    const text = typeof body.text === "string" ? body.text.trim() : "";
    if (!text) {
      res.status(400).json({ error: "Enter text to translate." });
      return;
    }
    if (text.length > 25000) {
      res.status(400).json({ error: "Text exceeds the 25,000-character limit." });
      return;
    }
    const sourceLang = typeof body.sourceLang === "string" ? body.sourceLang.trim() : "Auto-detect";
    const targetLang = typeof body.targetLang === "string" ? body.targetLang.trim() : "Spanish";
    const tone =
      typeof body.tone === "string" && body.tone in MODE_DESCRIPTIONS
        ? body.tone
        : "Standard";
    const wordLevel =
      typeof body.wordLevel === "string" && body.wordLevel in WORD_LEVEL_DESCRIPTIONS
        ? body.wordLevel
        : "Any";

    const interaction = await runWithRetry((model) =>
      ai.interactions.create({
        model,
        system_instruction: `You are an expert literary and professional translator. Translate naturally into ${targetLang}${sourceLang !== "Auto-detect" ? ` from ${sourceLang}` : " (detecting the source language automatically)"}.
Match this tone (${tone}): ${MODE_DESCRIPTIONS[tone]}
Match this vocabulary level (${wordLevel}): ${WORD_LEVEL_DESCRIPTIONS[wordLevel]}
Rules:
- Produce idiomatic, natural-sounding ${targetLang} prose rather than stiff word-for-word translation.
- Preserve paragraph breaks (\\n\\n), proper nouns, numbers, and factual accuracy.`,
        input: text,
        generation_config: { thinking_level: "low" },
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              translatedText: { type: "string" },
              detectedLanguage: { type: "string" },
              notes: {
                type: "string",
                description: "Short note on any idiom or register choices made.",
              },
            },
            required: ["translatedText", "detectedLanguage", "notes"],
          },
        },
      })
    );

    const parsed = JSON.parse(sanitizeJsonText(interaction.output_text));
    res.json(parsed);
  } catch (err) {
    const { status, message } = formatApiError(err);
    res.status(status).json({ error: message });
  }
});

// Always return JSON for unmatched /api/* routes instead of HTML 404 pages
app.use("/api", (_req, res) => {
  res.status(404).json({ error: "API route not found." });
});

export default app;
