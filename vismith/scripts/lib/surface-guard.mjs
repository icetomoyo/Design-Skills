// SPDX-License-Identifier: MPL-2.0
// Copyright (c) 2026 Wei Zhang (张伟) / KodaX-AI
//
// This Source Code Form is subject to the terms of the Mozilla Public
// License, v. 2.0. If a copy of the MPL was not distributed with this
// file, You can obtain one at https://mozilla.org/MPL/2.0/.

// Vismith - 高密度后台材质软护栏与产品类别校验共享模块（零依赖 Node ESM）。
// 统一基于 assets/contract.schema.json 与 assets/surfaces.json 动态判定，避免在多脚本间重复硬编码。
import fsSync from 'node:fs';
import path from 'node:path';
import { SKILL_ROOT } from './cli.mjs';

const SCHEMA_PATH = path.join(SKILL_ROOT, 'assets', 'contract.schema.json');
const FALLBACK_PRODUCT_TYPES = Object.freeze([
  'saas-dashboard',
  'admin-console',
  'marketing-site',
  'consumer-app',
  'creative',
  'data-intensive'
]);

export const DENSE_PRODUCT_TYPES = Object.freeze(['admin-console', 'data-intensive']);

const BLUR_FEATURE_RE = /backdrop-filter|\bblur\s*\(/i;

let _validProductTypes = null;

export function getValidProductTypes() {
  if (!_validProductTypes) {
    try {
      const schema = JSON.parse(fsSync.readFileSync(SCHEMA_PATH, 'utf8'));
      const list = schema?.properties?.meta?.properties?.product_type?.enum;
      if (Array.isArray(list) && list.length) {
        _validProductTypes = Object.freeze(list.map((v) => String(v)));
      }
    } catch {
      // ignore and fall back to canonical list
    }
    if (!_validProductTypes) _validProductTypes = FALLBACK_PRODUCT_TYPES;
  }
  return _validProductTypes;
}

export function normalizeProductType(raw) {
  if (raw === undefined || raw === null) return '';
  return String(raw).trim().toLowerCase();
}

export function isValidProductType(raw) {
  const pt = normalizeProductType(raw);
  return Boolean(pt) && getValidProductTypes().includes(pt);
}

export function isDenseProductType(raw) {
  const pt = normalizeProductType(raw);
  return DENSE_PRODUCT_TYPES.includes(pt);
}

export function hasBackdropBlur(surface) {
  if (!surface || typeof surface !== 'object') return false;
  const fields = [];
  if (surface.css_recipe && typeof surface.css_recipe === 'object') {
    fields.push(surface.css_recipe.card_surface, surface.css_recipe.interactive_state);
  }
  if (surface.css_tokens && typeof surface.css_tokens === 'object') {
    for (const [k, v] of Object.entries(surface.css_tokens)) fields.push(k, v);
  }
  if (surface.state_css && typeof surface.state_css === 'object') {
    for (const v of Object.values(surface.state_css)) fields.push(v);
  }
  return fields.some((s) => typeof s === 'string' && BLUR_FEATURE_RE.test(s));
}

export function recommendedAlternativesFor(allSurfaces, productType) {
  const pt = normalizeProductType(productType);
  const list = Array.isArray(allSurfaces) ? allSurfaces : [];
  const candidates = list.filter((s) => (
    s &&
    Array.isArray(s.recommended_for) &&
    s.recommended_for.includes(pt) &&
    !hasBackdropBlur(s)
  ));
  candidates.sort((a, b) => Number(Boolean(b.default_eligible)) - Number(Boolean(a.default_eligible)));
  const ids = candidates.map((s) => s.id);
  return ids.length ? ids : ['clean-layered'];
}

export function evaluateSurfaceForProductType(surface, productType, allSurfaces) {
  const pt = normalizeProductType(productType);
  const dense = isDenseProductType(pt);
  const recommended = Boolean(surface && Array.isArray(surface.recommended_for) && surface.recommended_for.includes(pt));
  const blur = hasBackdropBlur(surface);
  const alternatives = recommendedAlternativesFor(allSurfaces, pt);
  const altText = alternatives.join(' / ');

  if (!dense) {
    return {
      productType: pt,
      dense: false,
      recommended,
      hasBlur: blur,
      demoted: !recommended,
      fit: recommended ? 'recommended' : 'not-recommended',
      alternatives,
      reason: null,
      warning: null
    };
  }

  const discouraged = blur || !recommended;
  if (!discouraged) {
    return {
      productType: pt,
      dense: true,
      recommended: true,
      hasBlur: false,
      demoted: false,
      fit: 'recommended',
      alternatives,
      reason: null,
      warning: null
    };
  }

  const reason = blur
    ? '含 backdrop-filter/blur 模糊层，在高密度数据表格与密集表单中易降低文字可读性、干扰对比度稳定并增加滚动合成开销'
    : '面向强视觉表现/低密度场景，在高密度后台（密集表格与长表单）中易引入额外视觉噪声与认知负担';

  const warning = `材质软警告：产品类别 ${pt} 属于高密度后台，搭配材质 ${surface.id}（${surface.name || surface.id}）并不推荐——${reason}；建议改用 ${altText}（遵守 defaults, not bans，本次仍正常放行）。`;

  return {
    productType: pt,
    dense: true,
    recommended,
    hasBlur: blur,
    demoted: true,
    fit: 'discouraged',
    alternatives,
    reason,
    warning
  };
}

export function surfaceRankScore(evalResult, surface) {
  if (!evalResult) return 99;
  const isDefault = Boolean(surface && surface.default_eligible);
  if (evalResult.recommended && !evalResult.hasBlur) return isDefault ? 0 : 1;
  if (evalResult.recommended && evalResult.hasBlur) return 2;
  if (!evalResult.recommended && !evalResult.hasBlur) return 3;
  return 4; // not recommended + backdrop blur (lowest priority)
}

export function rankSurfacesForProductType(surfaces, productType, allSurfaces) {
  const catalog = Array.isArray(allSurfaces) ? allSurfaces : surfaces;
  return surfaces
    .map((s, idx) => {
      const evaluation = evaluateSurfaceForProductType(s, productType, catalog);
      return {
        surface: s,
        evaluation,
        score: surfaceRankScore(evaluation, s),
        originalIndex: idx
      };
    })
    .sort((a, b) => (a.score - b.score) || (a.originalIndex - b.originalIndex));
}
