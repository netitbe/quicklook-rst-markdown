// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

/* Entry point used from Swift (JavaScriptCore): renderDocument(kind, text) -> HTML body. */
(function (root) {
  'use strict';
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  /* ---------- sanitising: a preview must never run scripts or phone home via forms ---------- */
  function sanitize(html) {
    return html
      .replace(/<\s*(script|iframe|object|embed|form|link|meta|base|applet)\b[\s\S]*?(<\s*\/\s*\1\s*>|$)/gi, '')
      .replace(/<\s*(script|iframe|object|embed|form|link|meta|base|applet)\b[^>]*>/gi, '')
      .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/\s(href|src|xlink:href|action|formaction)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, ' $1="#"');
  }

  /* ---------- Markdown ---------- */
  function ghSlug(raw, used) {
    let base = String(raw).toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, '')
      .replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-') || 'section';
    let id = base, n = 0;
    while (used[id]) id = base + '-' + ++n;
    used[id] = true;
    return id;
  }

  const ALERTS = { NOTE: 'Note', TIP: 'Tip', IMPORTANT: 'Important', WARNING: 'Warning', CAUTION: 'Caution' };

  function frontMatter(text) {
    const m = /^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
    if (!m) return { html: '', text };
    const rows = [];
    let key = null;
    m[1].split('\n').forEach((line) => {
      const kv = /^([A-Za-z0-9_.-]+):\s*(.*)$/.exec(line);
      if (kv) { key = kv[1]; rows.push([key, kv[2]]); }
      else if (key && line.trim()) rows[rows.length - 1][1] += ' ' + line.trim().replace(/^-\s+/, '• ');
    });
    const html = rows.length
      ? '<table class="frontmatter">' + rows.map((r) => '<tr><th>' + esc(r[0]) + '</th><td>' + esc(r[1].replace(/^["']|["']$/g, '')) + '</td></tr>').join('') + '</table>'
      : '';
    return { html, text: text.slice(m[0].length) };
  }

  function footnotes(text) {
    const defs = [];
    const out = text.replace(/^\[\^([^\]\s]+)\]:[ \t]*([^\n]*(?:\n(?:[ \t]+[^\n]*|[ \t]*(?=\n[ \t]+\S)))*)/gm, (m, id, body) => {
      defs.push({ id, body: body.replace(/\n[ \t]{1,4}/g, '\n').trim() });
      return '';
    });
    if (!defs.length) return { text, html: '' };
    let n = 0;
    const order = {};
    const fenced = out.split(/(^(?:```|~~~)[\s\S]*?^(?:```|~~~)[^\n]*$)/m);
    const processed = fenced.map((seg, idx) => idx % 2 ? seg : seg.replace(/\[\^([^\]\s]+)\]/g, (m, id) => {
      const d = defs.find((x) => x.id === id);
      if (!d) return m;
      if (!order[id]) order[id] = ++n;
      return '<sup class="footnote-ref"><a href="#fn-' + esc(id) + '" id="fnref-' + esc(id) + '">' + order[id] + '</a></sup>';
    })).join('');
    const used = defs.filter((d) => order[d.id]).sort((a, b) => order[a.id] - order[b.id]);
    const html = '<section class="footnotes"><hr><ol>' + used.map((d) =>
      '<li id="fn-' + esc(d.id) + '">' + root.marked.parseInline(d.body) + ' <a class="backref" href="#fnref-' + esc(d.id) + '">↩</a></li>').join('') + '</ol></section>';
    return { text: processed, html };
  }

  let markedReady = false;
  function setupMarked() {
    if (markedReady) return;
    markedReady = true;
    root.marked.use({
      gfm: true,
      breaks: false,
      renderer: {
        code(code, info) {
          const lang = (info || '').match(/^\S*/)[0];
          const l = lang.toLowerCase();
          return '<pre class="code' + (l ? ' lang-' + esc(l) : '') + '"><code>' + root.HL.highlight(code, l) + '</code></pre>\n';
        },
        heading(text, level, raw) {
          const id = ghSlug(raw, root.__used || (root.__used = {}));
          return '<h' + level + ' id="' + esc(id) + '">' + text + '</h' + level + '>\n';
        },
        blockquote(quote) {
          const m = /^\s*<p>\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*(?:<br\s*\/?>)?\s*/i.exec(quote);
          if (m) {
            const kind = m[1].toUpperCase();
            return '<div class="admonition ' + kind.toLowerCase() + '"><p class="admonition-title">' + ALERTS[kind] + '</p><p>' + quote.slice(m[0].length) + '</div>\n';
          }
          return '<blockquote>\n' + quote + '</blockquote>\n';
        },
      },
    });
  }

  function renderMarkdown(text) {
    setupMarked();
    root.__used = {};
    text = String(text).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    const fm = frontMatter(text);
    const fn = footnotes(fm.text);
    let html = root.marked.parse(fn.text);
    return sanitize(fm.html + html + fn.html);
  }

  root.renderDocument = function (kind, text, readFile) {
    if (kind === 'rst') return root.RST.render(text, { readFile: readFile || null });
    return renderMarkdown(text);
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
