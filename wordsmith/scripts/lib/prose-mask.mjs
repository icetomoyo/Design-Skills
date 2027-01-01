// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Wordsmith - line-preserving prose masker & protected-artifact extractor. Zero dependencies.

function preserveNewlines(str) {
  return str.replace(/[^\r\n]/g, ' ');
}

export function lineOf(src, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < src.length; i++) if (src.charCodeAt(i) === 10) line++;
  return line;
}

// Extract protected structures (code blocks, URLs, direct quotes, numbers) & return masked prose with identical line numbers
export function analyzeDocument(raw) {
  const src = String(raw || '');
  const codeBlocks = [];
  const urls = [];
  const quotes = [];

  let masked = src;

  // 1. YAML frontmatter at top of file
  masked = masked.replace(/^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/, (m) => preserveNewlines(m));

  // 2. Fenced code blocks (``` or ~~~)
  masked = masked.replace(/(^|\r?\n)(```|~~~)[^\r\n]*\r?\n([\s\S]*?)\r?\n\2(?=\r?\n|$)/g, (m, lead) => {
    codeBlocks.push(m.slice(lead.length).trim());
    return lead + preserveNewlines(m.slice(lead.length));
  });

  // 3. Inline code (`...`)
  masked = masked.replace(/`[^`\r\n]+`/g, (m) => preserveNewlines(m));

  // 4. Markdown links [text](url) -> keep anchor text, record & mask URL
  masked = masked.replace(/\[([^\]\r\n]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (m, text, url) => {
    urls.push(url);
    return '[' + text + '](' + preserveNewlines(url) + ')';
  });

  // 5. Bare URLs
  masked = masked.replace(/https?:\/\/[^\s)>"'\]`]+/g, (m) => {
    urls.push(m);
    return preserveNewlines(m);
  });

  // 6. Direct quotes: Chinese “...” / 「...」 / 『...』 and English "..." (len >= 4 chars, single line)
  const QUOTE_RE = /(?:“([^”\r\n]{2,})”|「([^」\r\n]{2,})」|『([^』\r\n]{2,})』|"([^"\r\n]{4,})")/g;
  masked = masked.replace(QUOTE_RE, (m) => {
    quotes.push(m);
    return preserveNewlines(m);
  });

  // 7. Extract numeric tokens (dates, versions, percentages, counts) from non-code, non-URL prose
  const numRe = /\b\d{4}[-/年]\d{1,2}(?:[-/月]\d{1,2}日?)?\b|\bv?\d+\.\d+(?:\.\d+)?\b|\b\d+(?:,\d{3})*(?:\.\d+)?(?:\s?%|ms|s|GB|MB|KB|LUFS|px|x)?\b/g;
  const numbers = [];
  let nm;
  while ((nm = numRe.exec(masked)) !== null) {
    const tok = nm[0].trim();
    // Skip pure markdown ordered list markers at start of line (e.g., "1. ")
    const lineStart = masked.lastIndexOf('\n', nm.index) + 1;
    const prefix = masked.slice(lineStart, nm.index);
    if (/^\s*$/.test(prefix) && /^\.\s/.test(masked.slice(nm.index + tok.length))) continue;
    numbers.push(tok);
  }

  return { masked, codeBlocks, urls, quotes, numbers };
}
