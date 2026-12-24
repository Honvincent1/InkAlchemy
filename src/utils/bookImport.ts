import type { BookChapter } from "../types";

/**
 * Splits a full uploaded or pasted manuscript into structured chapters.
 * Detects common chapter markers (Chapter X, Part X, Markdown headings)
 * or falls back to clean paragraph-aligned sections (~1,600 words each)
 * so every chapter stays fast, readable, and easy to humanize in chunks.
 */
export function splitManuscriptIntoChapters(rawText: string): {
  detectedTitle?: string;
  chapters: BookChapter[];
} {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    return {
      chapters: [
        {
          id: `ch-${Date.now()}`,
          title: "Chapter 1",
          summary: "",
          content: "",
          updatedAt: Date.now(),
        },
      ],
    };
  }

  // Match Markdown H1/H2 or explicit Chapter/Prologue/Epilogue/Introduction headings at line start
  const headingRegex =
    /^(#{1,2}\s+.+|(?:chapter|part|section|prologue|epilogue|introduction|preface|foreword|conclusion|afterword)\s*(?:[\dIVXLCDM]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)?(?:\s*[:.\-–—]\s*.+)?)$/gim;

  const matches: Array<{ index: number; end: number; rawTitle: string }> = [];
  let m: RegExpExecArray | null;
  while ((m = headingRegex.exec(normalized)) !== null) {
    const rawLine = m[1].trim();
    // Skip very long lines that look like ordinary prose starting with "Part of..." or "Introduction to..."
    if (rawLine.length > 95) continue;
    if (/^(part of|section of|introduction to|conclusion of)\b/i.test(rawLine) && !rawLine.startsWith("#")) {
      continue;
    }
    matches.push({ index: m.index, end: m.index + m[0].length, rawTitle: rawLine });
  }

  const cleanHeading = (line: string) => line.replace(/^#{1,2}\s+/, "").trim();

  const now = Date.now();
  const chapters: BookChapter[] = [];
  let detectedTitle: string | undefined;

  if (matches.length >= 2 || (matches.length === 1 && matches[0].index === 0)) {
    // Check if the very first heading is a book title (# Title followed closely by Chapter 1)
    let startIdx = 0;
    if (
      matches.length >= 2 &&
      matches[0].rawTitle.startsWith("# ") &&
      !matches[1].rawTitle.startsWith("# ")
    ) {
      const between = normalized.slice(matches[0].end, matches[1].index).trim();
      if (between.length < 200) {
        detectedTitle = cleanHeading(matches[0].rawTitle);
        startIdx = 1;
      }
    }

    // Capture any preface text before the first chapter heading
    if (startIdx === 0 && matches[0].index > 80) {
      const opening = normalized.slice(0, matches[0].index).trim();
      if (opening) {
        chapters.push({
          id: `ch-${now}-0`,
          title: "Opening / Preface",
          summary: "",
          content: opening,
          updatedAt: now,
        });
      }
    }

    for (let i = startIdx; i < matches.length; i++) {
      const current = matches[i];
      const next = matches[i + 1];
      const body = normalized.slice(current.end, next ? next.index : undefined).trim();
      if (!body && i < matches.length - 1) {
        // Empty container heading (e.g. "Part I") — skip creating an empty chapter unless followed by nothing
        continue;
      }
      chapters.push({
        id: `ch-${now}-${i + 1}`,
        title: cleanHeading(current.rawTitle),
        summary: "",
        content: body,
        updatedAt: now,
      });
    }
  }

  // Fallback: chunk by paragraphs into ~1,500-word sections if no chapter headings were detected
  if (chapters.length === 0) {
    const paragraphs = normalized.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
    const TARGET_WORDS = 1500;
    let bucket: string[] = [];
    let bucketWords = 0;
    let secNum = 1;

    for (const para of paragraphs) {
      const w = para.split(/\s+/).length;
      if (bucket.length > 0 && bucketWords + w > TARGET_WORDS) {
        chapters.push({
          id: `ch-${now}-${secNum}`,
          title: `Section ${secNum}`,
          summary: "",
          content: bucket.join("\n\n"),
          updatedAt: now,
        });
        bucket = [];
        bucketWords = 0;
        secNum++;
      }
      bucket.push(para);
      bucketWords += w;
    }

    if (bucket.length > 0) {
      chapters.push({
        id: `ch-${now}-${secNum}`,
        title: secNum === 1 ? "Chapter 1" : `Section ${secNum}`,
        summary: "",
        content: bucket.join("\n\n"),
        updatedAt: now,
      });
    }
  }

  return { detectedTitle, chapters };
}

/**
 * Splits a long chapter into safe paragraph-aligned chunks (~5,500 chars)
 * for smooth sequential humanization without truncation.
 */
export function chunkChapterText(text: string, maxChars = 5500): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  if (trimmed.length <= maxChars) return [trimmed];

  const paragraphs = trimmed.split(/\n{2,}/);
  const chunks: string[] = [];
  let current: string[] = [];
  let currentLen = 0;

  for (const para of paragraphs) {
    const extra = current.length > 0 ? 2 + para.length : para.length;
    if (current.length > 0 && currentLen + extra > maxChars) {
      chunks.push(current.join("\n\n"));
      current = [para];
      currentLen = para.length;
    } else {
      current.push(para);
      currentLen += extra;
    }
  }
  if (current.length > 0) {
    chunks.push(current.join("\n\n"));
  }
  return chunks;
}
