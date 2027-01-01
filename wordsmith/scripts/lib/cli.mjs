// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Wordsmith - shared CLI helpers. Zero dependencies.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const SCRIPTS_DIR = path.dirname(HERE);
export const SKILL_ROOT = path.dirname(SCRIPTS_DIR);

export function runMain(main, name) {
  main().then((c) => process.exit(c || 0)).catch((e) => {
    console.error((name || 'wordsmith') + ': ' + ((e && e.message) || e));
    process.exit(2);
  });
}
