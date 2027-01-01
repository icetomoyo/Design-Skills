// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Cutsmith v0.2 - resumable stage checkpoint & enforced human approval gate manager. Zero deps.
import path from 'node:path';
import fs from 'node:fs/promises';
import { runMain } from './lib/cli.mjs';

const STAGES = ['brief', 'source', 'edl', 'render', 'verify'];
const GATED_STAGES = new Set(['brief', 'source', 'edl']);

function usage() {
  return [
    'Cutsmith 阶段断点续剪与人工审批门禁管理器（.cutsmith/checkpoints/）。',
    '',
    '用法：',
    '  node scripts/checkpoint.mjs save --dir <项目> --stage <brief|source|edl|render|verify> --status <in_progress|awaiting_human|completed> [--artifact <path>] [--approved] [--note "..."]',
    '  node scripts/checkpoint.mjs approve --dir <项目> --stage <stage> [--note "..."]',
    '  node scripts/checkpoint.mjs status --dir <项目> [--json]'
  ].join('\n');
}

function getOpt(args, name, fb = null) {
  const i = args.indexOf(name);
  return i !== -1 && i + 1 < args.length ? args[i + 1] : fb;
}

export async function saveCheckpoint(dir, { stage, status, artifact = null, approved = false, note = '' }) {
  if (!STAGES.includes(stage)) throw new Error(`未知阶段：${stage}（可选：${STAGES.join(', ')}）`);
  if (!['in_progress', 'awaiting_human', 'completed', 'failed'].includes(status)) throw new Error(`无效状态：${status}`);
  if (status === 'completed' && GATED_STAGES.has(stage) && !approved) {
    throw new Error(`GATE VIOLATION: 阶段 "${stage}" 需要人工审批，未传 --approved 不能直接标记 completed（请先设为 awaiting_human）`);
  }
  const cpDir = path.join(dir, '.cutsmith', 'checkpoints');
  const histDir = path.join(cpDir, 'history');
  await fs.mkdir(histDir, { recursive: true });
  const cpPath = path.join(cpDir, `${stage}.json`);
  // Archive superseded checkpoint instead of overwriting history
  try {
    const old = await fs.readFile(cpPath, 'utf8');
    await fs.writeFile(path.join(histDir, `${stage}-${Date.now()}.json`), old, 'utf8');
  } catch {}
  const record = { stage, status, humanApproved: Boolean(approved), artifact, note, updatedAt: new Date().toISOString() };
  await fs.writeFile(cpPath, JSON.stringify(record, null, 2) + '\n', 'utf8');
  return { path: cpPath, record };
}

export async function approveCheckpoint(dir, stage, note = '') {
  const cpPath = path.join(dir, '.cutsmith', 'checkpoints', `${stage}.json`);
  const existing = JSON.parse(await fs.readFile(cpPath, 'utf8'));
  return saveCheckpoint(dir, { stage, status: 'completed', artifact: existing.artifact, approved: true, note: note || existing.note || 'user approved' });
}

export async function readStatus(dir) {
  const cpDir = path.join(dir, '.cutsmith', 'checkpoints');
  const stages = {};
  let nextStage = null;
  for (const s of STAGES) {
    try {
      stages[s] = JSON.parse(await fs.readFile(path.join(cpDir, `${s}.json`), 'utf8'));
      if (!nextStage && stages[s].status !== 'completed') nextStage = s;
    } catch {
      stages[s] = { stage: s, status: 'pending', humanApproved: false };
      if (!nextStage) nextStage = s;
    }
  }
  return { nextStage, stages };
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];
  if (!cmd || cmd === '--help' || cmd === '-h') { console.log(usage()); return 0; }
  const dir = getOpt(args, '--dir', process.cwd());
  const asJson = args.includes('--json');

  if (cmd === 'save') {
    const res = await saveCheckpoint(dir, {
      stage: getOpt(args, '--stage'),
      status: getOpt(args, '--status', 'awaiting_human'),
      artifact: getOpt(args, '--artifact'),
      approved: args.includes('--approved'),
      note: getOpt(args, '--note', '')
    });
    console.log(asJson ? JSON.stringify(res, null, 2) : `checkpoint saved: ${res.record.stage} -> ${res.record.status}`);
    return 0;
  }
  if (cmd === 'approve') {
    const res = await approveCheckpoint(dir, getOpt(args, '--stage'), getOpt(args, '--note', ''));
    console.log(asJson ? JSON.stringify(res, null, 2) : `checkpoint approved: ${res.record.stage} -> completed`);
    return 0;
  }
  if (cmd === 'status') {
    const res = await readStatus(dir);
    if (asJson) console.log(JSON.stringify(res, null, 2));
    else {
      console.log(`cutsmith status: nextStage=${res.nextStage || 'DONE'}`);
      for (const s of STAGES) console.log(`  ${s.padEnd(8)} ${res.stages[s].status}${res.stages[s].humanApproved ? ' [approved]' : ''}`);
    }
    return 0;
  }
  throw new Error(`未知子命令：${cmd}`);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) runMain(main, 'cutsmith-checkpoint');
