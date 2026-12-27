import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs/promises';
import os from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { checkProse } from '../wordsmith/scripts/checks.mjs';
import { verifyRewriteDiff } from '../wordsmith/scripts/verify-diff.mjs';

const execFileAsync = promisify(execFile);
const ROOT = path.resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
const WORD_SCRIPTS = path.join(ROOT, 'wordsmith', 'scripts');

describe('wordsmith suite', () => {
  const tmpDirs = [];
  const makeTmp = async () => {
    const d = await fs.mkdtemp(path.join(os.tmpdir(), 'wordsmith-test-'));
    tmpDirs.push(d);
    return d;
  };

  after(async () => {
    for (const d of tmpDirs) await fs.rm(d, { recursive: true, force: true });
  });

  it('contract.mjs init & validate work cleanly', async () => {
    const tmp = await makeTmp();
    const { stdout } = await execFileAsync('node', [
      path.join(WORD_SCRIPTS, 'contract.mjs'), 'init', '--dir', tmp, '--lang', 'bilingual', '--register', 'editorial', '--json'
    ]);
    const out = JSON.parse(stdout);
    assert.equal(out.contract.language, 'bilingual');
    assert.equal(out.contract.thresholds.maxScore, 25);
    await execFileAsync('node', [path.join(WORD_SCRIPTS, 'contract.mjs'), 'validate', out.path]);
  });

  it('checks.mjs catches Chinese + English AI tells while ignoring code blocks and direct quotes', async () => {
    const aiHeavy = `好问题！以下是为您整理的总结。

## 🚀 核心价值
## ✨ 架构升级

在当今这个快速变化的时代，这套方案不仅仅是一个工具，更是重塑研发体验的范式转移。它与现有系统无缝衔接，深度赋能团队并显著提升交付效率，扮演着至关重要的角色。

Additionally, this pivotal, robust, and seamless solution is not just a faster script but a transformative landscape upgrade, underscoring strong execution. That is the real win.

- **速度更快：** 速度提升了 30%。
- **成本更低：** 成本降低了 20%。
- **运维更稳：** 运维告警减少了一半。

希望这对您有帮助！`;

    const bad = await checkProse(aiHeavy, 'ai.md');
    const rules = new Set(bad.findings.map((f) => f.rule));
    for (const expected of ['WS-01', 'WS-02', 'WS-03', 'WS-05', 'WS-06', 'WS-07', 'WS-08', 'WS-09']) {
      assert.ok(rules.has(expected), `expected ${expected} in ${[...rules].join(',')}`);
    }
    assert.ok(bad.metrics.aiScore >= 60, `expected high aiScore, got ${bad.metrics.aiScore}`);

    // Clean bilingual prose WITH quoted AI buzzwords & code block should stay clean!
    const clean = `## 发布说明

我们在 2026-12-20 把导出脚本迁到了 Node 22，单次打包从 14 分钟缩到 9 分钟。

同事在群里开玩笑说：“这简直是范式转移、无缝衔接的赋能抓手！” 我们决定保留这句原话。

\`\`\`js
// Great question! It's not just a seamless robust delve tapestry.
const msg = "不仅如此，更是未来可期";
\`\`\`

详情见 [发布记录](https://example.com/releases/v2.1.0)。`;

    const ok = await checkProse(clean, 'clean.md');
    assert.equal(ok.summary.errors, 0, JSON.stringify(ok.findings, null, 2));
    assert.ok(ok.metrics.aiScore <= 10, `clean prose score too high: ${ok.metrics.aiScore}`);
  });

  it('verify-diff.mjs protects quotes, numbers, code blocks, URLs, and glossary terms', () => {
    const before = `2026-12-20 发布 v2.1.0，P99 耗时降了 35%。\n\n他说：“千万别动旧缓存。”\n\n\`\`\`sh\nnpm test\n\`\`\`\n\n见 [文档](https://example.com/doc) 与 Vismith 说明。`;
    const goodAfter = `v2.1.0 于 2026-12-20 上线，P99 耗时下降 35%。\n\n他提醒过：“千万别动旧缓存。”\n\n\`\`\`sh\nnpm test\n\`\`\`\n\n参考 [文档](https://example.com/doc) 和 Vismith 指南。`;
    const okRes = verifyRewriteDiff(before, goodAfter, { contract: { protect: { glossary: ['Vismith'] } } });
    assert.equal(okRes.ok, true, JSON.stringify(okRes.findings, null, 2));

    const brokenAfter = `v2.1.0 上线，P99 耗时下降 30%。\n\n他提醒过：“别碰旧缓存。”\n\n\`\`\`sh\nnpm run build\n\`\`\`\n\n参考 [文档](https://other.example/doc) 指南。`;
    const badRes = verifyRewriteDiff(before, brokenAfter, { contract: { protect: { glossary: ['Vismith'] } } });
    const rules = new Set(badRes.findings.map((f) => f.rule));
    for (const r of ['WD-01', 'WD-02', 'WD-03', 'WD-04', 'WD-05']) {
      assert.ok(rules.has(r), `expected ${r} in ${[...rules].join(',')}`);
    }
  });

  it('v0.2: catches WS-13 heading repeat, WS-14 meta-narration, WS-15 ZH half-width punct, and --compare delta', async () => {
    const draft = `## 性能\n\n性能非常重要。下文表格详细对比了各方案。\n\n响应更快,错误更少,成本更低。\n`;
    const res = await checkProse(draft, 'draft.md');
    const rules = new Set(res.findings.map((f) => f.rule));
    for (const expected of ['WS-13', 'WS-14', 'WS-15']) {
      assert.ok(rules.has(expected), `expected ${expected} in ${[...rules].join(',')}`);
    }
    const tmp = await makeTmp();
    const beforeFile = path.join(tmp, 'before.md');
    const afterFile = path.join(tmp, 'after.md');
    await fs.writeFile(beforeFile, draft, 'utf8');
    await fs.writeFile(afterFile, '## 性能\n\nP99 从 420ms 降到 180ms。\n', 'utf8');
    const { stdout } = await execFileAsync('node', [path.join(WORD_SCRIPTS, 'checks.mjs'), afterFile, '--compare', beforeFile, '--json']);
    const out = JSON.parse(stdout);
    assert.ok(out.comparison.delta < 0, `expected score drop, got ${JSON.stringify(out.comparison)}`);
  });

  it('wordsmith budget.mjs passes and SARIF output works', async () => {
    const tmp = await makeTmp();
    const f = path.join(tmp, 'note.md');
    await fs.writeFile(f, '今天把测试跑通了，共耗时 12 秒。', 'utf8');
    const { stdout: sarifOut } = await execFileAsync('node', [path.join(WORD_SCRIPTS, 'checks.mjs'), f, '--format', 'sarif', '--strict']);
    assert.equal(JSON.parse(sarifOut).version, '2.1.0');

    const { stdout: budOut } = await execFileAsync('node', [path.join(WORD_SCRIPTS, 'budget.mjs')]);
    assert.ok(budOut.includes('全部在预算内'), budOut);
  });
});
