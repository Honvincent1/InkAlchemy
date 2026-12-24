import { useState } from "react";
import { Check, Copy, Download, Trash2 } from "lucide-react";
import type { CitationEntry, CitationStyle, SourceType } from "../types";
import { downloadTextFile } from "../utils/text";

interface CitationsViewProps {
  citations: CitationEntry[];
  setCitations: (updater: (prev: CitationEntry[]) => CitationEntry[]) => void;
}

const STYLES: CitationStyle[] = ["APA", "MLA", "Chicago", "Harvard"];

function formatCitation(entry: CitationEntry, style: CitationStyle): string {
  const author = entry.authors.trim() || "Unknown Author";
  const year = entry.year.trim() || "n.d.";
  const title = entry.title.trim() || "Untitled";
  const pub = entry.publisherOrSite.trim();
  const url = entry.urlOrDoi.trim();
  const vol = entry.volumeIssue?.trim();
  const pages = entry.pages?.trim();
  const access = entry.accessDate?.trim();

  if (style === "APA") {
    if (entry.sourceType === "book") {
      return `${author} (${year}). ${title}.${pub ? ` ${pub}.` : ""}${url ? ` ${url}` : ""}`;
    }
    if (entry.sourceType === "journal") {
      return `${author} (${year}). ${title}.${pub ? ` ${pub}` : ""}${vol ? `, ${vol}` : ""}${pages ? `, ${pages}` : ""}.${url ? ` ${url}` : ""}`;
    }
    return `${author} (${year}). ${title}.${pub ? ` ${pub}.` : ""}${url ? ` ${url}` : ""}`;
  }

  if (style === "MLA") {
    if (entry.sourceType === "book") {
      return `${author}. ${title}.${pub ? ` ${pub},` : ""} ${year}.`;
    }
    if (entry.sourceType === "journal") {
      return `${author}. "${title}."${pub ? ` ${pub},` : ""}${vol ? ` vol. ${vol},` : ""} ${year}${pages ? `, pp. ${pages}` : ""}.${url ? ` ${url}.` : ""}`;
    }
    return `${author}. "${title}."${pub ? ` ${pub},` : ""} ${year}${url ? `, ${url}` : ""}.${access ? ` Accessed ${access}.` : ""}`;
  }

  if (style === "Chicago") {
    if (entry.sourceType === "book") {
      return `${author}. ${title}.${pub ? ` ${pub},` : ""} ${year}.`;
    }
    if (entry.sourceType === "journal") {
      return `${author}. "${title}."${pub ? ` ${pub}` : ""}${vol ? ` ${vol}` : ""} (${year})${pages ? `: ${pages}` : ""}.${url ? ` ${url}.` : ""}`;
    }
    return `${author}. "${title}."${pub ? ` ${pub}.` : ""} ${year}.${url ? ` ${url}.` : ""}`;
  }

  // Harvard
  if (entry.sourceType === "book") {
    return `${author} (${year}) ${title}.${pub ? ` ${pub}.` : ""}`;
  }
  if (entry.sourceType === "journal") {
    return `${author} (${year}) '${title}',${pub ? ` ${pub},` : ""}${vol ? ` ${vol},` : ""}${pages ? ` pp. ${pages}.` : "."}${url ? ` Available at: ${url}.` : ""}`;
  }
  return `${author} (${year}) ${title}.${pub ? ` ${pub}.` : ""}${url ? ` Available at: ${url}` : ""}${access ? ` (Accessed: ${access}).` : "."}`;
}

export function CitationsView({ citations, setCitations }: CitationsViewProps) {
  const [style, setStyle] = useState<CitationStyle>("APA");
  const [sourceType, setSourceType] = useState<SourceType>("website");
  const [authors, setAuthors] = useState("");
  const [year, setYear] = useState("");
  const [title, setTitle] = useState("");
  const [publisherOrSite, setPublisherOrSite] = useState("");
  const [urlOrDoi, setUrlOrDoi] = useState("");
  const [volumeIssue, setVolumeIssue] = useState("");
  const [pages, setPages] = useState("");
  const [accessDate, setAccessDate] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    const entry: CitationEntry = {
      id: `cit-${Date.now()}`,
      sourceType,
      authors: authors.trim(),
      year: year.trim(),
      title: title.trim(),
      publisherOrSite: publisherOrSite.trim(),
      urlOrDoi: urlOrDoi.trim(),
      volumeIssue: volumeIssue.trim() || undefined,
      pages: pages.trim() || undefined,
      accessDate: accessDate.trim() || undefined,
      createdAt: Date.now(),
    };
    setCitations((prev) => [entry, ...prev]);
    setAuthors("");
    setYear("");
    setTitle("");
    setPublisherOrSite("");
    setUrlOrDoi("");
    setVolumeIssue("");
    setPages("");
    setAccessDate("");
  }

  async function handleCopyOne(entry: CitationEntry) {
    await navigator.clipboard.writeText(formatCitation(entry, style));
    setCopiedId(entry.id);
    window.setTimeout(() => setCopiedId((prev) => (prev === entry.id ? null : prev)), 1600);
  }

  async function handleCopyAll() {
    const formatted = citations.map((c) => formatCitation(c, style)).join("\n\n");
    await navigator.clipboard.writeText(formatted);
    setCopiedAll(true);
    window.setTimeout(() => setCopiedAll(false), 1800);
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[28px] dark:text-[#eef1ef]">
            Citation generator
          </h1>
          <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
            Build formatted APA, MLA, Chicago, and Harvard bibliographies saved locally in your browser.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#e9ecef] p-0.5 dark:bg-[#1a211d]">
          {STYLES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStyle(s)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                style === s
                  ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                  : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95]"
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[400px_1fr]">
        {/* Form */}
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-2xl border border-[#e0e3e6] bg-white p-5 dark:border-[#242c28] dark:bg-[#141917]"
        >
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
            {(["website", "book", "journal"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setSourceType(st)}
                className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors ${
                  sourceType === st
                    ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                    : "text-[#5a626a] dark:text-[#909c95]"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="cit-authors" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
              Author(s)
            </label>
            <input
              id="cit-authors"
              type="text"
              value={authors}
              onChange={(e) => setAuthors(e.target.value)}
              placeholder="e.g. Smith, J. A., & Lee, M."
              className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label htmlFor="cit-title" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Title *
              </label>
              <input
                id="cit-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Work or article title"
                className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              />
            </div>
            <div>
              <label htmlFor="cit-year" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Year
              </label>
              <input
                id="cit-year"
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="2026"
                className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              />
            </div>
          </div>

          <div>
            <label htmlFor="cit-pub" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
              {sourceType === "book" ? "Publisher" : sourceType === "journal" ? "Journal name" : "Website name"}
            </label>
            <input
              id="cit-pub"
              type="text"
              value={publisherOrSite}
              onChange={(e) => setPublisherOrSite(e.target.value)}
              placeholder={sourceType === "book" ? "Penguin Press" : sourceType === "journal" ? "Journal of Psychology" : "Example Journal"}
              className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
            />
          </div>

          {sourceType === "journal" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={volumeIssue}
                onChange={(e) => setVolumeIssue(e.target.value)}
                placeholder="Vol(Issue), e.g. 12(3)"
                className="rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              />
              <input
                type="text"
                value={pages}
                onChange={(e) => setPages(e.target.value)}
                placeholder="Pages, e.g. 42–58"
                className="rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              />
            </div>
          )}

          <div>
            <label htmlFor="cit-url" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
              URL or DOI
            </label>
            <input
              id="cit-url"
              type="text"
              value={urlOrDoi}
              onChange={(e) => setUrlOrDoi(e.target.value)}
              placeholder="https://..."
              className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
            />
          </div>

          {sourceType === "website" && (
            <div>
              <label htmlFor="cit-access" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Access date (optional)
              </label>
              <input
                id="cit-access"
                type="text"
                value={accessDate}
                onChange={(e) => setAccessDate(e.target.value)}
                placeholder="December 24, 2026"
                className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              />
            </div>
          )}

          <button
            type="submit"
            className="w-full rounded-lg bg-[#146c43] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
          >
            Add citation
          </button>
        </form>

        {/* Saved Bibliography */}
        <section className="flex flex-col overflow-hidden rounded-2xl border border-[#e0e3e6] bg-white dark:border-[#242c28] dark:bg-[#141917]">
          <div className="flex items-center justify-between border-b border-[#eceef0] px-5 py-3 dark:border-[#242c28]">
            <span className="text-xs font-semibold text-[#14171a] dark:text-[#eef1ef]">
              {style} bibliography ({citations.length})
            </span>
            {citations.length > 0 && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      `bibliography-${style.toLowerCase()}.txt`,
                      citations.map((c) => formatCitation(c, style)).join("\n\n")
                    )
                  }
                  className="flex items-center gap-1 rounded-md border border-[#dfe2e5] bg-white px-2.5 py-1 text-xs font-medium text-[#3c4248] hover:bg-[#f6f7f8] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Export</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleCopyAll()}
                  className="flex items-center gap-1 rounded-md border border-[#146c43] bg-[#eaf4ee] px-2.5 py-1 text-xs font-semibold text-[#0f5334] dark:border-[#2e6b4a] dark:bg-[#182e22] dark:text-[#7ee2ad]"
                >
                  {copiedAll ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedAll ? "Copied" : "Copy all"}</span>
                </button>
              </div>
            )}
          </div>

          {citations.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <p className="font-display text-sm font-medium text-[#3c4248] dark:text-[#b8c4bd]">
                No citations saved yet
              </p>
              <p className="mt-1 max-w-xs text-xs text-[#6b737c] dark:text-[#86928b]">
                Add a website, book, or journal source on the left to format and export your bibliography.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#eceef0] dark:divide-[#222a26]">
              {citations.map((entry) => {
                const formatted = formatCitation(entry, style);
                const isCopied = copiedId === entry.id;
                return (
                  <div key={entry.id} className="flex items-start justify-between gap-4 p-4">
                    <p className="font-serif text-[14.5px] leading-relaxed text-[#1f2428] dark:text-[#e3e9e5]">
                      {formatted}
                    </p>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handleCopyOne(entry)}
                        aria-label="Copy citation"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#5a626a] hover:bg-[#f0f2f4] dark:text-[#98a39d] dark:hover:bg-[#232b27]"
                      >
                        {isCopied ? (
                          <Check className="h-3.5 w-3.5 text-[#146c43] dark:text-[#42b579]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCitations((prev) => prev.filter((c) => c.id !== entry.id))}
                        aria-label="Delete citation"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-[#5a626a] hover:bg-[#fef2f2] hover:text-[#b42318] dark:text-[#98a39d] dark:hover:bg-[#2a1716]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
