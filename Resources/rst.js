// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

/*
 * A self-contained reStructuredText -> HTML renderer (docutils/Sphinx flavoured).
 * Block parser builds a tree, inline markup is resolved at render time so that
 * forward references (targets, substitutions, footnotes) work.
 */
(function (root) {
  'use strict';

  const esc = (s) =>
    String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const normName = (s) => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
  const isBlank = (l) => l === undefined || /^\s*$/.test(l);
  const indentOf = (l) => /^ */.exec(l)[0].length;
  const unescapeRst = (s) => String(s).replace(/\\(\s)/g, '').replace(/\\(.)/g, '$1');

  function slug(s) {
    const r = String(s)
      .toLowerCase()
      .replace(/[^a-z0-9À-￿]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return r || 'section';
  }

  function dedent(lines) {
    let min = Infinity;
    for (const l of lines) if (!isBlank(l)) min = Math.min(min, indentOf(l));
    if (min === Infinity || min === 0) return lines.map((l) => (isBlank(l) ? '' : l));
    return lines.map((l) => (isBlank(l) ? '' : l.slice(min)));
  }

  function trimTrailingBlank(a) {
    while (a.length && isBlank(a[a.length - 1])) a.pop();
    return a;
  }

  function highlight(code, lang) {
    return root.HL ? root.HL.highlight(code, lang) : esc(code);
  }

  /* ------------------------------------------------------------------ */
  /* Block parsing                                                      */
  /* ------------------------------------------------------------------ */

  const ADORN = /^([!-\/:-@\[-`{-~])\1{2,}\s*$/;
  const BULLET = /^([-*+•‣⁃])( +|$)/;
  const ENUM = /^(\(?)(\d+|#|[a-zA-Z]|i{1,3}|iv|vi{0,3}|ix|x|I{1,3}|IV|VI{0,3}|IX|X)([.)])( +|$)/;
  const FIELD = /^:((?:[^:\\\s]|\\.)(?:[^:\\]|\\.)*?):( +|$)(.*)$/;
  const OPTION =
    /^((?:-[A-Za-z0-9]|--[A-Za-z0-9][\w-]*|\/[A-Za-z0-9])(?:[ =](?:<[^>]+>|[A-Za-z0-9_.-]+))?(?:, (?:-[A-Za-z0-9]|--[A-Za-z0-9][\w-]*|\/[A-Za-z0-9])(?:[ =](?:<[^>]+>|[A-Za-z0-9_.-]+))?)*)(?:( {2,}|\t)(.*))?$/;
  const GRID_BORDER = /^\+(?:[-=:]+\+)+\s*$/;
  const SIMPLE_BORDER = /^=+(?: +=+)+\s*$/;

  const ADMONITIONS = {
    note: 'Note', warning: 'Warning', tip: 'Tip', important: 'Important', caution: 'Caution',
    danger: 'Danger', attention: 'Attention', hint: 'Hint', error: 'Error', seealso: 'See also',
    todo: 'Todo',
  };

  function newState(opts) {
    return {
      targets: {}, anon: [], anonIdx: 0, subs: {}, footnotes: {}, autoDefs: [], autoRefIdx: 0,
      anchors: {}, sectionIds: {}, labelTitles: {}, headings: [], styles: [], usedIds: {},
      pending: [], defaultRole: 'title-reference', readFile: opts && opts.readFile, depth: 0,
      symbolIdx: 0,
    };
  }

  function uniqueId(S, base) {
    let id = base, n = 1;
    while (S.usedIds[id]) id = base + '-' + ++n;
    S.usedIds[id] = true;
    return id;
  }

  function parseBlocks(lines, S) {
    const out = [];
    const n = lines.length;
    let i = 0;
    const push = (node) => {
      if (S.pending.length) {
        node.ids = S.pending;
        S.pending = [];
      }
      out.push(node);
      return node;
    };

    // collect a run of lines that are blank or indented, starting at j
    const collectIndented = (j) => {
      const blk = [];
      while (j < n && (isBlank(lines[j]) || indentOf(lines[j]) > 0)) blk.push(lines[j++]);
      return { blk: trimTrailingBlank(blk), end: j };
    };

    while (i < n) {
      const line = lines[i];
      if (isBlank(line)) { i++; continue; }

      /* ---- block quote ---- */
      if (indentOf(line) > 0) {
        const { blk, end } = collectIndented(i);
        const children = parseBlocks(dedent(blk), S);
        let attribution = null;
        const last = children[children.length - 1];
        if (last && last.t === 'p' && /^(---?|—)\s+\S/.test(last.text)) {
          attribution = last.text.replace(/^(---?|—)\s+/, '');
          children.pop();
        }
        push({ t: 'quote', children, attribution });
        i = end;
        continue;
      }

      /* ---- explicit markup ---- */
      if (/^\.\.(\s|$)/.test(line)) {
        i = parseExplicit(lines, i, S, push);
        continue;
      }
      let m;
      if ((m = /^__ +(\S.*)$/.exec(line))) {
        S.anon.push(m[1].trim());
        i++;
        continue;
      }

      /* ---- sections / transitions ---- */
      if (ADORN.test(line)) {
        const ch = line[0];
        const next = lines[i + 1];
        const after = lines[i + 2];
        if (next !== undefined && !isBlank(next) && !ADORN.test(next) && after !== undefined &&
            ADORN.test(after) && after[0] === ch && after.trim().length >= 3) {
          addHeading(next.trim(), 'O' + ch, push, S);
          i += 3;
          continue;
        }
        if (isBlank(next) && line.trim().length >= 4) {
          push({ t: 'hr' });
          i++;
          continue;
        }
      } else if (!isBlank(lines[i + 1]) && lines[i + 1] !== undefined && ADORN.test(lines[i + 1]) &&
                 lines[i + 1].trim().length >= 3 && !/^\s*[|+]/.test(line) &&
                 (lines[i + 1].trim().length >= Math.min(line.trim().length, 4))) {
        addHeading(line.trim(), 'U' + lines[i + 1][0], push, S);
        i += 2;
        continue;
      }

      /* ---- bullet list ---- */
      if ((m = BULLET.exec(line))) {
        i = parseList(lines, i, S, push, 'ul', (l) => {
          const mm = BULLET.exec(l);
          return mm && mm[1] === m[1] ? mm : null;
        });
        continue;
      }

      /* ---- enumerated list ---- */
      if ((m = ENUM.exec(line)) && enumLooksValid(lines, i, m)) {
        const first = m;
        i = parseList(lines, i, S, push, 'ol', (l) => {
          const mm = ENUM.exec(l);
          return mm && mm[1] === first[1] && mm[3] === first[3] && enumKind(mm[2]) === enumKind(first[2]) ? mm : null;
        }, first);
        continue;
      }

      /* ---- field list ---- */
      if ((m = FIELD.exec(line))) {
        i = parseFields(lines, i, S, push);
        continue;
      }

      /* ---- option list ---- */
      if (/^(-|\/)/.test(line) && (m = OPTION.exec(line)) && m[2] !== undefined) {
        i = parseOptions(lines, i, S, push);
        continue;
      }

      /* ---- line block ---- */
      if (/^\|( |$)/.test(line)) {
        const ls = [];
        let j = i;
        while (j < n && !isBlank(lines[j]) && (/^\|( |$)/.test(lines[j]) || /^\s+\S/.test(lines[j]))) {
          if (/^\|( |$)/.test(lines[j])) ls.push(lines[j].slice(2));
          else ls[ls.length - 1] += ' ' + lines[j].trim();
          j++;
        }
        push({ t: 'lineblock', lines: ls });
        i = j;
        continue;
      }

      /* ---- doctest ---- */
      if (/^>>>( |$)/.test(line)) {
        const ls = [];
        let j = i;
        while (j < n && !isBlank(lines[j])) ls.push(lines[j++]);
        push({ t: 'pre', text: ls.join('\n'), lang: 'pycon', cls: 'doctest' });
        i = j;
        continue;
      }

      /* ---- tables ---- */
      if (GRID_BORDER.test(line)) {
        let j = i;
        const ls = [];
        while (j < n && /^[+|]/.test(lines[j])) ls.push(lines[j++].replace(/\s+$/, ''));
        const tbl = parseGridTable(ls, S);
        if (tbl) {
          push(tbl);
          i = j;
          continue;
        }
      }
      if (SIMPLE_BORDER.test(line)) {
        const r = parseSimpleTable(lines, i, S);
        if (r) {
          push(r.node);
          i = r.end;
          continue;
        }
      }

      /* ---- definition list ---- */
      if (i + 1 < n && !isBlank(lines[i + 1]) && indentOf(lines[i + 1]) > 0 && !/::$/.test(line)) {
        i = parseDefList(lines, i, S, push);
        continue;
      }

      /* ---- paragraph (+ literal block) ---- */
      {
        const ps = [];
        let j = i;
        while (j < n && !isBlank(lines[j])) ps.push(lines[j++]);
        let text = ps.join('\n').replace(/^\s+/, '');
        let literal = false;
        if (/(^|\s)::$/.test(text)) {
          literal = true;
          text = text.replace(/\s*::$/, '');
        } else if (/::$/.test(text)) {
          literal = true;
          text = text.slice(0, -1);
        }
        if (text.trim()) push({ t: 'p', text });
        i = j;
        if (literal) i = parseLiteralBlock(lines, i, push);
      }
    }
    return out;

    function parseLiteralBlock(lines, i, push) {
      while (i < n && isBlank(lines[i])) i++;
      if (i >= n) return i;
      if (indentOf(lines[i]) > 0) {
        const { blk, end } = collectIndented(i);
        push({ t: 'pre', text: dedent(blk).join('\n'), lang: S.highlightLang || '' });
        return end;
      }
      const q = lines[i][0];
      if (/[A-Za-z0-9\s]/.test(q)) return i;
      const ls = [];
      let j = i;
      while (j < n && !isBlank(lines[j]) && lines[j][0] === q) ls.push(lines[j++]);
      push({ t: 'pre', text: ls.join('\n'), lang: '' });
      return j;
    }
  }

  function enumKind(tok) {
    if (/^(\d+|#)$/.test(tok)) return 'd';
    if (tok.length > 1) return /[a-z]/.test(tok) ? 'i' : 'I';
    return /[a-z]/.test(tok) ? 'a' : 'A';
  }

  function enumLooksValid(lines, i, m) {
    const tok = m[2];
    if (/^(\d+|#)$/.test(tok)) return true;
    // letters / roman numerals: only if the item looks like a list item
    const next = lines[i + 1];
    if (isBlank(next)) return true;
    if (indentOf(next) > 0) return true;
    const mm = ENUM.exec(next);
    return !!(mm && mm[1] === m[1] && mm[3] === m[3]);
  }

  function addHeading(text, style, push, S) {
    let level = S.styles.indexOf(style);
    if (level < 0) {
      S.styles.push(style);
      level = S.styles.length - 1;
    }
    level += 1;
    const plain = text.replace(/[*`|]|\\/g, '');
    const key = normName(plain);
    const id = uniqueId(S, slug(plain));
    if (!S.sectionIds[key]) S.sectionIds[key] = id;
    const node = push({ t: 'heading', level: Math.min(level, 6), text, id });
    if (node.ids) node.ids.forEach((a) => (S.labelTitles[a] = text));
    S.headings.push({ level, text, id });
  }

  /* ---- lists ---- */

  function parseList(lines, i, S, push, kind, matcher, firstEnum) {
    const items = [];
    const n = lines.length;
    let startNumber = 1, olType = null;
    if (kind === 'ol') {
      const tok = firstEnum[2];
      if (/^\d+$/.test(tok)) startNumber = parseInt(tok, 10);
      else if (tok === '#') startNumber = 1;
      else {
        const nextTok = (() => {
          for (let k = i + 1; k < n; k++) {
            const mm = ENUM.exec(lines[k]);
            if (mm) return mm[2];
            if (indentOf(lines[k]) === 0 && !isBlank(lines[k])) break;
          }
          return null;
        })();
        const romanLower = /^(i{1,3}|iv|vi{0,3}|ix|x)$/, romanUpper = /^(I{1,3}|IV|VI{0,3}|IX|X)$/;
        if (tok.length > 1 || (nextTok && tok.length === 1 && /^[iI]$/.test(tok) && nextTok.length > 1)) {
          olType = romanLower.test(tok) ? 'i' : 'I';
          startNumber = romanToInt(tok);
        } else if (/[a-z]/.test(tok)) {
          olType = 'a';
          startNumber = tok.charCodeAt(0) - 96;
        } else {
          olType = 'A';
          startNumber = tok.charCodeAt(0) - 64;
        }
      }
    }
    let line = lines[i];
    for (;;) {
      const m = matcher(line);
      if (!m) break;
      const offset = m[0].length;
      const first = line.slice(offset);
      let j = i + 1;
      const rest = [];
      while (j < n && (isBlank(lines[j]) || indentOf(lines[j]) > 0)) rest.push(lines[j++]);
      trimTrailingBlank(rest);
      const body = first === '' ? dedent(rest) : [first].concat(dedentTo(rest, offset));
      items.push(parseBlocks(body, S));
      // advance over trailing blanks to see if next item follows
      let k = i + 1 + rest.length;
      while (k < n && isBlank(lines[k])) k++;
      if (k < n && matcher(lines[k])) {
        i = k;
        line = lines[k];
        continue;
      }
      i = i + 1 + rest.length;
      break;
    }
    push({ t: kind, items, start: startNumber, olType });
    return i;
  }

  function dedentTo(rest, offset) {
    // dedent continuation lines by their common indent (at most `offset`)
    let min = Infinity;
    for (const l of rest) if (!isBlank(l)) min = Math.min(min, indentOf(l));
    if (min === Infinity) return rest.map(() => '');
    const cut = Math.min(min, Math.max(offset, 1));
    return rest.map((l) => (isBlank(l) ? '' : l.slice(Math.min(cut, indentOf(l)))));
  }

  function romanToInt(s) {
    const map = { i: 1, v: 5, x: 10 };
    s = s.toLowerCase();
    let t = 0;
    for (let k = 0; k < s.length; k++) {
      const v = map[s[k]], nx = map[s[k + 1]] || 0;
      t += v < nx ? -v : v;
    }
    return t;
  }

  function parseFields(lines, i, S, push) {
    const n = lines.length;
    const items = [];
    for (;;) {
      const m = FIELD.exec(lines[i]);
      if (!m) break;
      let j = i + 1;
      const rest = [];
      while (j < n && (isBlank(lines[j]) || indentOf(lines[j]) > 0)) rest.push(lines[j++]);
      trimTrailingBlank(rest);
      const body = [m[3]].concat(dedent(rest));
      items.push({ name: m[1], children: parseBlocks(body, S) });
      let k = j;
      while (k < n && isBlank(lines[k])) k++;
      if (k < n && FIELD.test(lines[k]) && indentOf(lines[k]) === 0) {
        i = k;
        continue;
      }
      i = i + 1 + rest.length;
      break;
    }
    push({ t: 'fields', items });
    return i;
  }

  function parseOptions(lines, i, S, push) {
    const n = lines.length;
    const items = [];
    for (;;) {
      const m = OPTION.exec(lines[i]);
      if (!m || m[2] === undefined) break;
      let j = i + 1;
      const rest = [];
      while (j < n && !isBlank(lines[j]) && indentOf(lines[j]) > 0) rest.push(lines[j++]);
      const body = [m[3]].concat(dedent(rest));
      items.push({ opts: m[1], children: parseBlocks(body, S) });
      let k = j;
      while (k < n && isBlank(lines[k])) k++;
      const mm = k < n ? OPTION.exec(lines[k]) : null;
      if (mm && mm[2] !== undefined && /^(-|\/)/.test(lines[k])) {
        i = k;
        continue;
      }
      i = j;
      break;
    }
    push({ t: 'options', items });
    return i;
  }

  function parseDefList(lines, i, S, push) {
    const n = lines.length;
    const items = [];
    for (;;) {
      const term = lines[i];
      let j = i + 1;
      const rest = [];
      while (j < n && (isBlank(lines[j]) || indentOf(lines[j]) > 0)) rest.push(lines[j++]);
      trimTrailingBlank(rest);
      const parts = term.trim().split(/ +: +/);
      items.push({ term: parts[0], classifiers: parts.slice(1), children: parseBlocks(dedent(rest), S) });
      let k = i + 1 + rest.length;
      while (k < n && isBlank(lines[k])) k++;
      if (k + 1 < n && indentOf(lines[k]) === 0 && !isBlank(lines[k + 1]) && indentOf(lines[k + 1]) > 0 &&
          !/^\.\.(\s|$)/.test(lines[k]) && !BULLET.test(lines[k]) && !FIELD.test(lines[k]) &&
          !ADORN.test(lines[k])) {
        i = k;
        continue;
      }
      i = i + 1 + rest.length;
      break;
    }
    push({ t: 'dl', items });
    return i;
  }

  /* ---- tables ---- */

  function parseGridTable(rows, S) {
    const h = rows.length;
    const w = Math.max.apply(null, rows.map((r) => r.length));
    const g = rows.map((r) => r.padEnd(w, ' ').split(''));
    if (g[0][0] !== '+') return null;
    const isH = (ch) => ch === '-' || ch === '=' || ch === '+' || ch === ':';
    const isV = (ch) => ch === '|' || ch === '+';
    const cells = [];
    const seen = new Set();
    const queue = [[0, 0]];
    let headerRow = -1;
    while (queue.length) {
      const [r, c] = queue.shift();
      const key = r + ',' + c;
      if (seen.has(key)) continue;
      seen.add(key);
      if (r >= h || c >= w || g[r][c] !== '+') continue;
      let found = null;
      for (let c2 = c + 1; c2 < w && !found; c2++) {
        if (!isH(g[r][c2])) break;
        if (g[r][c2] !== '+') continue;
        for (let r2 = r + 1; r2 < h; r2++) {
          if (!isV(g[r2][c2])) break;
          if (g[r2][c2] !== '+') continue;
          let ok = g[r2][c] === '+';
          for (let rr = r; ok && rr <= r2; rr++) if (!isV(g[rr][c])) ok = false;
          for (let cc = c; ok && cc <= c2; cc++) if (!isH(g[r2][cc])) ok = false;
          if (ok) { found = [r2, c2]; break; }
        }
      }
      if (!found) continue; // corner on the right/bottom edge: no cell starts here
      const [r2, c2] = found;
      cells.push({ r, c, r2, c2 });
      if (headerRow < 0 && g[r2].slice(c, c2 + 1).includes('=')) headerRow = r2;
      queue.push([r, c2], [r2, c]);
    }
    if (!cells.length) return null;
    const rk = [...new Set(cells.flatMap((x) => [x.r, x.r2]))].sort((a, b) => a - b);
    const ck = [...new Set(cells.flatMap((x) => [x.c, x.c2]))].sort((a, b) => a - b);
    const head = [], body = [];
    const byRow = new Map();
    cells.sort((a, b) => a.r - b.r || a.c - b.c);
    for (const cell of cells) {
      const lines = [];
      for (let rr = cell.r + 1; rr < cell.r2; rr++) lines.push(g[rr].slice(cell.c + 1, cell.c2).join('').replace(/\s+$/, ''));
      const entry = {
        children: parseBlocks(dedent(lines), S),
        rowspan: rk.indexOf(cell.r2) - rk.indexOf(cell.r),
        colspan: ck.indexOf(cell.c2) - ck.indexOf(cell.c),
      };
      const isHead = headerRow >= 0 && cell.r2 <= headerRow;
      const bucket = isHead ? head : body;
      const k = (isHead ? 'h' : 'b') + cell.r;
      if (!byRow.has(k)) { byRow.set(k, []); bucket.push(byRow.get(k)); }
      byRow.get(k).push(entry);
    }
    return { t: 'table', head, body };
  }

  function parseSimpleTable(lines, i, S) {
    const n = lines.length;
    const border = lines[i];
    const cols = [];
    const re = /=+/g;
    let m;
    while ((m = re.exec(border))) cols.push([m.index, m.index + m[0].length]);
    let j = i + 1;
    const borders = [i];
    while (j < n) {
      if (SIMPLE_BORDER.test(lines[j]) && lines[j].trim().length >= border.trim().length - 2) {
        borders.push(j);
        if (j + 1 >= n || isBlank(lines[j + 1])) { j++; break; }
      } else if (isBlank(lines[j]) && borders.length >= 2 && SIMPLE_BORDER.test(lines[j - 1])) {
        break;
      }
      j++;
    }
    if (borders.length < 2) return null;
    const last = borders[borders.length - 1];
    const end = last + 1;
    const parseRows = (from, to) => {
      const rows = [];
      for (let k = from; k < to; k++) {
        const l = lines[k];
        if (isBlank(l) || /^[- ]+$/.test(l)) continue;
        const cellsText = cols.map((cc, idx) => {
          const e = idx === cols.length - 1 ? l.length : cols[idx + 1][0];
          return l.slice(cc[0], e).replace(/\s+$/, '');
        });
        if (rows.length && cellsText[0].trim() === '' && cellsText.some((x) => x.trim())) {
          // continuation line
          const prev = rows[rows.length - 1];
          cellsText.forEach((x, idx) => (prev[idx] += '\n' + x));
        } else rows.push(cellsText);
      }
      return rows.map((r) =>
        r.map((txt) => ({ children: parseBlocks(dedent(txt.split('\n')), S), rowspan: 1, colspan: 1 }))
      );
    };
    let head = [], body = [];
    if (borders.length >= 3) {
      head = parseRows(borders[0] + 1, borders[1]);
      body = parseRows(borders[1] + 1, last);
    } else body = parseRows(borders[0] + 1, last);
    return { node: { t: 'table', head, body }, end };
  }

  /* ---- explicit markup ---- */

  function parseExplicit(lines, i, S, push) {
    const n = lines.length;
    const first = lines[i].replace(/^\.\.\s*/, '');
    let j = i + 1;
    const rest = [];
    while (j < n && (isBlank(lines[j]) || indentOf(lines[j]) > 0)) rest.push(lines[j++]);
    trimTrailingBlank(rest);
    const end = j;
    let m;

    // hyperlink target
    if ((m = /^_(?:`((?:[^`\\]|\\.)+)`|((?:[^:\\]|\\.)*?)):(?:\s+(.*))?$/.exec(first)) || (m = /^(__):(?:\s+(.*))?$/.exec(first))) {
      if (m[1] === '__') {
        const url = ((m[2] || '') + rest.map((x) => x.trim()).join('')).trim();
        if (url) S.anon.push(url);
        return end;
      }
      const name = unescapeRst(m[1] || m[2]);
      const url = ((m[3] || '') + rest.map((x) => x.trim()).join('')).trim();
      const key = normName(name);
      if (!url) {
        const id = slug(name);
        S.anchors[key] = id;
        S.pending.push(id);
      } else {
        const a = /^`?([^`]+?)`?_$/.exec(url);
        S.targets[key] = a && !/^\w+:\/\//.test(url) ? { alias: normName(a[1]) } : { url: url.replace(/\s+/g, '') };
      }
      return end;
    }

    // footnote / citation
    if ((m = /^\[([^\]]+)\]\s+(.*)$/.exec(first)) || (m = /^\[([^\]]+)\]$/.exec(first))) {
      const label = m[1];
      const body = [m[2] || ''].concat(dedent(rest));
      let key, display;
      if (/^\d+$/.test(label)) { key = 'n' + label; display = label; }
      else if (label === '#') { key = 'auto' + (S.autoDefs.length + 1); display = nextAutoNum(S); S.autoDefs.push(key); }
      else if (label === '*') { key = 'sym' + (++S.symbolIdx); display = ['*', '†', '‡', '§', '¶', '#', '♠', '♥', '♦', '♣'][(S.symbolIdx - 1) % 10]; }
      else if (label[0] === '#') { key = '#' + label.slice(1); display = nextAutoNum(S); S.autoDefs.push(key); }
      else { key = 'cit:' + label; display = '[' + label + ']'; }
      const id = 'fn-' + slug(key);
      S.footnotes[key] = { id, display };
      push({ t: 'footnote', id, display, children: parseBlocks(body, S) });
      return end;
    }

    // substitution definition
    if ((m = /^\|([^|]+?)\|\s+([A-Za-z][\w+:.-]*)::\s*(.*)$/.exec(first))) {
      const name = normName(m[1]);
      const dname = m[2].toLowerCase();
      const d = splitDirective(m[3], rest);
      if (dname === 'replace') {
        S.subs[name] = { raw: [m[3]].concat(d.content).join(' ').trim() };
      } else if (dname === 'image') {
        S.subs[name] = { html: imageHtml(m[3].trim(), d.opts, true) };
      } else if (dname === 'unicode') {
        const txt = (m[3] + ' ' + d.content.join(' ')).replace(/\.\.\s.*$/, '');
        S.subs[name] = { html: esc(txt.split(/\s+/).filter(Boolean).map(uniChar).join('')) };
      } else if (dname === 'date') {
        S.subs[name] = { html: esc(new Date().toISOString().slice(0, 10)) };
      }
      return end;
    }

    // directive
    if ((m = /^([A-Za-z][\w+:.-]*)::(?:\s+(.*))?$/.exec(first))) {
      directive(m[1], (m[2] || '').trim(), rest, S, push);
      return end;
    }

    // otherwise: comment
    return end;
  }

  function nextAutoNum(S) {
    let k = (S.autoNum || 0) + 1;
    while (S.manualNums && S.manualNums.has(k)) k++;
    S.autoNum = k;
    return String(k);
  }

  function uniChar(tok) {
    let m;
    if ((m = /^(?:0x|[xX]|U\+|\\u|&#x)([0-9a-fA-F]+);?$/.exec(tok))) return String.fromCodePoint(parseInt(m[1], 16));
    if ((m = /^&#(\d+);?$/.exec(tok)) || (m = /^(\d+)$/.exec(tok))) return String.fromCodePoint(parseInt(m[1], 10));
    return tok;
  }

  function splitDirective(arg, rest) {
    const lines = dedent(rest);
    const opts = {};
    let idx = 0;
    const optRe = /^:([^:\s](?:[^:]*[^:\s])?):(?:\s+(.*)|$)/;
    while (idx < lines.length && optRe.test(lines[idx])) {
      const m = optRe.exec(lines[idx]);
      let val = m[2] || '';
      idx++;
      while (idx < lines.length && !isBlank(lines[idx]) && /^\s/.test(lines[idx])) val += ' ' + lines[idx++].trim();
      opts[m[1].toLowerCase()] = val.trim();
    }
    let hadBlank = false;
    let content = lines.slice(idx);
    while (content.length && isBlank(content[0])) { content.shift(); hadBlank = true; }
    return { opts, content, hadBlank, optCount: idx };
  }

  function bodyWithArg(arg, d) {
    // content of a directive whose first line text belongs to the body (admonitions)
    if (!arg) return d.content;
    return [arg].concat(d.content.length ? (d.hadBlank || d.optCount ? [''] : []).concat(d.content) : []);
  }

  function cssSize(v) {
    if (!v) return '';
    v = v.trim();
    return /^\d+(\.\d+)?$/.test(v) ? v + 'px' : v;
  }

  function imageHtml(src, opts, inline) {
    let style = '';
    if (opts.width) style += 'width:' + esc(cssSize(opts.width)) + ';';
    if (opts.height) style += 'height:' + esc(cssSize(opts.height)) + ';';
    if (opts.scale && !opts.width) style += 'width:' + esc(parseInt(opts.scale, 10)) + '%;';
    const cls = opts.align ? ' class="align-' + esc(opts.align) + '"' : '';
    const alt = opts.alt || src.split('/').pop();
    let h = '<img src="' + esc(src) + '" alt="' + esc(alt) + '"' + cls + (style ? ' style="' + style + '"' : '') + '>';
    if (opts.target) {
      const t = /^`?(.+?)`?_$/.exec(opts.target);
      h = '<a href="' + esc(t ? '#' + slug(t[1]) : opts.target) + '">' + h + '</a>';
    }
    return h;
  }

  function parseCSV(text, delim) {
    const rows = [];
    let row = [], cell = '', q = false;
    delim = delim || ',';
    for (let k = 0; k < text.length; k++) {
      const ch = text[k];
      if (q) {
        if (ch === '"') {
          if (text[k + 1] === '"') { cell += '"'; k++; } else q = false;
        } else cell += ch;
      } else if (ch === '"' && cell.trim() === '') { q = true; cell = ''; }
      else if (ch === delim) { row.push(cell.trim()); cell = ''; }
      else if (ch === '\n') { row.push(cell.trim()); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell.trim()); rows.push(row); }
    return rows.filter((r) => r.length && !(r.length === 1 && r[0] === ''));
  }

  function parseLineSpec(spec, total) {
    const set = new Set();
    spec.split(',').forEach((p) => {
      const m = /^\s*(\d*)\s*(?:-\s*(\d*))?\s*$/.exec(p);
      if (!m) return;
      const a = m[1] ? parseInt(m[1], 10) : 1;
      const b = p.includes('-') ? (m[2] ? parseInt(m[2], 10) : total) : a;
      for (let k = a; k <= b; k++) set.add(k);
    });
    return set;
  }

  function directive(rawName, arg, rest, S, push) {
    let name = rawName.toLowerCase();
    const d = splitDirective(arg, rest);
    const opts = d.opts;
    const plainName = name.replace(/^(py|std|rst|c|cpp|js|domain):/, '');

    if (ADMONITIONS[name]) {
      push({ t: 'admon', cls: name, title: ADMONITIONS[name], children: parseBlocks(bodyWithArg(arg, d), S), extra: opts.class });
      return;
    }
    switch (name) {
      case 'admonition':
        push({ t: 'admon', cls: 'generic', title: arg, titleIsInline: true, children: parseBlocks(d.content, S), extra: opts.class });
        return;
      case 'versionadded': case 'versionchanged': case 'deprecated': case 'versionremoved': {
        const label = { versionadded: 'New in version', versionchanged: 'Changed in version', deprecated: 'Deprecated since version', versionremoved: 'Removed in version' }[name];
        const verText = arg.split(/\s+/)[0];
        const trailing = arg.slice(verText.length).trim();
        const body = trailing ? [trailing].concat(d.content.length ? [''] : [], d.content) : d.content;
        push({ t: 'vers', cls: name, label: label + ' ' + verText + (body.length ? ':' : ''), children: parseBlocks(body, S) });
        return;
      }
      case 'image': push({ t: 'html', html: '<p class="image">' + imageHtml(arg, opts) + '</p>' }); return;
      case 'figure': {
        const kids = parseBlocks(d.content, S);
        push({ t: 'figure', img: imageHtml(arg, Object.assign({}, opts, { align: undefined })), align: opts.align, figwidth: opts.figwidth, caption: kids[0] && kids[0].t === 'p' ? kids[0] : null, legend: kids.slice(kids[0] && kids[0].t === 'p' ? 1 : 0) });
        return;
      }
      case 'code': case 'code-block': case 'sourcecode': case 'highlight': case 'literalinclude': case 'include': {
        if (name === 'highlight') { S.highlightLang = arg === 'none' ? '' : arg; return; }
        if (name === 'include' || name === 'literalinclude') return includeDirective(name, arg, opts, S, push);
        const lang = arg || opts.language || '';
        const text = d.content.join('\n').replace(/\s+$/, '');
        push({ t: 'pre', text: d.hadBlank || !d.optCount ? text : text, lang, caption: opts.caption, cls: 'code' });
        return;
      }
      case 'parsed-literal': push({ t: 'parsed', text: d.content.join('\n') }); return;
      case 'math': push({ t: 'math', text: [arg].concat(d.content).join('\n').trim() }); return;
      case 'rubric': push({ t: 'rubric', text: arg }); return;
      case 'centered': push({ t: 'centered', text: arg }); return;
      case 'topic': case 'sidebar':
        push({ t: 'topic', cls: name, title: arg, sub: opts.subtitle, children: parseBlocks(d.content, S) });
        return;
      case 'epigraph': case 'highlights': case 'pull-quote': case 'blockquote':
        push({ t: 'quote', cls: name, children: parseBlocks(bodyWithArg(arg, d), S) });
        return;
      case 'container': case 'only': case 'hlist': case 'tab': case 'tabs': case 'group-tab': case 'cssclass':
        push({ t: 'group', cls: name === 'container' ? arg : '', title: name === 'tab' || name === 'group-tab' ? arg : '', children: parseBlocks(d.content, S) });
        return;
      case 'contents': push({ t: 'toc', title: arg || 'Contents', depth: opts.depth ? parseInt(opts.depth, 10) : 99 }); return;
      case 'toctree': {
        const entries = d.content.filter((l) => !isBlank(l)).map((l) => l.trim());
        push({ t: 'toctree', caption: opts.caption, entries });
        return;
      }
      case 'glossary': push({ t: 'group', cls: 'glossary', children: parseBlocks(d.content, S) }); return;
      case 'csv-table': {
        const text = (opts.file ? '' : d.content.join('\n'));
        let rows = parseCSV(text, opts.delim === 'tab' ? '\t' : opts.delim === 'space' ? ' ' : opts.delim || ',');
        let head = [];
        if (opts.header) head = parseCSV(opts.header, opts.delim || ',');
        const hr = opts['header-rows'] ? parseInt(opts['header-rows'], 10) : 0;
        if (hr) { head = head.concat(rows.slice(0, hr)); rows = rows.slice(hr); }
        const mk = (r) => r.map((c) => ({ children: parseBlocks(c.split('\n'), S), rowspan: 1, colspan: 1 }));
        push({ t: 'table', caption: arg, head: head.map(mk), body: rows.map(mk), stub: opts['stub-columns'] ? parseInt(opts['stub-columns'], 10) : 0 });
        return;
      }
      case 'list-table': {
        const kids = parseBlocks(d.content, S);
        const list = kids.find((k) => k.t === 'ul');
        const rows = list ? list.items.map((it) => {
          const inner = it.find((k) => k.t === 'ul');
          return inner ? inner.items.map((c) => ({ children: c, rowspan: 1, colspan: 1 })) : [];
        }) : [];
        const hr = opts['header-rows'] ? parseInt(opts['header-rows'], 10) : 0;
        push({ t: 'table', caption: arg, head: rows.slice(0, hr), body: rows.slice(hr), stub: opts['stub-columns'] ? parseInt(opts['stub-columns'], 10) : 0 });
        return;
      }
      case 'table': {
        const kids = parseBlocks(d.content, S);
        const tb = kids.find((k) => k.t === 'table');
        if (tb) { tb.caption = arg; push(tb); }
        return;
      }
      case 'role': return;
      case 'default-role': S.defaultRole = arg || 'title-reference'; return;
      case 'raw': case 'meta': case 'title': case 'sectnum': case 'section-numbering': case 'header': case 'footer':
      case 'index': case 'target-notes': case 'class': case 'replace': case 'unicode': case 'date': case 'sectionauthor':
      case 'moduleauthor': case 'codeauthor': case 'tocdepth': case 'testsetup': case 'testcleanup':
        return;
      case 'rst-class': return;
      case 'productionlist':
        push({ t: 'pre', text: d.content.join('\n'), lang: '' });
        return;
      case 'doctest': case 'testcode': case 'testoutput': case 'sourcecode-block':
        push({ t: 'pre', text: d.content.join('\n'), lang: 'python' });
        return;
      default:
        break;
    }
    if (/^(py:|c:|cpp:|js:|rst:|std:)?(function|class|method|data|attribute|exception|module|currentmodule|classmethod|staticmethod|decorator|decoratormethod|type|member|macro|struct|enum|union|envvar|option|program|cmdoption|describe|object|directive|role|confval|event|opcode|cfunction|cmember|ctype|cvar|cmacro|default-domain|attr|var)$/.test(name)) {
      const isMod = /module$/.test(plainName);
      push({ t: 'sigblock', kind: plainName, sig: arg, hidden: /^(currentmodule|default-domain)$/.test(plainName), children: parseBlocks(d.content, S), module: isMod });
      return;
    }
    if (/^auto/.test(name)) {
      push({ t: 'sigblock', kind: name, sig: arg, auto: true, children: parseBlocks(d.content, S) });
      return;
    }
    // unknown directive: show its body, keep the directive name visible
    push({ t: 'unknown', name: rawName, arg, children: parseBlocks(bodyWithArg('', d), S) });
  }

  function includeDirective(name, path, opts, S, push) {
    if (!S.readFile || S.depth > 3) {
      push({ t: 'unknown', name, arg: path, children: [] });
      return;
    }
    let text = null;
    try { text = S.readFile(path); } catch (e) { text = null; }
    if (text === null || text === undefined) {
      push({ t: 'unknown', name, arg: path + ' (not found)', children: [] });
      return;
    }
    let lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    if (opts['start-line']) lines = lines.slice(parseInt(opts['start-line'], 10));
    if (opts['end-line']) lines = lines.slice(0, parseInt(opts['end-line'], 10));
    if (opts.lines) {
      const sel = parseLineSpec(opts.lines, lines.length);
      lines = lines.filter((_, k) => sel.has(k + 1));
    }
    let joined = lines.join('\n');
    if (opts['start-after']) { const k = joined.indexOf(opts['start-after']); if (k >= 0) joined = joined.slice(k + opts['start-after'].length); }
    if (opts['end-before']) { const k = joined.indexOf(opts['end-before']); if (k >= 0) joined = joined.slice(0, k); }
    if (name === 'literalinclude' || opts.literal !== undefined || opts.code !== undefined) {
      push({ t: 'pre', text: joined.replace(/\s+$/, ''), lang: opts.language || opts.code || (name === 'literalinclude' ? path.split('.').pop() : ''), caption: opts.caption, cls: 'code' });
      return;
    }
    S.depth++;
    const kids = parseBlocks(expandTabs(joined).split('\n'), S);
    S.depth--;
    push({ t: 'group', cls: 'include', children: kids });
  }

  /* ------------------------------------------------------------------ */
  /* Inline markup                                                      */
  /* ------------------------------------------------------------------ */

  const START_PREV = /[\s'"(\[{<\-\/:‘“«’]/;
  const END_NEXT = /[\s\-.,:;!?\\\/'")\]}>’”»]/;

  function endOk(t, j) { return j >= t.length || END_NEXT.test(t[j]); }
  function startOk(t, i) { return i === 0 || START_PREV.test(t[i - 1]); }

  function findEnd(t, from, mk) {
    let j = from;
    while ((j = t.indexOf(mk, j)) !== -1) {
      if (j > from && !/\s/.test(t[j - 1]) && t[j - 1] !== '\\' && endOk(t, j + mk.length) &&
          !(mk === '*' && t[j + 1] === '*')) return j;
      j++;
    }
    return -1;
  }

  function findBacktickEnd(t, from) {
    let j = from;
    while ((j = t.indexOf('`', j)) !== -1) {
      if (j > from && t[j - 1] !== '\\' && !/\s/.test(t[j - 1])) return j;
      if (j === from) return j; // empty
      j++;
    }
    return -1;
  }

  function resolveRef(S, name) {
    const k = normName(unescapeRst(name));
    let t = S.targets[k];
    let guard = 0;
    while (t && t.alias && guard++ < 6) t = S.targets[t.alias];
    if (t && t.url) return t.url;
    if (S.anchors[k]) return '#' + S.anchors[k];
    if (S.sectionIds[k]) return '#' + S.sectionIds[k];
    return null;
  }

  function linkHtml(href, textHtml) {
    return '<a href="' + esc(href) + '">' + textHtml + '</a>';
  }

  function inline(text, S) {
    let out = '';
    let i = 0;
    const n = text.length;
    while (i < n) {
      const c = text[i];
      if (c === '\\') {
        if (i + 1 < n) {
          if (/\s/.test(text[i + 1])) { i += 2; continue; }
          out += esc(text[i + 1]);
          i += 2;
          continue;
        }
        i++;
        continue;
      }
      const ok = startOk(text, i);
      if (c === '`' && ok && text[i + 1] === '`') {
        const e = findEnd(text, i + 2, '``');
        if (e > 0 && text.slice(i + 2, e).length) {
          out += '<code class="literal">' + esc(text.slice(i + 2, e)) + '</code>';
          i = e + 2;
          continue;
        }
      }
      if (c === '*' && ok && text[i + 1] === '*' && i + 2 < n && !/\s/.test(text[i + 2])) {
        const e = findEnd(text, i + 2, '**');
        if (e > 0) {
          out += '<strong>' + inline(text.slice(i + 2, e), S) + '</strong>';
          i = e + 2;
          continue;
        }
      }
      if (c === '*' && ok && text[i + 1] !== '*' && i + 1 < n && !/\s/.test(text[i + 1])) {
        const e = findEnd(text, i + 1, '*');
        if (e > 0) {
          out += '<em>' + inline(text.slice(i + 1, e), S) + '</em>';
          i = e + 1;
          continue;
        }
      }
      if (c === '_' && ok && text[i + 1] === '`') {
        const e = findBacktickEnd(text, i + 2);
        if (e > 0 && endOk(text, e + 1)) {
          const nm = text.slice(i + 2, e);
          const id = slug(nm);
          S.anchors[normName(nm)] = S.anchors[normName(nm)] || id;
          out += '<span id="' + esc(id) + '" class="inline-target">' + esc(unescapeRst(nm)) + '</span>';
          i = e + 1;
          continue;
        }
      }
      if (c === ':' && ok) {
        const m = /^:([A-Za-z][\w.+:-]*[\w]|[A-Za-z]):`/.exec(text.slice(i, i + 80));
        if (m) {
          const st = i + m[0].length;
          const e = findBacktickEnd(text, st);
          if (e > 0 && endOk(text, e + 1)) {
            out += roleHtml(m[1], text.slice(st, e), S);
            i = e + 1;
            continue;
          }
        }
      }
      if (c === '`' && ok && text[i + 1] !== '`') {
        const e = findBacktickEnd(text, i + 1);
        if (e > 0) {
          const content = text.slice(i + 1, e);
          const after = text.slice(e + 1, e + 80);
          let m;
          if (after.startsWith('__') && endOk(text, e + 3)) {
            out += refHtml(content, true, S);
            i = e + 3;
            continue;
          }
          if (after.startsWith('_') && endOk(text, e + 2)) {
            out += refHtml(content, false, S);
            i = e + 2;
            continue;
          }
          if ((m = /^:([A-Za-z][\w.+:-]*[\w]|[A-Za-z]):/.exec(after)) && endOk(text, e + 1 + m[0].length)) {
            out += roleHtml(m[1], content, S);
            i = e + 1 + m[0].length;
            continue;
          }
          if (endOk(text, e + 1)) {
            out += roleHtml(S.defaultRole, content, S);
            i = e + 1;
            continue;
          }
        }
      }
      if (c === '|' && ok) {
        const m = /^\|([^|\s](?:[^|]*[^|\s])?)\|(__?)?/.exec(text.slice(i, i + 200));
        if (m && endOk(text, i + m[0].length)) {
          const sub = S.subs[normName(m[1])];
          if (sub) {
            let h = sub.html !== undefined ? sub.html : inline(sub.raw, S);
            if (m[2]) {
              const href = m[2] === '__' ? nextAnon(S) : resolveRef(S, m[1]);
              if (href) h = linkHtml(href, h);
            }
            out += h;
            i += m[0].length;
            continue;
          }
        }
      }
      if (c === '[' && ok) {
        const m = /^\[(\d+|#[\w-]*|\*|[A-Za-z][\w.:+-]*)\]_/.exec(text.slice(i, i + 60));
        if (m && endOk(text, i + m[0].length)) {
          const h = footnoteRef(m[1], S);
          if (h) {
            out += h;
            i += m[0].length;
            continue;
          }
        }
      }
      if (ok && /[A-Za-z0-9]/.test(c)) {
        const rest = text.slice(i, i + 500);
        let m;
        if ((m = /^(?:https?|ftp|file|mailto|s?ftp|ssh|git):[^\s<>]*[^\s<>.,;:!?'")\]]|^(?:https?|ftp):\/\/[^\s<>]*/.exec(rest))) {
          let url = m[0];
          if (/\)$/.test(url) && !/\(/.test(url)) url = url.slice(0, -1);
          out += linkHtml(url, esc(url));
          i += url.length;
          continue;
        }
        if ((m = /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(rest))) {
          out += linkHtml('mailto:' + m[0], esc(m[0]));
          i += m[0].length;
          continue;
        }
        if ((m = /^([A-Za-z0-9](?:[A-Za-z0-9]|[-_.:+](?=[A-Za-z0-9]))*)(__?)(?![A-Za-z0-9_])/.exec(rest))) {
          const href = m[2] === '__' ? nextAnon(S) : resolveRef(S, m[1]);
          if (href) {
            out += linkHtml(href, esc(m[1]));
            i += m[0].length;
            continue;
          }
          if (m[2] === '__') {
            out += esc(m[1]);
            i += m[0].length;
            continue;
          }
        }
        // plain word: copy through to avoid re-testing inside words
        const w = /^[A-Za-z0-9]+/.exec(rest)[0];
        // keep a trailing "_"-joined word intact (snake_case)
        out += esc(w);
        i += w.length;
        continue;
      }
      out += esc(c);
      i++;
    }
    return out;
  }

  function nextAnon(S) {
    const u = S.anon[S.anonIdx++];
    return u === undefined ? null : u;
  }

  function refHtml(content, anon, S) {
    const emb = /^([\s\S]*?)\s*<([^<>]+)>$/.exec(content);
    let label = content, href = null;
    if (emb) {
      label = emb[1] || emb[2];
      const target = emb[2].replace(/\s+/g, '');
      const alias = /^(.+?)_$/.exec(target);
      href = alias && !/^\w+:\/\//.test(target) ? resolveRef(S, alias[1]) : target;
      if (anon) S.anonIdx++;
      else if (emb[1] && href && !alias) S.targets[normName(emb[1])] = S.targets[normName(emb[1])] || { url: href };
    } else href = anon ? nextAnon(S) : resolveRef(S, content);
    const body = inline(label, S);
    if (!href) href = '#' + slug(label);
    return linkHtml(href, body);
  }

  function footnoteRef(label, S) {
    let key;
    if (/^\d+$/.test(label)) key = 'n' + label;
    else if (label === '#') key = S.autoDefs[S.autoRefIdx++] || null;
    else if (label === '*') key = 'sym' + (++S.symRefIdx || (S.symRefIdx = 1));
    else if (label[0] === '#') key = '#' + label.slice(1);
    else key = 'cit:' + label;
    const fn = key && S.footnotes[key];
    if (!fn) return null;
    const isCit = key.startsWith('cit:');
    return '<a class="footnote-ref" href="#' + esc(fn.id) + '">' + (isCit ? esc(fn.display) : '<sup>' + esc(fn.display) + '</sup>') + '</a>';
  }

  function splitTarget(content) {
    const m = /^([\s\S]*?)\s*<([^<>]+)>$/.exec(content);
    return m ? { title: unescapeRst(m[1]), target: m[2].trim(), explicit: m[1].trim() !== '' } : { title: unescapeRst(content), target: null, explicit: false };
  }

  function roleHtml(role, content, S) {
    role = role.toLowerCase().replace(/^(py|std|c|cpp|js|rst|any|domain):/, '');
    const raw = unescapeRst(content);
    const st = splitTarget(content);
    switch (role) {
      case 'emphasis': return '<em>' + esc(raw) + '</em>';
      case 'strong': return '<strong>' + esc(raw) + '</strong>';
      case 'literal': case 'code': return '<code class="literal">' + esc(raw) + '</code>';
      case 'sub': case 'subscript': return '<sub>' + esc(raw) + '</sub>';
      case 'sup': case 'superscript': return '<sup>' + esc(raw) + '</sup>';
      case 'title-reference': case 'title': case 't': return '<cite>' + esc(raw) + '</cite>';
      case 'math': return '<span class="math">' + esc(raw) + '</span>';
      case 'kbd': return '<kbd>' + esc(raw) + '</kbd>';
      case 'guilabel': return '<span class="guilabel">' + esc(raw) + '</span>';
      case 'menuselection': return '<span class="menuselection">' + esc(raw.replace(/\s*-->\s*/g, ' ▸ ')) + '</span>';
      case 'abbr': {
        const m = /^(.*?)\s*\((.*)\)$/.exec(raw);
        return m ? '<abbr title="' + esc(m[2]) + '">' + esc(m[1]) + '</abbr>' : '<abbr>' + esc(raw) + '</abbr>';
      }
      case 'samp': return '<code class="samp">' + esc(raw).replace(/\{([^}]*)\}/g, '<em>$1</em>') + '</code>';
      case 'file': case 'command': case 'program': case 'envvar': case 'option': case 'mimetype': case 'makevar': case 'regexp': case 'manpage': case 'dfn':
        return '<code class="xref ' + esc(role) + '">' + esc(raw) + '</code>';
      case 'pep': { const nn = parseInt(raw, 10); return linkHtml('https://peps.python.org/pep-' + String(nn).padStart(4, '0') + '/', 'PEP ' + esc(raw)); }
      case 'rfc': return linkHtml('https://www.rfc-editor.org/rfc/rfc' + parseInt(raw, 10), 'RFC ' + esc(raw));
      case 'issue': case 'pr': case 'bpo': case 'ghissue': return '<span class="xref">#' + esc(raw) + '</span>';
      case 'term': return '<em class="term">' + esc(st.title) + '</em>';
      case 'index': return esc(st.title);
      case 'ref': case 'numref': {
        const target = st.target || raw;
        const k = normName(target);
        let href = S.anchors[k] ? '#' + S.anchors[k] : resolveRef(S, target) || '#' + slug(target);
        const title = st.explicit ? st.title : (S.labelTitles[slug(target)] || S.labelTitles[S.anchors[k]] || target);
        return '<a class="xref ref" href="' + esc(href) + '">' + esc(title) + '</a>';
      }
      case 'doc': case 'download': case 'any': {
        const target = st.target || raw;
        const title = st.explicit ? st.title : target.replace(/^.*\//, '');
        return '<span class="xref ' + esc(role) + '">' + esc(title) + '</span>';
      }
      default: break;
    }
    if (/^(func|function|meth|method|class|mod|module|attr|attribute|exc|exception|data|const|constant|obj|object|type|var|member|macro|struct|enum|decorator|cfunc|cdata|ctype|cmacro|cmember|envvar|keyword|token|cite|ghsa|cve)$/.test(role) || role === 'xref') {
      let txt = st.explicit ? st.title : (st.target || raw);
      if (!st.explicit) {
        if (txt[0] === '~') txt = txt.slice(1).split(/[.:]/).pop().replace(/^$/, txt);
        else if (txt[0] === '!' || txt[0] === '.') txt = txt.slice(1);
      }
      if (/^(func|function|meth|method)$/.test(role) && !/\(/.test(txt)) txt += '()';
      return '<code class="xref ' + esc(role) + '">' + esc(txt) + '</code>';
    }
    return '<span class="role role-' + esc(role.replace(/[^\w-]/g, '')) + '">' + esc(st.explicit ? st.title : raw) + '</span>';
  }

  /* ------------------------------------------------------------------ */
  /* Rendering                                                          */
  /* ------------------------------------------------------------------ */

  const anchorsHtml = (n) => (n.ids ? n.ids.map((a) => '<a id="' + esc(a) + '"></a>').join('') : '');

  function renderNodes(nodes, S) {
    return nodes.map((nd) => renderNode(nd, S)).join('\n');
  }

  function renderChildrenCompact(children, S) {
    if (children.length && children[0].t === 'p' && children.slice(1).every((c) => c.t === 'ul' || c.t === 'ol')) {
      return anchorsHtml(children[0]) + inline(children[0].text, S) + (children.length > 1 ? '\n' + renderNodes(children.slice(1), S) : '');
    }
    return '\n' + renderNodes(children, S) + '\n';
  }

  function cellHtml(cell, tag, S) {
    const attrs = (cell.colspan > 1 ? ' colspan="' + cell.colspan + '"' : '') + (cell.rowspan > 1 ? ' rowspan="' + cell.rowspan + '"' : '');
    let inner;
    if (cell.children.length === 1 && cell.children[0].t === 'p') inner = inline(cell.children[0].text, S);
    else inner = renderNodes(cell.children, S);
    return '<' + tag + attrs + '>' + inner + '</' + tag + '>';
  }

  function tocHtml(S, depth) {
    const hs = S.headings;
    const h1count = hs.filter((h) => h.level === 1).length;
    const base = h1count === 1 ? 2 : 1;
    const items = hs.filter((h) => h.level >= base && h.level - base < depth);
    if (!items.length) return '';
    let pos = 0;
    const build = (level) => {
      let html = '<ul>';
      while (pos < items.length && items[pos].level >= level) {
        if (items[pos].level > level) { html += build(level + 1); continue; }
        const h = items[pos++];
        html += '<li><a href="#' + esc(h.id) + '">' + inline(h.text, S) + '</a>';
        if (pos < items.length && items[pos].level > level) html += build(level + 1);
        html += '</li>';
      }
      return html + '</ul>';
    };
    return build(items[0].level);
  }

  function renderNode(nd, S) {
    const a = anchorsHtml(nd);
    switch (nd.t) {
      case 'p': return '<p>' + a + inline(nd.text, S) + '</p>';
      case 'heading': return '<h' + nd.level + ' id="' + esc(nd.id) + '">' + a + inline(nd.text, S) + '</h' + nd.level + '>';
      case 'hr': return '<hr>';
      case 'quote': {
        let h = '<blockquote' + (nd.cls ? ' class="' + esc(nd.cls) + '"' : '') + '>' + a + renderNodes(nd.children, S);
        if (nd.attribution) h += '<p class="attribution">— ' + inline(nd.attribution, S) + '</p>';
        return h + '</blockquote>';
      }
      case 'ul': return '<ul>' + a + nd.items.map((it) => '<li>' + renderChildrenCompact(it, S) + '</li>').join('') + '</ul>';
      case 'ol': {
        let attr = '';
        if (nd.olType) attr += ' type="' + nd.olType + '"';
        if (nd.start !== 1) attr += ' start="' + nd.start + '"';
        return '<ol' + attr + '>' + a + nd.items.map((it) => '<li>' + renderChildrenCompact(it, S) + '</li>').join('') + '</ol>';
      }
      case 'dl':
        return '<dl>' + a + nd.items.map((it) =>
          '<dt>' + inline(it.term, S) + it.classifiers.map((c) => ' <span class="classifier">' + inline(c, S) + '</span>').join('') + '</dt><dd>' + renderNodes(it.children, S) + '</dd>'
        ).join('') + '</dl>';
      case 'fields':
        return '<dl class="field-list">' + a + nd.items.map((it) =>
          '<dt>' + inline(it.name, S) + '</dt><dd>' + (it.children.length === 1 && it.children[0].t === 'p' ? inline(it.children[0].text, S) : renderNodes(it.children, S)) + '</dd>'
        ).join('') + '</dl>';
      case 'options':
        return '<table class="option-list">' + nd.items.map((it) =>
          '<tr><td class="option"><kbd>' + esc(it.opts).replace(/, /g, '</kbd>, <kbd>') + '</kbd></td><td>' + renderChildrenCompact(it.children, S).trim() + '</td></tr>'
        ).join('') + '</table>';
      case 'lineblock':
        return '<div class="line-block">' + a + nd.lines.map((l) => {
          const ind = /^ */.exec(l)[0].length;
          return '<div class="line"' + (ind ? ' style="margin-left:' + ind * 0.5 + 'em"' : '') + '>' + (l.trim() ? inline(l.trim(), S) : '&nbsp;') + '</div>';
        }).join('') + '</div>';
      case 'pre': {
        const cap = nd.caption ? '<div class="code-caption">' + esc(nd.caption) + '</div>' : '';
        const lang = (nd.lang || '').toLowerCase();
        return cap + '<pre class="' + esc(nd.cls || 'literal-block') + (lang ? ' lang-' + esc(lang.replace(/[^\w+#-]/g, '')) : '') + '">' + a + '<code>' + highlight(nd.text, lang) + '</code></pre>';
      }
      case 'parsed': return '<pre class="parsed-literal">' + inline(nd.text, S) + '</pre>';
      case 'math': return '<div class="math-block">' + esc(nd.text) + '</div>';
      case 'html': return nd.html;
      case 'table': {
        const stub = nd.stub || 0;
        const rowHtml = (r, head) => '<tr>' + r.map((c, k) => cellHtml(c, head || k < stub ? 'th' : 'td', S)).join('') + '</tr>';
        return '<table class="docutils">' + a + (nd.caption ? '<caption>' + inline(nd.caption, S) + '</caption>' : '') +
          (nd.head.length ? '<thead>' + nd.head.map((r) => rowHtml(r, true)).join('') + '</thead>' : '') +
          '<tbody>' + nd.body.map((r) => rowHtml(r, false)).join('') + '</tbody></table>';
      }
      case 'admon': {
        const title = nd.titleIsInline ? inline(nd.title, S) : esc(nd.title);
        return '<div class="admonition ' + esc(nd.cls) + (nd.extra ? ' ' + esc(nd.extra) : '') + '">' + a + '<p class="admonition-title">' + title + '</p>' + renderNodes(nd.children, S) + '</div>';
      }
      case 'vers': {
        const kids = nd.children.length === 1 && nd.children[0].t === 'p' ? inline(nd.children[0].text, S) : renderNodes(nd.children, S);
        return '<div class="versionmodified ' + esc(nd.cls) + '"><em>' + esc(nd.label) + '</em> ' + kids + '</div>';
      }
      case 'figure': {
        let cap = '';
        if (nd.caption) cap += '<figcaption><p>' + inline(nd.caption.text, S) + '</p>' + renderNodes(nd.legend, S) + '</figcaption>';
        return '<figure' + (nd.align ? ' class="align-' + esc(nd.align) + '"' : '') + (nd.figwidth ? ' style="max-width:' + esc(cssSize(nd.figwidth)) + '"' : '') + '>' + a + nd.img + cap + '</figure>';
      }
      case 'rubric': return '<p class="rubric">' + inline(nd.text, S) + '</p>';
      case 'centered': return '<p class="centered"><strong>' + inline(nd.text, S) + '</strong></p>';
      case 'topic':
        return '<div class="' + esc(nd.cls) + '">' + a + '<p class="topic-title">' + inline(nd.title, S) + '</p>' + (nd.sub ? '<p class="sidebar-subtitle">' + inline(nd.sub, S) + '</p>' : '') + renderNodes(nd.children, S) + '</div>';
      case 'group':
        return '<div class="' + esc(nd.cls || 'group') + '">' + a + (nd.title ? '<p class="tab-title">' + inline(nd.title, S) + '</p>' : '') + renderNodes(nd.children, S) + '</div>';
      case 'toc':
        return '<div class="contents topic">' + a + '<p class="topic-title">' + inline(nd.title, S) + '</p>' + tocHtml(S, nd.depth) + '</div>';
      case 'toctree':
        return '<div class="toctree">' + (nd.caption ? '<p class="caption">' + esc(nd.caption) + '</p>' : '') + '<ul>' +
          nd.entries.filter((e) => !/^:/.test(e)).map((e) => {
            const m = /^(.*?)\s*<([^<>]+)>$/.exec(e);
            return '<li><span class="xref doc">' + esc(m ? m[1] : e) + '</span></li>';
          }).join('') + '</ul></div>';
      case 'footnote':
        return '<div class="footnote" id="' + esc(nd.id) + '"><span class="label">' + (/^\[/.test(nd.display) ? esc(nd.display) : esc(nd.display) + '.') + '</span><div class="fn-body">' + renderNodes(nd.children, S) + '</div></div>';
      case 'sigblock': {
        if (nd.hidden) return '';
        const kindLabel = nd.kind.replace(/^auto/, '');
        const body = renderNodes(nd.children, S);
        const sig = nd.sig ? '<code class="sig-name">' + esc(nd.sig) + '</code>' : '';
        const tag = nd.auto ? '<span class="sig-kind">' + esc(nd.kind) + '</span> ' : '<em class="sig-kind">' + esc(kindLabel) + '</em> ';
        if (nd.module && !nd.children.length) return '<div class="desc-sig">' + a + tag + sig + '</div>';
        return '<dl class="desc"><dt class="sig">' + a + tag + sig + '</dt><dd>' + body + '</dd></dl>';
      }
      case 'unknown':
        return '<div class="directive-unknown">' + a + '<span class="directive-name">.. ' + esc(nd.name) + '::</span> ' + esc(nd.arg) + (nd.children.length ? renderNodes(nd.children, S) : '') + '</div>';
      default: return '';
    }
  }

  function expandTabs(s) {
    return s.replace(/^[^\n]*\t[^\n]*$/gm, (line) => {
      let out = '';
      for (const ch of line) out += ch === '\t' ? ' '.repeat(8 - (out.length % 8)) : ch;
      return out;
    });
  }

  function render(src, opts) {
    const S = newState(opts || {});
    src = String(src).replace(/^﻿/, '').replace(/\r\n?/g, '\n');
    src = expandTabs(src);
    // pre-register embedded hyperlinks so earlier `name`_ references resolve
    src.replace(/`([^`<]+?)\s*<([^<>`\s]+)>`_(?!_)/g, (m, name, url) => {
      if (!/_$/.test(url)) S.targets[normName(name)] = S.targets[normName(name)] || { url };
      return m;
    });
    S.manualNums = new Set();
    src.replace(/^\.\. \[(\d+)\]/gm, (m, d) => { S.manualNums.add(parseInt(d, 10)); return m; });
    const lines = src.split('\n').map((l) => l.replace(/\s+$/, ''));
    const nodes = parseBlocks(lines, S);
    // flush trailing anchors
    return renderNodes(nodes, S);
  }

  root.RST = { render };
})(typeof globalThis !== 'undefined' ? globalThis : this);
