/**
 * Zero-dependency, XSS-safe Markdown-to-DOM renderer and frontmatter helpers for 42.
 * Builds DOM nodes directly via document.createElement / textContent so untrusted HTML
 * can never execute scripts.
 */

export function parseFrontmatter(raw) {
  const normalized = String(raw || "").replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { meta: {}, body: normalized };
  }

  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) {
    return { meta: {}, body: normalized };
  }

  const fmBlock = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 5).replace(/^\n+/, "");
  const meta = {};

  for (const line of fmBlock.split("\n")) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim();
    let value = line.slice(colon + 1).trim();

    if (value.startsWith("[") && value.endsWith("]")) {
      value = value
        .slice(1, -1)
        .split(",")
        .map((s) => s.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    } else if (value === "true") {
      value = true;
    } else if (value === "false") {
      value = false;
    } else {
      value = value.replace(/^["']|["']$/g, "");
    }

    if (key) meta[key] = value;
  }

  return { meta, body };
}

export function serializeToMarkdown(note) {
  const lines = ["---"];
  if (note.title) lines.push(`title: "${escapeYamlString(note.title)}"`);
  if (note.date) lines.push(`date: ${note.date}`);
  if (note.tags && note.tags.length) {
    lines.push(`tags: [${note.tags.map((t) => `"${escapeYamlString(t)}"`).join(", ")}]`);
  }
  if (note.stamp) lines.push(`stamp: ${note.stamp}`);
  if (note.color) lines.push(`color: ${note.color}`);
  if (note.pinned) lines.push("pinned: true");
  if (note.source) lines.push(`source: "${escapeYamlString(note.source)}"`);
  lines.push("---", "");

  const body = (note.body || "").trim();
  if (body) lines.push(body);
  return `${lines.join("\n")}\n`;
}

function escapeYamlString(str) {
  return String(str).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function extractTitleFromBody(body, fallback = "Untitled note") {
  const match = String(body || "").match(/^\s*#\s+(.+)$/m);
  if (!match) return fallback;
  return match[1].replace(/\*\*|\*|`/g, "").trim();
}

export function extractWikiLinks(body) {
  const links = new Set();
  const re = /\[\[([^\]]+)\]\]/g;
  let m;
  while ((m = re.exec(String(body || ""))) !== null) {
    const target = m[1].split("|")[0].trim().toLowerCase();
    if (target) links.add(target);
  }
  return [...links];
}

export function stripMarkdownForPreview(body, maxLen = 280) {
  let text = String(body || "")
    .replace(/\r\n/g, "\n")
    .replace(/^\s*#+\s+/gm, "")
    .replace(/```[\s\S]*?```/g, " [code] ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, label) => label || target)
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^\s*[-*]\s+/gm, "• ")
    .replace(/\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();

  if (text.length > maxLen) {
    text = text.slice(0, maxLen).replace(/\s+\S*$/, "") + "…";
  }
  return text;
}

export function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || `note-${Date.now()}`;
}

export function isSafeUrl(url) {
  try {
    const cleaned = String(url || "").trim().replace(/\\&/g, "&");
    const parsed = new URL(cleaned, window.location.href);
    return parsed.protocol === "https:" || parsed.protocol === "http:" || parsed.protocol === "mailto:";
  } catch {
    return false;
  }
}

/**
 * Renders Markdown text into a DocumentFragment using safe DOM APIs.
 * Supports headings, paragraphs, bold, italic, code, fenced code blocks,
 * bullet & numbered lists, blockquotes, horizontal rules, links, and [[wiki-links]].
 */
export function renderMarkdown(markdown, { onWikiLink, skipFirstH1 = false } = {}) {
  const frag = document.createDocumentFragment();
  const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
  let i = 0;
  let skippedH1 = false;

  while (i < lines.length) {
    const line = lines[i];

    // Skip blank lines
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith("```")) {
      const lang = line.trim().slice(3).trim();
      const codeLines = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // consume closing fence
      const pre = document.createElement("pre");
      const code = document.createElement("code");
      if (lang) code.dataset.lang = lang;
      code.textContent = codeLines.join("\n");
      pre.appendChild(code);
      frag.appendChild(pre);
      continue;
    }

    // Horizontal rule
    if (/^\s*(---|\*\*\*|___)\s*$/.test(line)) {
      frag.appendChild(document.createElement("hr"));
      i++;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const content = headingMatch[2].trim();
      if (skipFirstH1 && level === 1 && !skippedH1) {
        skippedH1 = true;
        i++;
        continue;
      }
      const tag = level === 1 ? "h2" : level === 2 ? "h3" : level === 3 ? "h4" : "h5";
      const h = document.createElement(tag);
      appendInline(h, content, onWikiLink);
      frag.appendChild(h);
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith(">")) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      const bq = document.createElement("blockquote");
      appendInline(bq, quoteLines.join(" "), onWikiLink);
      frag.appendChild(bq);
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const ul = document.createElement("ul");
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        const li = document.createElement("li");
        appendInline(li, lines[i].replace(/^\s*[-*]\s+/, ""), onWikiLink);
        ul.appendChild(li);
        i++;
      }
      frag.appendChild(ul);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const ol = document.createElement("ol");
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        const li = document.createElement("li");
        appendInline(li, lines[i].replace(/^\s*\d+\.\s+/, ""), onWikiLink);
        ol.appendChild(li);
        i++;
      }
      frag.appendChild(ol);
      continue;
    }

    // Paragraph (collect consecutive non-special lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith("```") &&
      !/^(#{1,4})\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith(">") &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^\s*(---|\*\*\*|___)\s*$/.test(lines[i])
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    const p = document.createElement("p");
    appendInline(p, paraLines.join(" "), onWikiLink);
    frag.appendChild(p);
  }

  return frag;
}

function appendInline(parent, text, onWikiLink) {
  // Tokenize inline markdown: code, links, wiki-links, bold, italic
  const tokenRe =
    /(`[^`]+`)|(\[\[([^\]|]+)(?:\|([^\]]+))?\]\])|(\[([^\]]+)\]\(([^)]+)\))|(\*\*([^*]+)\*\*)|(\*([^*]+)\*)/g;

  let lastIndex = 0;
  let match;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
    }

    if (match[1]) {
      // Inline code
      const code = document.createElement("code");
      code.textContent = match[1].slice(1, -1);
      parent.appendChild(code);
    } else if (match[2]) {
      // Wiki-link [[target|label]]
      const target = match[3].trim();
      const label = (match[4] || match[3]).trim();
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "wiki-link";
      btn.textContent = label;
      btn.title = `Open connected note: ${target}`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (onWikiLink) onWikiLink(target);
      });
      parent.appendChild(btn);
    } else if (match[5]) {
      // Markdown link [label](url)
      const label = match[6];
      const rawUrl = match[7].replace(/\\&/g, "&");
      if (isSafeUrl(rawUrl)) {
        const a = document.createElement("a");
        a.href = rawUrl;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = label;
        parent.appendChild(a);
      } else {
        parent.appendChild(document.createTextNode(label));
      }
    } else if (match[8]) {
      // Bold **text** (allow nested italic inside bold)
      const strong = document.createElement("strong");
      appendInline(strong, match[9], onWikiLink);
      parent.appendChild(strong);
    } else if (match[10]) {
      // Italic *text*
      const em = document.createElement("em");
      em.textContent = match[11];
      parent.appendChild(em);
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}
