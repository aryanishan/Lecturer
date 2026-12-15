const ALLOWED_TAGS = new Set([
  "P",
  "DIV",
  "BR",
  "B",
  "STRONG",
  "I",
  "EM",
  "U",
  "S",
  "STRIKE",
  "DEL",
  "MARK",
  "CODE",
  "PRE",
  "BLOCKQUOTE",
  "H1",
  "H2",
  "H3",
  "UL",
  "OL",
  "LI",
  "HR",
  "SPAN",
]);

const ALLOWED_CLASS_PATTERN = /^(note-hl|hl-yellow|hl-green|hl-pink|hl-amber|note-ts-inline|note-callout|note-todo-item|is-checked)$/;

function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function looksLikeHtml(value) {
  return /<\/?(?:p|div|br|b|strong|i|em|u|s|strike|del|mark|code|pre|blockquote|h[1-3]|ul|ol|li|hr|span)\b[^>]*>/i.test(
    String(value || ""),
  );
}

/**
 * Normalizes legacy plain text or untrusted HTML into safe, theme-aware note HTML.
 */
export function sanitizeNoteHtml(raw) {
  const input = String(raw || "");
  if (!input.trim()) return "";

  if (!looksLikeHtml(input)) {
    return input
      .split(/\r?\n/)
      .map((line) => (line.trim() ? `<p>${escapeHtml(line)}</p>` : "<p><br></p>"))
      .join("");
  }

  if (typeof DOMParser === "undefined") {
    return escapeHtml(input);
  }

  const doc = new DOMParser().parseFromString(`<div>${input}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";

  function cleanNode(node) {
    if (node.nodeType === 3) {
      return escapeHtml(node.textContent || "");
    }
    if (node.nodeType !== 1) return "";

    const tag = node.tagName.toUpperCase();
    const childrenHtml = Array.from(node.childNodes).map(cleanNode).join("");

    if (!ALLOWED_TAGS.has(tag)) {
      return childrenHtml;
    }

    if (tag === "BR" || tag === "HR") {
      return `<${tag.toLowerCase()} />`;
    }

    const safeClasses = Array.from(node.classList || []).filter((cls) =>
      ALLOWED_CLASS_PATTERN.test(cls),
    );

    // Map inline background styles from execCommand hiliteColor if present
    if (tag === "SPAN" || tag === "MARK") {
      const bg = (node.style?.backgroundColor || "").toLowerCase();
      if (bg && !safeClasses.some((c) => c.startsWith("hl-"))) {
        if (bg.includes("253") || bg.includes("254") || bg.includes("yellow")) safeClasses.push("note-hl", "hl-yellow");
        else if (bg.includes("187") || bg.includes("green")) safeClasses.push("note-hl", "hl-green");
        else if (bg.includes("252") || bg.includes("pink") || bg.includes("red")) safeClasses.push("note-hl", "hl-pink");
      }
    }

    const classAttr = safeClasses.length > 0 ? ` class="${safeClasses.join(" ")}"` : "";
    const lower = tag.toLowerCase();
    return `<${lower}${classAttr}>${childrenHtml}</${lower}>`;
  }

  return Array.from(root.childNodes).map(cleanNode).join("");
}

/**
 * Extracts clean searchable/preview plain text from rich note HTML or legacy plain text.
 */
export function noteToPlainText(raw) {
  const input = String(raw || "");
  if (!input.trim()) return "";
  if (!looksLikeHtml(input)) return input;

  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(`<div>${input}</div>`, "text/html");
    const root = doc.body.firstElementChild;
    if (root) {
      root.querySelectorAll("p, div, li, h1, h2, h3, blockquote, pre, br").forEach((el) => {
        if (el.tagName === "BR") el.replaceWith("\n");
        else el.append("\n");
      });
      return (root.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
    }
  }

  return input.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Converts rich note HTML into clean Markdown for export or clipboard copy.
 */
export function noteHtmlToMarkdown(raw) {
  const input = String(raw || "");
  if (!input.trim()) return "";
  if (!looksLikeHtml(input)) return input;
  if (typeof DOMParser === "undefined") return noteToPlainText(input);

  const doc = new DOMParser().parseFromString(`<div>${input}</div>`, "text/html");
  const root = doc.body.firstElementChild;
  if (!root) return "";

  function walk(node, listCtx = null) {
    if (node.nodeType === 3) return node.textContent || "";
    if (node.nodeType !== 1) return "";
    const tag = node.tagName.toUpperCase();
    const inner = () => Array.from(node.childNodes).map((c) => walk(c, listCtx)).join("");

    switch (tag) {
      case "BR":
        return "\n";
      case "HR":
        return "\n---\n";
      case "B":
      case "STRONG":
        return `**${inner()}**`;
      case "I":
      case "EM":
        return `*${inner()}*`;
      case "U":
        return `<u>${inner()}</u>`;
      case "S":
      case "STRIKE":
      case "DEL":
        return `~~${inner()}~~`;
      case "MARK":
        return `==${inner()}==`;
      case "CODE":
        return node.parentElement?.tagName === "PRE" ? inner() : `\`${inner()}\``;
      case "PRE":
        return `\n\`\`\`\n${inner().trim()}\n\`\`\`\n`;
      case "BLOCKQUOTE":
        return `\n> ${inner().trim().replace(/\n/g, "\n> ")}\n`;
      case "H1":
        return `\n# ${inner().trim()}\n`;
      case "H2":
        return `\n## ${inner().trim()}\n`;
      case "H3":
        return `\n### ${inner().trim()}\n`;
      case "UL":
        return `\n${Array.from(node.childNodes).map((c) => walk(c, { type: "ul" })).join("")}\n`;
      case "OL": {
        let idx = 1;
        return `\n${Array.from(node.childNodes)
          .map((c) => walk(c, { type: "ol", num: idx++ }))
          .join("")}\n`;
      }
      case "LI": {
        const prefix = listCtx?.type === "ol" ? `${listCtx.num}. ` : "- ";
        return `${prefix}${inner().trim()}\n`;
      }
      case "P":
      case "DIV": {
        const content = inner().trim();
        return content ? `${content}\n\n` : "\n";
      }
      default:
        return inner();
    }
  }

  return Array.from(root.childNodes)
    .map((c) => walk(c))
    .join("")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseNoteTimestamps(raw) {
  const plain = noteToPlainText(raw);
  const regex = /\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g;
  const matches = [];
  const seen = new Set();
  let match;
  while ((match = regex.exec(plain)) !== null) {
    const label = match[0].slice(1, -1);
    const hours = match[1] ? Number(match[1]) : 0;
    const mins = Number(match[2]);
    const secs = Number(match[3]);
    const total = hours * 3600 + mins * 60 + secs;
    if (!seen.has(total)) {
      seen.add(total);
      matches.push({ label, seconds: total });
    }
  }
  return matches;
}
