# Contributing to Design-Skills

Thank you for your interest in contributing to **Design-Skills**!

Because `Design-Skills` is maintained as an open-source, commercial-safe
agent skills suite (licensed under **MPL-2.0**) and may also be integrated
into commercial products by **KodaX-AI**, all contributions must comply with
the license, provenance, and CLA rules below.

---

## 1. Contributor License Agreement (CLA)

To allow **Wei Zhang (张伟) / KodaX-AI** to maintain `Design-Skills` under
MPL-2.0 while also retaining the ability to ship commercial/proprietary
integrations and dual-licensed distributions without license conflict:

By submitting a Pull Request, patch, or other contribution ("Contribution") to
this repository, you agree that:

1. **Originality & Authority**: Your Contribution is your original work (or you
   have full legal right to submit it), and does not contain any code or text
   copied from `GPL`, `AGPL`, `SSPL`, or proprietary/unlicensed repositories.
2. **Outgoing License**: Your Contribution may be distributed under the
   project's **MPL-2.0** license.
3. **Commercial & Dual-Licensing Grant to Maintainer**: You grant **Wei Zhang
   (张伟) / KodaX-AI** a perpetual, worldwide, non-exclusive, no-charge,
   royalty-free, irrevocable copyright and patent license to reproduce, prepare
   derivative works of, publicly display, publicly perform, sublicense, and
   distribute your Contribution and such derivative works under **MPL-2.0** as
   well as under separate commercial or proprietary license terms.

> Before merging external PRs, maintainers may require an explicit PR comment
> confirming:
> `I have read and agree to the Design-Skills Contributor License Agreement in CONTRIBUTING.md.`

---

## 2. File-Level License Header Standard

Every new source script (`.mjs`) authored for `Design-Skills` must include the
standard MPL-2.0 header (Exhibit A):

```javascript
// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.
```

If a file adapts material from an approved permissive upstream (`MIT`,
`Apache-2.0`, `CC-BY-4.0`), preserve the upstream copyright attribution and
update `NOTICE` and `vismith/assets/knowledge/SOURCES.md` as applicable.

---

## 3. Clean-Room & Quality Rules

Before opening a PR, verify:

- [ ] No code or prose was copied from `AGPL`/`GPL` projects (e.g., `OpenMontage`
      was studied strictly on a clean-room mechanism basis).
- [ ] All adapted third-party knowledge entries are recorded in `NOTICE` and
      `vismith/assets/knowledge/SOURCES.md` with source URL, commit, and license.
- [ ] All skills remain zero-npm-dependency Node ESM (`Node >= 18`).
- [ ] `npm test` and `npm run budget` pass cleanly.
