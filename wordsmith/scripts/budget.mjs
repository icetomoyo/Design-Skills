// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Wordsmith - byte budget validation for model-facing docs. Zero dependencies.
import path from 'node:path';
import fs from 'node:fs/promises';
import { SKILL_ROOT, runMain } from './lib/cli.mjs';

async function main() {
  const raw = JSON.parse(await fs.readFile(path.join(SKILL_ROOT, 'assets', 'budget.json'), 'utf8'));
  const violations = [];
  const checked = [];
  for (const [pattern, limit] of Object.entries(raw)) {
    if (pattern === '//') continue;
    let files = [];
    if (pattern.includes('*')) {
      const dir = path.join(SKILL_ROOT, path.dirname(pattern));
      const ext = '.' + path.basename(pattern).split('.').pop();
      let entries = [];
      try { entries = await fs.readdir(dir); } catch { entries = []; }
      files = entries.filter((f) => f.endsWith(ext)).map((f) => path.join(dir, f));
    } else {
      files = [path.join(SKILL_ROOT, pattern)];
    }
    for (const f of files) {
      let st;
      try { st = await fs.stat(f); } catch { continue; }
      checked.push(`${path.relative(SKILL_ROOT, f)} ${st.size}/${limit}B`);
      if (st.size > limit) violations.push(`${path.relative(SKILL_ROOT, f)}: ${st.size}B > ${limit}B`);
    }
  }
  console.log(`wordsmith budget: ${checked.length} files checked`);
  if (violations.length) {
    console.error(`超限 ${violations.length} 个：`);
    for (const v of violations) console.error('  - ' + v);
    return 1;
  }
  console.log('全部在预算内');
  return 0;
}

runMain(main, 'wordsmith-budget');
