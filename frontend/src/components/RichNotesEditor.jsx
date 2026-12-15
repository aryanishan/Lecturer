import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bold,
  Check,
  CheckSquare,
  Clock,
  Code,
  Copy,
  Download,
  Eraser,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Minus,
  Play,
  Quote,
  Redo2,
  RemoveFormatting,
  Save,
  Strikethrough,
  Underline,
  Undo2,
} from "lucide-react";
import {
  noteHtmlToMarkdown,
  noteToPlainText,
  parseNoteTimestamps,
  sanitizeNoteHtml,
} from "../utils/noteFormat";
import { formatClockSeconds } from "../utils/formatters";

const HIGHLIGHT_SWATCHES = [
  { id: "hl-yellow", label: "Yellow highlight", swatch: "#f6d76b" },
  { id: "hl-green", label: "Mint highlight", swatch: "#7ad9ab" },
  { id: "hl-pink", label: "Coral highlight", swatch: "#f59d91" },
];

export default function RichNotesEditor({
  value,
  resetKey,
  onChange,
  onSave,
  onGetCurrentTime,
  onSeekTimestamp,
  placeholder = "Write lecture notes... Select text to bold, highlight, make lists, or insert timestamps.",
  exportFilename = "lecture-notes.md",
  compact = false,
}) {
  const editorRef = useRef(null);
  const autoSaveTimerRef = useRef(null);
  const lastLoadedKeyRef = useRef(null);
  const [activeFormats, setActiveFormats] = useState({});
  const [isHighlightMenuOpen, setIsHighlightMenuOpen] = useState(false);
  const [lastHighlightClass, setLastHighlightClass] = useState("hl-yellow");
  const [saveBadge, setSaveBadge] = useState("");
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [liveTimeLabel, setLiveTimeLabel] = useState("0:00");

  const plainText = useMemo(() => noteToPlainText(value), [value]);
  const wordCount = useMemo(() => {
    const trimmed = plainText.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [plainText]);
  const noteTimestamps = useMemo(() => parseNoteTimestamps(value), [value]);

  // Hydrate contentEditable only when switching lecture / resetKey
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (lastLoadedKeyRef.current !== resetKey) {
      lastLoadedKeyRef.current = resetKey;
      el.innerHTML = sanitizeNoteHtml(value);
      setSaveBadge("");
    }
  }, [resetKey, value]);

  // Update timestamp button readout periodically when onGetCurrentTime is provided
  useEffect(() => {
    if (!onGetCurrentTime) return;
    const refresh = () => setLiveTimeLabel(formatClockSeconds(onGetCurrentTime() || 0));
    refresh();
    const id = window.setInterval(refresh, 1000);
    return () => window.clearInterval(id);
  }, [onGetCurrentTime, resetKey]);

  // Cleanup auto-save timer
  useEffect(() => {
    return () => window.clearTimeout(autoSaveTimerRef.current);
  }, []);

  // Track active inline/block formatting at caret
  useEffect(() => {
    const updateActiveState = () => {
      const el = editorRef.current;
      const sel = window.getSelection();
      if (!el || !sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
        return;
      }
      let insideMark = false;
      let insideCode = false;
      let insideQuote = false;
      let blockTag = "";
      let cur = sel.anchorNode;
      while (cur && cur !== el) {
        if (cur.nodeType === 1) {
          const tag = cur.tagName.toUpperCase();
          if (tag === "MARK") insideMark = true;
          if (tag === "CODE" || tag === "PRE") insideCode = true;
          if (tag === "BLOCKQUOTE") insideQuote = true;
          if (["H1", "H2", "H3", "BLOCKQUOTE", "PRE"].includes(tag) && !blockTag) {
            blockTag = tag;
          }
        }
        cur = cur.parentNode;
      }
      setActiveFormats({
        bold: document.queryCommandState?.("bold"),
        italic: document.queryCommandState?.("italic"),
        underline: document.queryCommandState?.("underline"),
        strikeThrough: document.queryCommandState?.("strikeThrough"),
        unorderedList: document.queryCommandState?.("insertUnorderedList"),
        orderedList: document.queryCommandState?.("insertOrderedList"),
        mark: insideMark,
        code: insideCode,
        quote: insideQuote,
        blockTag,
      });
    };

    document.addEventListener("selectionchange", updateActiveState);
    return () => document.removeEventListener("selectionchange", updateActiveState);
  }, []);

  function emitEditorChange({ scheduleAutoSave = true } = {}) {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeNoteHtml(el.innerHTML);
    onChange?.(sanitized);

    if (scheduleAutoSave && onSave) {
      setSaveBadge("Saving…");
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = window.setTimeout(() => {
        onSave(sanitized, { silent: true });
        setSaveBadge("Saved");
        window.setTimeout(() => setSaveBadge(""), 1600);
      }, 800);
    }
  }

  function focusEditor() {
    editorRef.current?.focus();
  }

  function execCmd(command, arg = null) {
    focusEditor();
    document.execCommand(command, false, arg);
    emitEditorChange();
  }

  function toggleBlock(tagName) {
    focusEditor();
    const current = activeFormats.blockTag;
    const target = current === tagName.toUpperCase() ? "P" : tagName.toUpperCase();
    document.execCommand("formatBlock", false, `<${target}>`);
    emitEditorChange();
  }

  function applyHighlight(hlClass) {
    focusEditor();
    setLastHighlightClass(hlClass);
    setIsHighlightMenuOpen(false);
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!editorRef.current?.contains(range.commonAncestorContainer)) return;

    if (range.collapsed) {
      // Insert a highlighted placeholder token if nothing is selected
      const mark = document.createElement("mark");
      mark.className = `note-hl ${hlClass}`;
      mark.textContent = "highlighted note";
      range.insertNode(mark);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(mark);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      emitEditorChange();
      return;
    }

    // Wrap selected contents cleanly in <mark>
    const mark = document.createElement("mark");
    mark.className = `note-hl ${hlClass}`;
    try {
      const fragment = range.extractContents();
      // Remove nested marks inside the fragment before wrapping
      fragment.querySelectorAll?.("mark").forEach((inner) => {
        while (inner.firstChild) inner.parentNode.insertBefore(inner.firstChild, inner);
        inner.remove();
      });
      mark.appendChild(fragment);
      range.insertNode(mark);
      sel.removeAllRanges();
      const after = document.createRange();
      after.selectNodeContents(mark);
      sel.addRange(after);
    } catch {
      // Fallback if cross-block selection
      document.execCommand("hiliteColor", false, "#f6d76b");
    }
    emitEditorChange();
  }

  function clearHighlight() {
    focusEditor();
    setIsHighlightMenuOpen(false);
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    let node = sel.anchorNode;
    while (node && node !== editorRef.current) {
      if (node.nodeType === 1 && node.tagName.toUpperCase() === "MARK") {
        const parent = node.parentNode;
        while (node.firstChild) parent.insertBefore(node.firstChild, node);
        node.remove();
        emitEditorChange();
        return;
      }
      node = node.parentNode;
    }
    document.execCommand("removeFormat", false, null);
    emitEditorChange();
  }

  function toggleInlineCode() {
    focusEditor();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!editorRef.current?.contains(range.commonAncestorContainer)) return;

    // Unwrap if already inside <code>
    let cur = sel.anchorNode;
    while (cur && cur !== editorRef.current) {
      if (cur.nodeType === 1 && cur.tagName.toUpperCase() === "CODE" && cur.parentElement?.tagName !== "PRE") {
        const parent = cur.parentNode;
        while (cur.firstChild) parent.insertBefore(cur.firstChild, cur);
        cur.remove();
        emitEditorChange();
        return;
      }
      cur = cur.parentNode;
    }

    const code = document.createElement("code");
    if (range.collapsed) {
      code.textContent = "code";
      range.insertNode(code);
      const next = document.createRange();
      next.selectNodeContents(code);
      sel.removeAllRanges();
      sel.addRange(next);
    } else {
      const frag = range.extractContents();
      code.appendChild(frag);
      range.insertNode(code);
      sel.removeAllRanges();
    }
    emitEditorChange();
  }

  function insertCodeBlock() {
    focusEditor();
    const sel = window.getSelection();
    const selectedText = sel && !sel.isCollapsed ? sel.toString() : "// code snippet";
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.textContent = selectedText;
    pre.appendChild(code);

    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(pre);
      const p = document.createElement("p");
      p.innerHTML = "<br />";
      pre.parentNode.insertBefore(p, pre.nextSibling);
    } else {
      editorRef.current?.appendChild(pre);
    }
    emitEditorChange();
  }

  function insertChecklistItem() {
    focusEditor();
    const sel = window.getSelection();
    const item = document.createElement("p");
    item.className = "note-todo-item";
    item.innerHTML = `<span class="note-ts-inline">☐</span> Task item`;
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const range = sel.getRangeAt(0);
      range.collapse(false);
      range.insertNode(item);
      const nextRange = document.createRange();
      nextRange.selectNodeContents(item);
      nextRange.collapse(false);
      sel.removeAllRanges();
      sel.addRange(nextRange);
    } else {
      editorRef.current?.appendChild(item);
    }
    emitEditorChange();
  }

  function insertTimestampAtCursor() {
    focusEditor();
    const seconds = onGetCurrentTime ? onGetCurrentTime() : 0;
    const stampText = `[${formatClockSeconds(seconds)}]`;
    const span = document.createElement("span");
    span.className = "note-ts-inline";
    span.textContent = stampText;
    const space = document.createTextNode("\u00A0");

    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && editorRef.current?.contains(sel.getRangeAt(0).commonAncestorContainer)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(space);
      range.insertNode(span);
      const next = document.createRange();
      next.setStartAfter(space);
      next.collapse(true);
      sel.removeAllRanges();
      sel.addRange(next);
    } else {
      editorRef.current?.appendChild(span);
      editorRef.current?.appendChild(space);
    }
    emitEditorChange();
  }

  function handleEditorClick(e) {
    // Allow clicking inline ☐ / ☑ markers to toggle checklist status
    const target = e.target;
    if (target?.nodeType === 1 && target.classList?.contains("note-ts-inline")) {
      const text = target.textContent?.trim();
      if (text === "☐" || text === "☑") {
        e.preventDefault();
        target.textContent = text === "☐" ? "☑" : "☐";
        target.closest(".note-todo-item")?.classList.toggle("is-checked", text === "☐");
        emitEditorChange();
        return;
      }
      // Inline timestamp click seeks video
      if (onSeekTimestamp && /^\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]$/.test(text || "")) {
        const parts = text.slice(1, -1).split(":").map(Number);
        const seconds =
          parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
        onSeekTimestamp(seconds);
      }
    }
  }

  function handleEditorKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      handleManualSave();
    } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "h") {
      e.preventDefault();
      applyHighlight(lastHighlightClass);
    }
  }

  function handleManualSave() {
    window.clearTimeout(autoSaveTimerRef.current);
    const sanitized = sanitizeNoteHtml(editorRef.current?.innerHTML || value);
    onChange?.(sanitized);
    onSave?.(sanitized);
    setSaveBadge("Saved");
    window.setTimeout(() => setSaveBadge(""), 1800);
  }

  function handleCopyMarkdown() {
    const md = noteHtmlToMarkdown(editorRef.current?.innerHTML || value);
    if (!md) return;
    navigator.clipboard?.writeText(md).then(() => {
      setCopiedMsg(true);
      window.setTimeout(() => setCopiedMsg(false), 1800);
    }).catch(() => {});
  }

  function handleExportMarkdown() {
    const md = noteHtmlToMarkdown(editorRef.current?.innerHTML || value);
    if (!md) return;
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = exportFilename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={`rich-notes-shell ${compact ? "is-compact" : ""}`}>
      {/* Header Row */}
      <div className="rich-notes-header">
        <div className="rich-notes-title">
          <strong>Lecture Notes</strong>
          {saveBadge && <span className="note-saved-pill">{saveBadge}</span>}
        </div>
        {onGetCurrentTime && (
          <button
            type="button"
            className="btn btn-secondary btn-compact"
            onMouseDown={(e) => e.preventDefault()}
            onClick={insertTimestampAtCursor}
            title="Insert current lecture timestamp at cursor"
          >
            <Clock size={12} /> @{liveTimeLabel}
          </button>
        )}
      </div>

      {/* Rich Formatting Toolbar */}
      <div className="rich-toolbar" role="toolbar" aria-label="Note formatting tools">
        <button
          type="button"
          className="rt-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("undo")}
          title="Undo (Ctrl+Z)"
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          className="rt-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("redo")}
          title="Redo (Ctrl+Y)"
        >
          <Redo2 size={14} />
        </button>

        <span className="rt-sep" />

        <button
          type="button"
          className={`rt-btn ${activeFormats.blockTag === "H2" ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleBlock("H2")}
          title="Heading 1"
        >
          <Heading2 size={14} />
        </button>
        <button
          type="button"
          className={`rt-btn ${activeFormats.blockTag === "H3" ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleBlock("H3")}
          title="Subheading"
        >
          <Heading3 size={14} />
        </button>

        <span className="rt-sep" />

        <button
          type="button"
          className={`rt-btn ${activeFormats.bold ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("bold")}
          title="Bold (Ctrl+B)"
        >
          <Bold size={14} />
        </button>
        <button
          type="button"
          className={`rt-btn ${activeFormats.italic ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("italic")}
          title="Italic (Ctrl+I)"
        >
          <Italic size={14} />
        </button>
        <button
          type="button"
          className={`rt-btn ${activeFormats.underline ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("underline")}
          title="Underline (Ctrl+U)"
        >
          <Underline size={14} />
        </button>
        <button
          type="button"
          className={`rt-btn ${activeFormats.strikeThrough ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("strikeThrough")}
          title="Strikethrough"
        >
          <Strikethrough size={14} />
        </button>

        {/* Highlight Popover + Quick Apply */}
        <div className="rt-highlight-wrap">
          <button
            type="button"
            className={`rt-btn ${activeFormats.mark ? "is-active" : ""}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => setIsHighlightMenuOpen((o) => !o)}
            title="Highlight text (Ctrl+Shift+H)"
          >
            <Highlighter size={14} />
          </button>
          {isHighlightMenuOpen && (
            <div className="rt-highlight-menu" onMouseDown={(e) => e.preventDefault()}>
              {HIGHLIGHT_SWATCHES.map((sw) => (
                <button
                  key={sw.id}
                  type="button"
                  className="rt-swatch-btn"
                  style={{ background: sw.swatch }}
                  onClick={() => applyHighlight(sw.id)}
                  title={sw.label}
                  aria-label={sw.label}
                />
              ))}
              <button
                type="button"
                className="rt-btn"
                onClick={clearHighlight}
                title="Remove highlight"
                aria-label="Remove highlight"
              >
                <Eraser size={13} />
              </button>
            </div>
          )}
        </div>

        <span className="rt-sep" />

        <button
          type="button"
          className={`rt-btn ${activeFormats.unorderedList ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("insertUnorderedList")}
          title="Bullet list"
        >
          <List size={14} />
        </button>
        <button
          type="button"
          className={`rt-btn ${activeFormats.orderedList ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("insertOrderedList")}
          title="Numbered list"
        >
          <ListOrdered size={14} />
        </button>
        <button
          type="button"
          className="rt-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertChecklistItem}
          title="Insert study checklist item (click ☐ to toggle)"
        >
          <CheckSquare size={14} />
        </button>

        <span className="rt-sep" />

        <button
          type="button"
          className={`rt-btn ${activeFormats.quote ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => toggleBlock("BLOCKQUOTE")}
          title="Callout / Quote block"
        >
          <Quote size={14} />
        </button>
        <button
          type="button"
          className={`rt-btn ${activeFormats.code ? "is-active" : ""}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={toggleInlineCode}
          title="Inline code"
        >
          <Code size={14} />
        </button>
        <button
          type="button"
          className="rt-btn rt-btn-text"
          onMouseDown={(e) => e.preventDefault()}
          onClick={insertCodeBlock}
          title="Insert code block"
        >
          {"{ }"}
        </button>
        <button
          type="button"
          className="rt-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("insertHorizontalRule")}
          title="Horizontal divider"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          className="rt-btn"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => execCmd("removeFormat")}
          title="Clear formatting"
        >
          <RemoveFormatting size={14} />
        </button>
      </div>

      {/* Clickable Jump Timestamps */}
      {onSeekTimestamp && noteTimestamps.length > 0 && (
        <div className="note-timestamps-bar">
          <span>Jump:</span>
          {noteTimestamps.map((ts) => (
            <button
              key={ts.seconds}
              type="button"
              className="note-ts-chip"
              onClick={() => onSeekTimestamp(ts.seconds)}
            >
              <Play size={10} fill="currentColor" /> {ts.label}
            </button>
          ))}
        </div>
      )}

      {/* WYSIWYG Editable Surface */}
      <div
        ref={editorRef}
        className="rich-editor-surface"
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={() => emitEditorChange()}
        onClick={handleEditorClick}
        onKeyDown={handleEditorKeyDown}
        role="textbox"
        aria-multiline="true"
        aria-label="Lecture notes editor"
      />

      {/* Footer: Word count, Copy/Export & Save */}
      <div className="rich-notes-footer">
        <div className="rich-notes-meta">
          <span>{wordCount} {wordCount === 1 ? "word" : "words"}</span>
          <button
            type="button"
            className="rt-footer-action"
            onClick={handleCopyMarkdown}
            disabled={!plainText.trim()}
            title="Copy notes as Markdown"
          >
            {copiedMsg ? <Check size={12} /> : <Copy size={12} />}
            {copiedMsg ? "Copied" : "Copy"}
          </button>
          <button
            type="button"
            className="rt-footer-action"
            onClick={handleExportMarkdown}
            disabled={!plainText.trim()}
            title="Download notes as .md file"
          >
            <Download size={12} /> .md
          </button>
        </div>

        <button type="button" className="btn btn-primary btn-compact" onClick={handleManualSave}>
          <Save size={13} /> Save Note
        </button>
      </div>
    </div>
  );
}
