/**
 * Interactive Constellation graph renderer for 42.
 * Uses a lightweight spring-repulsion simulation on HTML5 Canvas.
 * Connects notes via [[wiki-links]] and shared #tags, with orbiting tag satellites
 * so the constellation feels alive even with just a handful of notes.
 */

import { extractWikiLinks } from "./markdown.js";

const SWATCH_NAMES = ["cream", "butter", "sage", "blush", "sky", "lavender", "peach"];

export function createConstellation(canvas, tooltip, { onOpenNote, onFilterTag }) {
  const ctx = canvas.getContext("2d");
  let nodes = [];
  let edges = [];
  let width = 800;
  let height = 520;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let rafId = null;
  let active = false;
  let hovered = null;
  let dragging = null;
  let dragMoved = false;
  let pointerX = 0;
  let pointerY = 0;
  let tickCount = 0;

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    width = rect.width;
    height = rect.height;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function getThemeColors() {
    const css = getComputedStyle(document.documentElement);
    const read = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
    const swatches = {};
    for (const name of SWATCH_NAMES) {
      swatches[name] = read(`--sw-${name}`, "#fffcf5");
    }
    return {
      isLamp: document.documentElement.dataset.theme === "lamp",
      ink: read("--ink", "#1e1c18"),
      inkSoft: read("--ink-soft", "#565047"),
      accent: read("--accent", "#d45534"),
      accentInk: read("--accent-ink", "#fffcf5"),
      surface: read("--surface", "#fffcf5"),
      shadowInk: read("--shadow-ink", "#1e1c18"),
      tagFill: read("--accent-soft", "#f7e1cc"),
      swatches,
    };
  }

  function buildGraph(notes) {
    resize();
    const cx = width / 2;
    const cy = height / 2;
    const prevPositions = new Map(nodes.map((n) => [n.key, { x: n.x, y: n.y }]));

    nodes = [];
    edges = [];

    const noteById = new Map();
    const tagSet = new Map();

    notes.forEach((note, idx) => {
      const angle = (idx / Math.max(notes.length, 1)) * Math.PI * 2;
      const spread = notes.length === 1 ? 0 : Math.min(width, height) * 0.24;
      const key = `note:${note.id}`;
      const prev = prevPositions.get(key);
      const node = {
        key,
        type: "note",
        id: note.id,
        label: note.title,
        color: note.color || "cream",
        stamp: note.stamp || "",
        radius: 26 + Math.min(note.tags.length * 2.5, 10),
        x: prev ? prev.x : cx + Math.cos(angle) * spread,
        y: prev ? prev.y : cy + Math.sin(angle) * spread,
        vx: 0,
        vy: 0,
      };
      nodes.push(node);
      noteById.set(note.id.toLowerCase(), node);

      for (const tag of note.tags || []) {
        const clean = tag.toLowerCase();
        if (!tagSet.has(clean)) tagSet.set(clean, []);
        tagSet.get(clean).push(node);
      }
    });

    // Add tag satellite nodes
    const tagEntries = [...tagSet.entries()];
    tagEntries.forEach(([tag, linkedNotes], idx) => {
      const angle = (idx / Math.max(tagEntries.length, 1)) * Math.PI * 2 - Math.PI / 4;
      const spread = Math.min(width, height) * 0.3;
      const key = `tag:${tag}`;
      const prev = prevPositions.get(key);
      const tagNode = {
        key,
        type: "tag",
        id: tag,
        label: `#${tag}`,
        radius: 17 + Math.min(linkedNotes.length * 2, 8),
        x: prev ? prev.x : cx + Math.cos(angle) * spread,
        y: prev ? prev.y : cy + Math.sin(angle) * spread,
        vx: 0,
        vy: 0,
      };
      nodes.push(tagNode);

      for (const n of linkedNotes) {
        edges.push({ source: n, target: tagNode, kind: "tag", label: `tagged #${tag}` });
      }
    });

    // Add wiki-link edges between notes
    const seenWiki = new Set();
    for (const note of notes) {
      const sourceNode = noteById.get(note.id.toLowerCase());
      if (!sourceNode) continue;
      for (const targetId of extractWikiLinks(note.body)) {
        const targetNode = noteById.get(targetId.toLowerCase());
        if (!targetNode || targetNode === sourceNode) continue;
        const pair = [sourceNode.key, targetNode.key].sort().join("|");
        if (seenWiki.has(pair)) continue;
        seenWiki.add(pair);
        edges.push({ source: sourceNode, target: targetNode, kind: "wiki", label: "wiki-link" });
      }
    }

    tickCount = 0;
  }

  function relayout() {
    const cx = width / 2;
    const cy = height / 2;
    nodes.forEach((n, i) => {
      const angle = (i / Math.max(nodes.length, 1)) * Math.PI * 2 + Math.random() * 0.4;
      const r = n.type === "note" && nodes.filter((x) => x.type === "note").length === 1
        ? 8
        : 90 + Math.random() * 80;
      n.x = cx + Math.cos(angle) * r;
      n.y = cy + Math.sin(angle) * r;
      n.vx = 0;
      n.vy = 0;
    });
    tickCount = 0;
  }

  function step() {
    const cx = width / 2;
    const cy = height / 2;
    const alpha = Math.max(0.08, 1 - tickCount / 260);
    tickCount++;

    // Repulsion
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy) || 0.1;
        const minDist = a.radius + b.radius + 64;
        if (dist < minDist * 2.2) {
          const force = (1600 * alpha) / (dist * dist + 140);
          const fx = (dx / dist) * force * 6;
          const fy = (dy / dist) * force * 6;
          a.vx -= fx;
          a.vy -= fy;
          b.vx += fx;
          b.vy += fy;
        }
      }
    }

    // Springs along edges
    for (const edge of edges) {
      const a = edge.source;
      const b = edge.target;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy) || 0.1;
      const desired = edge.kind === "wiki" ? 165 : 132;
      const pull = (dist - desired) * 0.028 * alpha;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      a.vx += fx;
      a.vy += fy;
      b.vx -= fx;
      b.vy -= fy;
    }

    // Center gravity & damping
    for (const n of nodes) {
      if (n === dragging) continue;
      n.vx += (cx - n.x) * 0.006 * alpha;
      n.vy += (cy - n.y) * 0.006 * alpha;
      n.vx *= 0.82;
      n.vy *= 0.82;
      n.x += n.vx;
      n.y += n.vy;

      const pad = n.radius + 26;
      n.x = Math.max(pad, Math.min(width - pad, n.x));
      n.y = Math.max(pad, Math.min(height - pad, n.y));
    }
  }

  function isConnected(a, b) {
    if (!a || !b) return false;
    if (a === b) return true;
    return edges.some((e) => (e.source === a && e.target === b) || (e.source === b && e.target === a));
  }

  function draw() {
    const theme = getThemeColors();
    ctx.clearRect(0, 0, width, height);

    // Draw edges
    for (const edge of edges) {
      const highlight = hovered && (edge.source === hovered || edge.target === hovered);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(edge.source.x, edge.source.y);
      ctx.lineTo(edge.target.x, edge.target.y);
      if (edge.kind === "wiki") {
        ctx.strokeStyle = highlight ? theme.accent : theme.ink;
        ctx.lineWidth = highlight ? 2.6 : 1.9;
        ctx.globalAlpha = hovered && !highlight ? 0.2 : 0.85;
      } else {
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = highlight ? theme.accent : theme.inkSoft;
        ctx.lineWidth = highlight ? 2 : 1.3;
        ctx.globalAlpha = hovered && !highlight ? 0.16 : 0.58;
      }
      ctx.stroke();
      ctx.restore();
    }

    // Draw nodes
    for (const n of nodes) {
      const dimmed = hovered && !isConnected(hovered, n);
      ctx.save();
      ctx.globalAlpha = dimmed ? 0.28 : 1;

      if (n.type === "note") {
        // Hard offset shadow (zine style)
        ctx.beginPath();
        ctx.arc(n.x + 3, n.y + 3, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = theme.shadowInk;
        ctx.fill();

        // Main circle
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = theme.swatches[n.color] || theme.surface;
        ctx.fill();
        ctx.lineWidth = hovered === n ? 3 : 2.2;
        ctx.strokeStyle = hovered === n ? theme.accent : theme.ink;
        ctx.stroke();

        // Short label inside/below
        ctx.fillStyle = theme.ink;
        ctx.font = '700 11px "Space Mono", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const short = n.label.length > 8 ? n.label.slice(0, 7) + "…" : n.label;
        ctx.fillText(short, n.x, n.y);

        // Full title pill underneath
        ctx.font = '700 12px "DM Sans", system-ui, sans-serif';
        const title = n.label.length > 28 ? n.label.slice(0, 27) + "…" : n.label;
        const tw = ctx.measureText(title).width;
        const py = n.y + n.radius + 14;
        ctx.fillStyle = theme.surface;
        ctx.globalAlpha = dimmed ? 0.22 : 0.92;
        ctx.fillRect(n.x - tw / 2 - 6, py - 9, tw + 12, 18);
        ctx.strokeStyle = theme.ink;
        ctx.lineWidth = 1;
        ctx.strokeRect(n.x - tw / 2 - 6, py - 9, tw + 12, 18);
        ctx.fillStyle = theme.ink;
        ctx.fillText(title, n.x, py + 0.5);
      } else {
        // Tag satellite node
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = hovered === n ? theme.accent : theme.tagFill;
        ctx.fill();
        ctx.setLineDash([4, 3]);
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = hovered === n ? theme.ink : theme.accent;
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = hovered === n ? theme.accentInk : theme.ink;
        ctx.font = '700 10px "Space Mono", monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const lbl = n.label.length > 12 ? n.label.slice(0, 11) + "…" : n.label;
        ctx.fillText(lbl, n.x, n.y);
      }

      ctx.restore();
    }
  }

  function loop() {
    if (!active) return;
    step();
    draw();
    rafId = requestAnimationFrame(loop);
  }

  function hitTest(x, y) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (Math.hypot(x - n.x, y - n.y) <= n.radius + 6) return n;
    }
    return null;
  }

  function getPointerPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function updateTooltip() {
    if (!hovered || dragging) {
      tooltip.hidden = true;
      return;
    }
    tooltip.hidden = false;
    tooltip.textContent =
      hovered.type === "note"
        ? `note: ${hovered.label} (click to open)`
        : `tag: ${hovered.label} (click to filter)`;
    const left = Math.min(pointerX + 14, Math.max(8, width - 250));
    const top = Math.max(8, pointerY - 34);
    tooltip.style.left = `${left}px`;
    tooltip.style.top = `${top}px`;
  }

  canvas.addEventListener("pointerdown", (e) => {
    const pos = getPointerPos(e);
    const hit = hitTest(pos.x, pos.y);
    dragMoved = false;
    if (hit) {
      dragging = hit;
      canvas.setPointerCapture(e.pointerId);
      tooltip.hidden = true;
    }
  });

  canvas.addEventListener("pointermove", (e) => {
    const pos = getPointerPos(e);
    pointerX = pos.x;
    pointerY = pos.y;

    if (dragging) {
      dragging.x = Math.max(dragging.radius + 14, Math.min(width - dragging.radius - 14, pos.x));
      dragging.y = Math.max(dragging.radius + 14, Math.min(height - dragging.radius - 14, pos.y));
      dragging.vx = 0;
      dragging.vy = 0;
      dragMoved = true;
      tickCount = Math.min(tickCount, 120);
      return;
    }

    hovered = hitTest(pos.x, pos.y);
    canvas.style.cursor = hovered ? "pointer" : "grab";
    updateTooltip();
  });

  canvas.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    const node = dragging;
    dragging = null;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!dragMoved) {
      if (node.type === "note" && onOpenNote) onOpenNote(node.id);
      if (node.type === "tag" && onFilterTag) onFilterTag(node.id);
    }
  });

  canvas.addEventListener("pointerleave", () => {
    if (!dragging) {
      hovered = null;
      tooltip.hidden = true;
    }
  });

  const resizeObs = new ResizeObserver(() => {
    if (!active) return;
    resize();
    draw();
  });
  resizeObs.observe(canvas.parentElement);

  return {
    start(notes) {
      active = true;
      buildGraph(notes);
      cancelAnimationFrame(rafId);
      loop();
    },
    stop() {
      active = false;
      cancelAnimationFrame(rafId);
      tooltip.hidden = true;
    },
    update(notes) {
      if (!active) return;
      buildGraph(notes);
    },
    relayout() {
      relayout();
    },
    redraw() {
      if (active) draw();
    },
  };
}
