export type AppView =
  | "paraphrase"
  | "grammar"
  | "translate"
  | "book"
  | "compare"
  | "summarize"
  | "citations"
  | "history";

export type RewriteMode =
  | "Standard"
  | "Fluency"
  | "Formal"
  | "Academic"
  | "Simple"
  | "Creative"
  | "Expand"
  | "Shorten"
  | "Friendly"
  | "Custom";

export type WordLevel =
  | "Any"
  | "Elementary"
  | "Everyday"
  | "Professional"
  | "Advanced"
  | "Scholarly"
  | "Literary"
  | "Rare & Erudite";

export type SynonymLevel = 1 | 2 | 3 | 4;

export interface ModeDefinition {
  id: RewriteMode;
  label: string;
  description: string;
}

export interface WordLevelDefinition {
  id: WordLevel;
  label: string;
  hint: string;
}

export const WORD_LEVELS: WordLevelDefinition[] = [
  { id: "Any", label: "Any level", hint: "Natural vocabulary matched to your tone" },
  { id: "Elementary", label: "Elementary", hint: "Simple, clear words (CEFR A1–A2)" },
  { id: "Everyday", label: "Everyday", hint: "Conversational common words (CEFR B1)" },
  { id: "Professional", label: "Professional", hint: "Polished workplace prose (CEFR B2)" },
  { id: "Advanced", label: "Advanced", hint: "Sophisticated, nuanced diction (CEFR C1)" },
  { id: "Scholarly", label: "Scholarly", hint: "Academic precision (CEFR C2)" },
  { id: "Literary", label: "Literary", hint: "Evocative, author-grade prose" },
  { id: "Rare & Erudite", label: "Rare & Erudite", hint: "Uncommon, high-register lexicon" },
];

export const REWRITE_MODES: ModeDefinition[] = [
  { id: "Standard", label: "Standard", description: "Balanced clarity and fresh phrasing" },
  { id: "Fluency", label: "Fluency", description: "Smooth grammar and natural flow" },
  { id: "Formal", label: "Formal", description: "Executive, polished, and professional" },
  { id: "Academic", label: "Academic", description: "Scholarly, objective, and precise" },
  { id: "Simple", label: "Simple", description: "Plain, clear, everyday vocabulary" },
  { id: "Creative", label: "Creative", description: "Vivid, expressive, varied rhythm" },
  { id: "Expand", label: "Expand", description: "Richer context and fuller detail" },
  { id: "Shorten", label: "Shorten", description: "Tighter and more concise output" },
  { id: "Friendly", label: "Friendly", description: "Warm, approachable, conversational" },
  { id: "Custom", label: "Custom", description: "Specify any custom tone or voice" },
];

export const SYNONYM_LEVEL_LABELS: Record<SynonymLevel, string> = {
  1: "Light",
  2: "Balanced",
  3: "Strong",
  4: "Maximum",
};

export interface SentenceBreakdown {
  original: string;
  rewritten: string;
  alternatives: string[];
}

export interface SynonymEntry {
  word: string;
  alternatives: string[];
}

export interface ParaphraseResult {
  paraphrased: string;
  detectedTone: string;
  appliedTone: string;
  summaryNote: string;
  sentences: SentenceBreakdown[];
  synonyms: SynonymEntry[];
}

export interface CompareVariant {
  mode: string;
  rewritten: string;
  note: string;
}

export interface CompareResult {
  variants: CompareVariant[];
}

export interface SummarizeResult {
  summary: string;
  keyPoints: string[];
  readingTheme: string;
}

export interface HistoryItem {
  id: string;
  kind: "paraphrase" | "summarize" | "compare" | "book";
  createdAt: number;
  mode: string;
  wordLevel?: WordLevel;
  customTone?: string;
  synonymLevel?: SynonymLevel;
  originalText: string;
  resultText: string;
  summaryNote?: string;
}

export interface SamplePassage {
  title: string;
  category: string;
  text: string;
}

export const SAMPLE_PASSAGES: SamplePassage[] = [
  {
    title: "Product Update Memo",
    category: "Business",
    text: "Over the last few months, our team has been working really hard to make the onboarding process much faster and less confusing for new customers. Based on the feedback we got from user interviews, we removed three unnecessary setup steps and redesigned the checklist so people can immediately see what matters most. Early results look pretty good, and we think this change will help more teams stick around after their first week.",
  },
  {
    title: "Urban Heat Islands",
    category: "Academic",
    text: "Cities tend to be significantly warmer than surrounding rural areas because concrete buildings, asphalt roads, and limited vegetation trap solar heat throughout the day and release it slowly at night. As global temperatures continue to climb, this urban heat island effect increases energy consumption for cooling, puts additional pressure on local power grids, and raises serious health risks for vulnerable residents during prolonged summer heat waves.",
  },
  {
    title: "Focus & Deep Work",
    category: "Editorial",
    text: "Most people assume that being productive means answering every message immediately and keeping a dozen browser tabs open at once. In reality, constant context switching quietly drains your attention and forces your brain to restart the same thought over and over. Setting aside just ninety uninterrupted minutes each morning often accomplishes far more than an entire afternoon spent reacting to notifications.",
  },
  {
    title: "Client Follow-Up",
    category: "Email",
    text: "Hi Jordan, I just wanted to check in and see if you had a chance to look over the proposal I sent over on Tuesday. I know things have been super busy on your end, so no rush at all, just let me know if you have any questions or if you want to hop on a quick call next week to walk through the timeline and budget details together.",
  },
];

/* Book Writer & Editor Types */

export type BookEditType =
  | "Line Edit"
  | "Copy Edit"
  | "Dialogue Polish"
  | "Expand Scene"
  | "Tighten Prose"
  | "Tone & Style Rewrite";

export type HumanizeGoal =
  | "Natural & Human"
  | "Clear & Easy to Read"
  | "Warm & Engaging"
  | "Publication Polish"
  | "Storyteller Voice"
  | "Simple & Accessible";

export type HumanizeStrength = "Gentle" | "Balanced" | "Deep Rewrite";

export const HUMANIZE_GOALS: Array<{ id: HumanizeGoal; label: string; hint: string }> = [
  {
    id: "Natural & Human",
    label: "Natural & Human",
    hint: "Removes robotic stiffness and repetitive rhythm",
  },
  {
    id: "Clear & Easy to Read",
    label: "Clear & Easy to Read",
    hint: "Untangles dense sentences for effortless clarity",
  },
  {
    id: "Warm & Engaging",
    label: "Warm & Engaging",
    hint: "Adds human warmth, flow, and reader connection",
  },
  {
    id: "Publication Polish",
    label: "Publication Polish",
    hint: "Finished, book-ready precision and cadence",
  },
  {
    id: "Storyteller Voice",
    label: "Storyteller Voice",
    hint: "Transforms flat prose into vivid storytelling",
  },
  {
    id: "Simple & Accessible",
    label: "Simple & Accessible",
    hint: "Plain, respectful language anyone can understand",
  },
];

export const HUMANIZE_STRENGTHS: HumanizeStrength[] = ["Gentle", "Balanced", "Deep Rewrite"];

export interface HumanizeResult {
  humanizedText: string;
  improvements: string[];
  readabilityNote: string;
}

export interface BookChapter {
  id: string;
  title: string;
  summary: string;
  content: string;
  originalContent?: string;
  humanizedAt?: number;
  lastImprovements?: string[];
  lastReadabilityNote?: string;
  updatedAt: number;
}

export interface BookOutlineItem {
  chapterNumber: number;
  title: string;
  goal: string;
  beats: string[];
}

export interface BookProject {
  id: string;
  title: string;
  author: string;
  genre: string;
  pov: "First person" | "Third person limited" | "Third person omniscient" | "Second person";
  tense: "Past tense" | "Present tense";
  tone: RewriteMode;
  wordLevel: WordLevel;
  premise: string;
  notes: string;
  outline: BookOutlineItem[];
  chapters: BookChapter[];
  createdAt: number;
  updatedAt: number;
}

export interface BookEditSuggestion {
  original: string;
  suggested: string;
  reason: string;
  category: string;
}

export interface BookEditResult {
  revisedText: string;
  editorialSummary: string;
  strengths: string[];
  suggestions: BookEditSuggestion[];
}

export const BOOK_GENRES = [
  "Literary Fiction",
  "Mystery & Thriller",
  "Science Fiction",
  "Fantasy",
  "Historical Fiction",
  "Romance",
  "Memoir",
  "Nonfiction / Self-Help",
  "Business & Strategy",
  "Young Adult",
  "Biography",
  "Children's",
];

export const DEFAULT_BOOK_PROJECT: BookProject = {
  id: "sample-book-1",
  title: "The Cartographer's Watch",
  author: "Author Draft",
  genre: "Historical Fiction",
  pov: "Third person limited",
  tense: "Past tense",
  tone: "Creative",
  wordLevel: "Literary",
  premise:
    "In 1924 Lisbon, a reluctant maritime archivist discovers a brass pocket watch whose inner dial maps a vanished Atlantic island—and realizes her estranged brother sailed for it three weeks earlier.",
  notes:
    "Setting: Rain-slicked Alfama alleys, salt-stained map vaults of the Royal Hydrographic Office.\nCharacters: Ines Almeida (archivist, observant, guarded); Tomas Almeida (brother, bold surveyor); Senhor Duarte (retired clockmaker).\nKeep sensory details crisp: brass, wet limestone, cedarwood, ink.",
  outline: [
    {
      chapterNumber: 1,
      title: "The Sealed Parcel",
      goal: "Introduce Ines at work and deliver the mysterious brass watch.",
      beats: [
        "Rain batters the vaulted skylights of the archive.",
        "A courier drops a wax-sealed cedar box bearing Tomas's initials.",
        "Ines opens the watch casing and sees etched coordinates instead of numerals.",
      ],
    },
    {
      chapterNumber: 2,
      title: "A Clockmaker's Warning",
      goal: "Establish the watch's provenance and raise the stakes.",
      beats: [
        "Ines carries the watch down to Senhor Duarte's workshop.",
        "Duarte recognizes the maker's mark from a vanished 1898 expedition.",
      ],
    },
  ],
  chapters: [
    {
      id: "ch-1",
      title: "Chapter 1: The Sealed Parcel",
      summary: "Ines receives a mysterious parcel from her missing brother during a Lisbon storm.",
      content: `Rain drummed softly against the arched skylights of the map vault, turning the dusty glass the color of old pewter. Ines bent over a yellowing chart of the Azores, smoothing a curled corner with the flat of her ruler while the smell of damp cedar and iron-gall ink rose from the open drawers around her.

The courier arrived just before six, his wool coat dripping a dark halo across the stone threshold. He left no ledger to sign—only a narrow cedar box bound in twine and pressed with a smudge of crimson wax bearing the initials T.A.

Ines waited until the heavy door clicked shut before she broke the seal. Inside lay a brass pocket watch no heavier than a plum, its crystal scratched from years of salt air. When she thumbed the spring latch, no clock hands moved beneath the glass. Instead, a delicate needle trembled over an engraved compass rose, pointing persistently west into the blank ocean margins where no island belonged.`,
      updatedAt: Date.now(),
    },
  ],
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

/* Grammar Checker Types */

export type EnglishDialect = "US" | "UK" | "CA" | "AU";

export interface GrammarIssue {
  original: string;
  suggested: string;
  category: string;
  reason: string;
}

export interface GrammarResult {
  correctedText: string;
  overallNote: string;
  issues: GrammarIssue[];
}

/* Translator Types */

export interface TranslateResult {
  translatedText: string;
  detectedLanguage: string;
  notes: string;
}

export const TRANSLATE_LANGUAGES = [
  "English",
  "Spanish",
  "French",
  "German",
  "Portuguese",
  "Italian",
  "Dutch",
  "Arabic",
  "Hindi",
  "Bengali",
  "Swahili",
  "Yoruba",
  "Igbo",
  "Hausa",
  "Amharic",
  "Chinese (Simplified)",
  "Japanese",
  "Korean",
  "Russian",
  "Turkish",
  "Polish",
  "Vietnamese",
  "Indonesian",
];

/* Citation Generator Types */

export type CitationStyle = "APA" | "MLA" | "Chicago" | "Harvard";
export type SourceType = "website" | "book" | "journal";

export interface CitationEntry {
  id: string;
  sourceType: SourceType;
  authors: string;
  year: string;
  title: string;
  publisherOrSite: string;
  urlOrDoi: string;
  volumeIssue?: string;
  pages?: string;
  accessDate?: string;
  createdAt: number;
}

