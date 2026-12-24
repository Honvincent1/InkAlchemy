import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AppView } from "../types";

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onNewDraft: () => void;
}

const PRIMARY_ITEMS: { id: AppView; label: string }[] = [
  { id: "paraphrase", label: "Paraphrase" },
  { id: "grammar", label: "Grammar" },
  { id: "translate", label: "Translate" },
  { id: "book", label: "Book Studio" },
];

const MORE_ITEMS: { id: AppView; label: string; description: string }[] = [
  { id: "compare", label: "Compare tones", description: "Rewrite in 4 styles at once" },
  { id: "summarize", label: "Summarizer", description: "Paragraph & bullet takeaways" },
  { id: "citations", label: "Citations", description: "APA, MLA, Chicago & Harvard" },
  { id: "history", label: "History", description: "Saved rewrites in this browser" },
];

export function TopBar({ activeView, onSelectView, onNewDraft }: TopBarProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const isMoreActive = MORE_ITEMS.some((item) => item.id === activeView);
  const activeMoreItem = MORE_ITEMS.find((item) => item.id === activeView);

  useEffect(() => {
    if (!toolsOpen) return;
    function onOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    }
    function onEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setToolsOpen(false);
    }
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, [toolsOpen]);

  return (
    <header className="sticky top-0 z-30 border-b border-[#e3e5e7] bg-white/95 backdrop-blur-sm dark:border-[#242b27] dark:bg-[#141917]/95">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single wordmark element */}
        <button
          type="button"
          onClick={() => onSelectView("paraphrase")}
          className="font-display shrink-0 whitespace-nowrap text-xl font-bold tracking-tight text-[#14171a] transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-[#146c43] dark:text-[#eef1ef]"
        >
          InkAlchemy
        </button>

        {/* Zone 2: Clean single-line text navigation */}
        <nav aria-label="Primary" className="flex items-center gap-5 sm:gap-7">
          {PRIMARY_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative shrink-0 whitespace-nowrap py-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#146c43] ${
                  isActive
                    ? "text-[#14171a] dark:text-[#eef1ef]"
                    : "text-[#5a626a] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:text-[#eef1ef]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#146c43] dark:bg-[#42b579]"
                  />
                )}
              </button>
            );
          })}

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setToolsOpen((prev) => !prev)}
              aria-expanded={toolsOpen}
              className={`relative flex shrink-0 items-center gap-1 whitespace-nowrap py-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#146c43] ${
                isMoreActive
                  ? "text-[#14171a] dark:text-[#eef1ef]"
                  : "text-[#5a626a] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:text-[#eef1ef]"
              }`}
            >
              <span>{activeMoreItem ? activeMoreItem.label : "More"}</span>
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${toolsOpen ? "rotate-180" : ""}`} />
              {isMoreActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#146c43] dark:bg-[#42b579]"
                />
              )}
            </button>

            {toolsOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 w-60 overflow-hidden rounded-xl border border-[#dfe2e5] bg-white p-1.5 shadow-lg dark:border-[#2c3530] dark:bg-[#1a201d]">
                {MORE_ITEMS.map((item) => {
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectView(item.id);
                        setToolsOpen(false);
                      }}
                      className={`flex w-full flex-col items-start rounded-lg px-3 py-2 text-left transition-colors ${
                        active
                          ? "bg-[#eaf4ee] text-[#0f5334] dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                          : "text-[#14171a] hover:bg-[#f4f5f6] dark:text-[#eef1ef] dark:hover:bg-[#232b27]"
                      }`}
                    >
                      <span className="text-xs font-semibold">{item.label}</span>
                      <span className="text-[11px] text-[#667079] dark:text-[#8f9b94]">
                        {item.description}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={onNewDraft}
            className="shrink-0 whitespace-nowrap rounded-lg bg-[#146c43] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] focus-visible:outline-2 focus-visible:outline-[#146c43] dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
          >
            New Draft
          </button>
        </div>
      </div>
    </header>
  );
}
