export interface TextStats {
  words: number;
  characters: number;
  sentences: number;
  avgWordLength: number;
  readingSeconds: number;
}

export function getTextStats(text: string): TextStats {
  const trimmed = text.trim();
  if (!trimmed) {
    return { words: 0, characters: 0, sentences: 0, avgWordLength: 0, readingSeconds: 0 };
  }
  const wordMatches = trimmed.match(/[\p{L}\p{N}'’-]+/gu) ?? [];
  const words = wordMatches.length;
  const characters = trimmed.length;
  const sentences = Math.max(
    1,
    trimmed
      .split(/(?<=[.!?])\s+|\n{2,}/)
      .filter((s) => s.trim().length > 0).length
  );
  const totalWordChars = wordMatches.reduce((acc, w) => acc + w.replace(/[^a-zA-Z0-9]/g, "").length, 0);
  const avgWordLength = words > 0 ? Math.round((totalWordChars / words) * 10) / 10 : 0;
  const readingSeconds = Math.max(1, Math.round((words / 225) * 60));

  return { words, characters, sentences, avgWordLength, readingSeconds };
}

export function formatReadingTime(seconds: number): string {
  if (seconds <= 0) return "0s read";
  if (seconds < 60) return `${seconds}s read`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem >= 20 ? `${mins}m ${rem}s read` : `${mins}m read`;
}

export function computeChangePercent(original: string, rewritten: string): number {
  const origWords = (original.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const newWords = (rewritten.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  if (origWords.length === 0 || newWords.length === 0) return 0;

  const origSet = new Set(origWords);
  let changed = 0;
  for (const w of newWords) {
    if (!origSet.has(w)) changed++;
  }
  return Math.min(100, Math.round((changed / newWords.length) * 100));
}

export interface DiffToken {
  type: "equal" | "added" | "removed";
  value: string;
}

/**
 * Word-level LCS diff preserving whitespace tokens cleanly for inline audit views.
 */
export function computeWordDiff(original: string, rewritten: string): DiffToken[] {
  const tokenize = (str: string) => str.match(/\s+|[\p{L}\p{N}'’-]+|[^\s\p{L}\p{N}'’-]+/gu) ?? [];
  const a = tokenize(original);
  const b = tokenize(rewritten);

  // Guard for very long texts to keep diff instant
  if (a.length * b.length > 250000) {
    return [
      { type: "removed", value: original },
      { type: "added", value: rewritten },
    ];
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: "equal", value: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: "removed", value: a[i] });
      i++;
    } else {
      raw.push({ type: "added", value: b[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: "removed", value: a[i++] });
  while (j < n) raw.push({ type: "added", value: b[j++] });

  // Merge adjacent tokens of the same type
  const merged: DiffToken[] = [];
  for (const token of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === token.type) {
      prev.value += token.value;
    } else {
      merged.push({ ...token });
    }
  }
  return merged;
}

export function normalizeWordKey(word: string): string {
  return word.toLowerCase().replace(/^[^a-z0-9]+|[^a-z0-9]+$/gi, "");
}

export function preserveCasing(template: string, replacement: string): string {
  if (!template || !replacement) return replacement;
  if (template === template.toUpperCase() && template.length > 1) {
    return replacement.toUpperCase();
  }
  if (template[0] === template[0].toUpperCase() && template[0] !== template[0].toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
