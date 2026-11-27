// SPDX-License-Identifier: GPL-2.0-only
// Copyright (C) 2026 Netitbe
// Copyright (C) 2026 Laurent Lasudry <laurent@netitbe.be>

/* Tiny dependency-free syntax highlighter used for fenced / literal code blocks. */
(function (root) {
  'use strict';

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  const W = (s) => new Set(s.split(/\s+/).filter(Boolean));
  const span = (c, t) => '<span class="tok-' + c + '">' + esc(t) + '</span>';

  const LANGS = {};
  function def(names, cfg) {
    names.split(' ').forEach((n) => (LANGS[n] = cfg));
  }

  const CLIKE_KW =
    'auto break case catch char class const constexpr continue default delete do double else enum explicit export extern final finally float for friend goto if inline int long mutable namespace new noexcept nullptr operator override private protected public register return short signed sizeof static struct switch template this throw try typedef typename union unsigned using virtual void volatile while abstract assert boolean byte extends implements import instanceof interface native package strictfp super synchronized throws transient var val fun object when is in as null true false';

  def('python py python3 pycon', {
    kw: W('and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case print'),
    lit: W('None True False self cls'),
    line: ['#'],
    str: ['"""', "'''", '"', "'"],
    deco: true,
  });
  def('js javascript jsx mjs cjs ts typescript tsx node', {
    kw: W('async await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch throw try typeof var void while with yield interface type enum implements public private protected readonly abstract declare namespace as is keyof'),
    lit: W('null true false undefined this NaN Infinity'),
    line: ['//'], block: true, str: ['"', "'", '`'],
  });
  def('c h cpp c++ cc hh hpp cxx objc objective-c java kotlin kt scala groovy cs csharp c# dart', {
    kw: W(CLIKE_KW),
    lit: W('NULL true false null nullptr this'),
    line: ['//'], block: true, str: ['"', "'"], pre: true,
  });
  def('go golang', {
    kw: W('break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var'),
    lit: W('nil true false iota'), line: ['//'], block: true, str: ['"', '`', "'"],
  });
  def('rust rs', {
    kw: W('as async await break const continue crate dyn else enum extern fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait type unsafe use where while'),
    lit: W('true false None Some Ok Err'), line: ['//'], block: true, str: ['"', "'"],
  });
  def('swift', {
    kw: W('associatedtype class deinit enum extension fileprivate func import init inout internal let open operator private protocol public rethrows static struct subscript typealias var break case continue default defer do else fallthrough for guard if in repeat return switch where while as catch throw throws try async await actor some any'),
    lit: W('nil true false self Self super'), line: ['//'], block: true, str: ['"""', '"'],
  });
  def('php', {
    kw: W('abstract and array as break case catch class clone const continue declare default do echo else elseif empty extends final finally for foreach function global if implements include instanceof interface isset list namespace new or print private protected public require return static switch throw trait try unset use var while yield'),
    lit: W('null true false NULL TRUE FALSE'), line: ['//', '#'], block: true, str: ['"', "'"], dollar: true,
  });
  def('ruby rb', {
    kw: W('alias and begin break case class def defined do else elsif end ensure for if in module next not or redo rescue retry return self super then undef unless until when while yield require include'),
    lit: W('nil true false self'), line: ['#'], str: ['"', "'"],
  });
  def('perl pl', {
    kw: W('my our local sub if elsif else unless while until for foreach return use no package require last next redo and or not eq ne lt gt le ge print'),
    lit: W('undef'), line: ['#'], str: ['"', "'"], dollar: true,
  });
  def('lua', {
    kw: W('and break do else elseif end for function goto if in local not or repeat return then until while'),
    lit: W('nil true false'), line: ['--'], str: ['"', "'"],
  });
  def('sh bash zsh shell console shell-session fish', {
    kw: W('if then else elif fi for while until do done case esac in function select time return exit break continue export local readonly declare set unset source alias cd echo printf test sudo'),
    lit: W(''), line: ['#'], str: ['"', "'", '`'], dollar: true,
  });
  def('sql mysql postgresql pgsql sqlite', {
    kw: W('select from where and or not insert into values update set delete create table alter drop index view join inner outer left right full on as group by order having limit offset union all distinct case when then else end null is in like between exists primary key foreign references default unique check constraint begin commit rollback'),
    lit: W('null true false'), line: ['--'], block: true, str: ["'", '"'], ci: true,
  });
  def('toml ini cfg conf properties', {
    kw: W(''), lit: W('true false'), line: ['#', ';'], str: ['"""', "'''", '"', "'"],
    extra: [['k', '^\\[[^\\]\\n]+\\]']], key: true,
  });
  def('css scss less', {
    kw: W('important'), lit: W(''), line: ['//'], block: true, str: ['"', "'"], css: true,
  });
  def('dockerfile docker', {
    kw: W('from run cmd label maintainer expose env add copy entrypoint volume user workdir arg onbuild stopsignal healthcheck shell as'),
    lit: W(''), line: ['#'], str: ['"', "'"], ci: true,
  });
  def('makefile make', {
    kw: W('ifeq ifneq ifdef ifndef else endif include define endef export override'),
    lit: W(''), line: ['#'], str: ['"', "'"], dollar: true,
  });

  function reEsc(s) {
    return s.replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
  }

  function strRe(q) {
    if (q.length === 3) return reEsc(q) + '[\\s\\S]*?(?:' + reEsc(q) + '|$)';
    const e = reEsc(q);
    const multiline = q === '`';
    return e + '(?:[^' + e + '\\\\' + (multiline ? '' : '\\n') + ']|\\\\[\\s\\S])*(?:' + e + '|$)';
  }

  const cache = new Map();
  function build(cfg) {
    if (cache.has(cfg)) return cache.get(cfg);
    const parts = [];
    const add = (cls, src) => parts.push([cls, src]);
    if (cfg.block) add('c', '\\/\\*[\\s\\S]*?(?:\\*\\/|$)');
    (cfg.line || []).forEach((l) => add('c', reEsc(l) + '[^\\n]*'));
    (cfg.extra || []).forEach((e) => add(e[0], e[1]));
    if (cfg.pre) add('m', '^[ \\t]*#[ \\t]*\\w+[^\\n]*');
    (cfg.str || []).forEach((q) => add('s', strRe(q)));
    if (cfg.deco) add('f', '@[\\w.]+');
    if (cfg.dollar) add('v', '\\$\\{?[A-Za-z_@#?*!$0-9][\\w]*\\}?');
    add('n', '\\b0[xX][\\da-fA-F_]+\\b|\\b\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?[a-zA-Z]*\\b');
    add('w', '[A-Za-z_$][\\w$-]*');
    const re = new RegExp(parts.map((p) => '(' + p[1] + ')').join('|'), 'gm');
    const out = { re, classes: parts.map((p) => p[0]) };
    cache.set(cfg, out);
    return out;
  }

  function generic(code, cfg) {
    const { re, classes } = build(cfg);
    let out = '';
    let last = 0;
    let m;
    re.lastIndex = 0;
    while ((m = re.exec(code))) {
      if (m[0] === '') {
        re.lastIndex++;
        continue;
      }
      out += esc(code.slice(last, m.index));
      last = m.index + m[0].length;
      let gi = 1;
      while (m[gi] === undefined) gi++;
      let cls = classes[gi - 1];
      const t = m[0];
      if (cls === 'w') {
        const key = cfg.ci ? t.toLowerCase() : t;
        if (cfg.kw.has(key)) cls = 'k';
        else if (cfg.lit.has(t)) cls = 'l';
        else if (/^\s*\(/.test(code.slice(last, last + 8)) && !/^\d/.test(t)) cls = 'f';
        else if (cfg.css && /^\s*:/.test(code.slice(last, last + 4))) cls = 'a';
        else if (cfg.key && /^\s*=/.test(code.slice(last, last + 4))) cls = 'a';
        else if (/^[A-Z][a-z]/.test(t) && !cfg.css) cls = 't';
        else cls = null;
      }
      out += cls ? span(cls, t) : esc(t);
    }
    return out + esc(code.slice(last));
  }

  function json(code) {
    const re = /("(?:[^"\\\n]|\\.)*")(\s*:)?|(-?\b\d[\d.eE+-]*\b)|\b(true|false|null)\b|(\/\/[^\n]*|\/\*[\s\S]*?\*\/)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[1] !== undefined) out += span(m[2] ? 'a' : 's', m[1]) + esc(m[2] || '');
      else if (m[3] !== undefined) out += span('n', m[3]);
      else if (m[4] !== undefined) out += span('l', m[4]);
      else out += span('c', m[5]);
    }
    return out + esc(code.slice(last));
  }

  function yaml(code) {
    return code
      .split('\n')
      .map((line) => {
        if (/^\s*#/.test(line)) return span('c', line);
        let m = /^(\s*(?:-\s+)*)([^\s#:'"][^:#]*?|"[^"]*"|'[^']*')(:)(\s|$)(.*)$/.exec(line);
        let head = '', rest = line;
        if (m) {
          head = esc(m[1]) + span('a', m[2]) + esc(m[3] + m[4]);
          rest = m[5];
        }
        const c = /(^|\s)(#.*)$/.exec(rest);
        let comment = '';
        if (c) {
          comment = esc(rest.slice(c.index, c.index + c[1].length)) + span('c', c[2]);
          rest = rest.slice(0, c.index);
        }
        let body;
        if (/^\s*("[^"]*"|'[^']*')\s*$/.test(rest)) body = span('s', rest);
        else if (/^\s*(-?\d[\d.]*|true|false|null|~|yes|no)\s*$/i.test(rest)) body = span(/\d/.test(rest) ? 'n' : 'l', rest);
        else if (/^\s*[&*!]/.test(rest)) body = span('f', rest);
        else body = esc(rest);
        return head + body + comment;
      })
      .join('\n');
  }

  function markup(code) {
    const re = /(<!--[\s\S]*?-->)|(<[!?][^>]*>)|(<\/?)([\w:.-]+)((?:\s+[\w:.@-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?>)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      last = m.index + m[0].length;
      if (m[1]) out += span('c', m[1]);
      else if (m[2]) out += span('m', m[2]);
      else {
        const attrs = m[5].replace(/([\w:.@-]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)?/g, (a, n, eq, v) =>
          span('a', n) + esc(eq || '') + (v ? span('s', v) : '')
        );
        out += esc(m[3]) + span('k', m[4]) + attrs.replace(/>/g, '&gt;') + esc(m[6]);
      }
    }
    return out + esc(code.slice(last));
  }

  function diff(code) {
    return code
      .split('\n')
      .map((l) => {
        if (/^(\+\+\+|---|diff |index )/.test(l)) return span('m', l);
        if (/^@@/.test(l)) return span('f', l);
        if (/^\+/.test(l)) return '<span class="tok-add">' + esc(l) + '</span>';
        if (/^-/.test(l)) return '<span class="tok-del">' + esc(l) + '</span>';
        return esc(l);
      })
      .join('\n');
  }

  function highlight(code, lang) {
    lang = (lang || '').toLowerCase().trim();
    try {
      if (/^(json|jsonc|json5)$/.test(lang)) return json(code);
      if (/^(ya?ml)$/.test(lang)) return yaml(code);
      if (/^(html|xml|svg|xhtml|xsl|plist|rss|atom|vue)$/.test(lang)) return markup(code);
      if (/^(diff|patch|udiff)$/.test(lang)) return diff(code);
      const cfg = LANGS[lang];
      if (cfg) return generic(code, cfg);
    } catch (e) {
      /* fall through */
    }
    return esc(code);
  }

  root.HL = { highlight, esc };
})(typeof globalThis !== 'undefined' ? globalThis : this);
