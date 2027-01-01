#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '../..');
const BACKUPS_DIR = path.join(ROOT_DIR, 'backups');
const BUILD_SNAPSHOT_PATH = process.env.CONTENT_SNAPSHOT_PATH
  ? path.resolve(ROOT_DIR, process.env.CONTENT_SNAPSHOT_PATH)
  : null;
let buildSnapshotCache;

const DEFAULT_SUPABASE_URL = 'https://vuifbmsdggnwygvgcrkj.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZ1aWZibXNkZ2dud3lndmdjcmtqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzE4NzY0ODYsImV4cCI6MjA4NzQ1MjQ4Nn0.PhMK66O73HH98WIPAu66qk8FuXwJLU4Z2bhDcmDCpKI';

export const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL;
export const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;
// 빌드/서버 환경은 service role을 우선 사용한다. 브라우저 번들에는 이 변수를 노출하지 않는다.
export const SUPABASE_REST_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY;

// SEO 빌드에서는 Supabase 최신 데이터 fetch 실패 시 오래된 backup fallback으로
// 사이트맵/프리렌더가 생성되는 것을 막아야 합니다.
// Vercel build에서는 STRICT=1 또는 STRICT_CONTENT_FETCH=1 설정을 권장합니다.
export const STRICT_CONTENT_FETCH = process.env.STRICT_CONTENT_FETCH === '1' || process.env.STRICT === '1';
// 운영 DB가 egress 제한 등으로 일시 중단됐을 때는 검증된 Git 백업으로 정적 SEO 배포를 계속합니다.
// 이 값이 없으면 strict 모드에서는 기존처럼 즉시 실패합니다.
export const ALLOW_CONTENT_BACKUP_FALLBACK = process.env.ALLOW_CONTENT_BACKUP_FALLBACK === '1';

function isDateFolder(name) {
  return /^\d{4}-\d{2}-\d{2}$/.test(name);
}

function listBackupDirs() {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  return fs
    .readdirSync(BACKUPS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && isDateFolder(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => b.localeCompare(a));
}

function getLatestBackupPath(tableName) {
  for (const dirName of listBackupDirs()) {
    const candidate = path.join(BACKUPS_DIR, dirName, `${tableName}.json`);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function readBackupTable(tableName) {
  const backupPath = getLatestBackupPath(tableName);
  if (!backupPath) {
    throw new Error(`No backup file found for ${tableName}`);
  }

  const raw = fs.readFileSync(backupPath, 'utf8');
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error(`Backup file for ${tableName} is not an array: ${backupPath}`);
  }

  return {
    rows: parsed,
    source: `backup:${path.relative(ROOT_DIR, backupPath)}`,
  };
}

function readBuildSnapshotTable(tableName) {
  if (!BUILD_SNAPSHOT_PATH) return null;

  if (buildSnapshotCache === undefined) {
    if (!fs.existsSync(BUILD_SNAPSHOT_PATH)) {
      throw new Error(`Build content snapshot is missing: ${BUILD_SNAPSHOT_PATH}`);
    }
    try {
      buildSnapshotCache = JSON.parse(fs.readFileSync(BUILD_SNAPSHOT_PATH, 'utf8'));
    } catch (error) {
      throw new Error(`Build content snapshot is invalid: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  if (buildSnapshotCache?.version !== 1) {
    throw new Error('Build content snapshot has an unsupported version');
  }
  const rows = buildSnapshotCache?.tables?.[tableName]?.rows;
  if (!Array.isArray(rows)) {
    throw new Error(`Build content snapshot does not contain ${tableName} rows`);
  }

  return {
    rows,
    source: `build-snapshot:${path.relative(ROOT_DIR, BUILD_SNAPSHOT_PATH)}`,
  };
}

function normalizeBoolean(value) {
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return String(value);
}

export function getPositiveIntEnv(name, defaultValue) {
  const raw = process.env[name];
  if (raw == null || raw === '') return defaultValue;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : defaultValue;
}

export const SEO_LIMITS = {
  // 꿈해몽 콘텐츠가 1,000개를 초과하므로 사이트맵과 프리렌더에서 전체 발행 콘텐츠를 다룹니다.
  dreams: getPositiveIntEnv('SEO_DREAM_LIMIT', 2000),
  // 발행된 사전 항목(2026-08 기준 1,761개)이 모두 상세 페이지로 만들어지도록 넉넉히 잡습니다.
  // 한도를 넘어 잘린 항목은 예전에 홈 화면으로 보여 검색엔진이 중복 페이지로 분류했습니다.
  dictionary: getPositiveIntEnv('SEO_DICTIONARY_LIMIT', 5000),
  columns: getPositiveIntEnv('SEO_COLUMN_LIMIT', 500),
};

// 과거 Google 검색 클릭이 확인됐지만 최신 N개 제한 때문에 빠진 발행 꿈해몽.
// 기존 2,000개를 대체하지 않고 소수의 원래 URL만 추가해 네이버 노출을 보존합니다.
export const PRIORITY_DREAM_SLUGS = [
  'fighting-with-celebrity-dream',
  'celebrity-insult-spitting-dream',
  'money-falling-from-sky-dream',
  'celebrity-saving-me-dream',
  'digging-wild-ginseng-dream',
  'receiving-golden-key-dream',
  // vercel.json에 등록된 과거 한글 URL의 목적지도 404가 되지 않게 유지합니다.
  'falling-into-water-dream',
  'teeth-falling-out-dream',
  'sharing-umbrella-with-crush-dream',
  'flying-in-airplane-dream',
  'starry-night-sky-dream',
  'celebrity-breakup-dream-meaning',
  'deceased-ancestor-smiling-dream',
  'royal-dance-performance-dream',
  'white-snow-falling-dream-meaning',
  'hair-loss-bald-dream-meaning',
];

// Client bundle bloat을 막기 위해 목록/관련글용 snapshot은 별도 limit을 사용합니다.
// 상세 SEO HTML과 hydration fallback은 CDN 정적 자산을 사용하며, 이 스냅샷은 목록/관련글에만 사용합니다.
export const SNAPSHOT_LIMITS = {
  // 상세 페이지가 DB 장애 중에도 고유 제목·요약을 유지하도록 SEO 프리렌더 대상과 같은 범위를 기본값으로 사용합니다.
  dreams: getPositiveIntEnv('SNAPSHOT_DREAM_LIMIT', SEO_LIMITS.dreams),
  dictionary: getPositiveIntEnv('SNAPSHOT_DICTIONARY_LIMIT', Math.min(SEO_LIMITS.dictionary, 300)),
  columns: getPositiveIntEnv('SNAPSHOT_COLUMN_LIMIT', Math.min(SEO_LIMITS.columns, 200)),
};

const REST_PAGE_SIZE = getPositiveIntEnv('SUPABASE_REST_PAGE_SIZE', 1000);

async function fetchRestTablePage(tableName, { select = '*', filters = [], order = [], limit, offset = 0 } = {}) {
  const url = new URL(`${SUPABASE_URL}/rest/v1/${tableName}`);
  url.searchParams.set('select', select);

  for (const filter of filters) {
    const op = filter.op || 'eq';
    const value = typeof filter.value === 'boolean' ? normalizeBoolean(filter.value) : String(filter.value);
    url.searchParams.set(filter.field, `${op}.${value}`);
  }

  for (const sortExpr of order) {
    url.searchParams.append('order', sortExpr);
  }

  if (typeof limit === 'number' && Number.isFinite(limit)) {
    url.searchParams.set('limit', String(limit));
  }
  if (offset > 0) {
    url.searchParams.set('offset', String(offset));
  }

  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_REST_KEY,
      Authorization: `Bearer ${SUPABASE_REST_KEY}`,
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${tableName} REST fetch failed (${response.status}): ${body.slice(0, 300)}`);
  }

  const data = await response.json();
  if (!Array.isArray(data)) {
    throw new Error(`${tableName} REST fetch returned non-array payload`);
  }

  return data;
}

async function fetchRestTable(tableName, { select = '*', filters = [], order = [], limit } = {}) {
  const requestedLimit = typeof limit === 'number' && Number.isFinite(limit) ? limit : REST_PAGE_SIZE;
  const rows = [];

  for (let offset = 0; rows.length < requestedLimit; offset += REST_PAGE_SIZE) {
    const pageLimit = Math.min(REST_PAGE_SIZE, requestedLimit - rows.length);
    const page = await fetchRestTablePage(tableName, {
      select,
      filters,
      order,
      limit: pageLimit,
      offset,
    });

    rows.push(...page);
    if (page.length < pageLimit) break;
  }

  return {
    rows,
    source: 'supabase-rest-paginated',
  };
}

function toTime(value) {
  if (!value) return 0;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function sortByPublishedDesc(rows) {
  return [...rows].sort((a, b) => {
    const aTime = toTime(a.published_at || a.created_at || a.updated_at);
    const bTime = toTime(b.published_at || b.created_at || b.updated_at);
    return bTime - aTime;
  });
}

export function selectPriorityDreamRows(rows, limit = SEO_LIMITS.dreams) {
  const published = rows.filter((row) => row.published !== false);
  const prioritySlugs = new Set(PRIORITY_DREAM_SLUGS);
  // 보존 URL은 한도와 별도로 더합니다. 한도를 함께 쓰면 기존에 발행되던 글이 그만큼 밀려나 404가 됩니다.
  const latest = sortByPublishedDesc(published.filter((row) => !prioritySlugs.has(row.slug))).slice(0, limit);
  const bySlug = new Map(published.map((row) => [row.slug, row]));
  for (const slug of PRIORITY_DREAM_SLUGS) {
    if (bySlug.has(slug)) latest.push(bySlug.get(slug));
  }
  return latest.map(normalizeDreamMeta);
}

function normalizeDreamMeta(row) {
  const seoData = row && typeof row.seo_data === 'object' && row.seo_data ? row.seo_data : {};
  return {
    ...row,
    meta_title: row.meta_title || seoData.meta_title || seoData.title || null,
    meta_description: row.meta_description || seoData.meta_description || seoData.description || null,
  };
}

function normalizeDictionaryMeta(row) {
  return {
    ...row,
    meta_title: row.meta_title || null,
    meta_description: row.meta_description || null,
  };
}

// 같은 본문으로 두 번 발행된 칼럼(예: slug와 slug-v2)은 먼저 발행된 글 하나만 남깁니다.
// 나중 글의 주소는 vercel-output.mjs가 원래 글로 301 리다이렉트합니다.
// (2026-08 백업 기준 10쌍. 네이버가 '동일 제목·설명'으로 분류했습니다.)
function normalizeColumnBody(value) {
  return String(value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

export function splitDuplicateColumns(rows) {
  const ordered = [...rows].sort((a, b) => toTime(a.published_at || a.created_at) - toTime(b.published_at || b.created_at));
  const originals = new Map();
  const duplicates = [];
  const duplicateIds = new Set();
  for (const row of ordered) {
    const body = normalizeColumnBody(row.content);
    if (body.length < 200) continue;
    const original = originals.get(body);
    if (original) {
      duplicates.push({ duplicate: row, original });
      duplicateIds.add(row.id);
    } else {
      originals.set(body, row);
    }
  }
  return { rows: rows.filter((row) => !duplicateIds.has(row.id)), duplicates };
}

export async function loadColumnsDataset({ limit = SEO_LIMITS.columns } = {}) {
  const snapshot = readBuildSnapshotTable('columns');
  if (snapshot) {
    const { rows, duplicates } = splitDuplicateColumns(snapshot.rows.filter((row) => row.published !== false));
    return {
      rows: sortByPublishedDesc(rows).slice(0, limit),
      duplicates,
      source: snapshot.source,
    };
  }

  try {
    const result = await fetchRestTable('columns', {
      select: 'id,slug,title,description,content,category,author,thumbnail_url,read_time,meta_title,meta_description,keywords,published_at,created_at,updated_at,published',
      filters: [{ field: 'published', value: true }],
      order: ['published_at.desc.nullslast'],
      limit,
    });
    const { rows, duplicates } = splitDuplicateColumns(result.rows);

    return {
      rows: sortByPublishedDesc(rows),
      duplicates,
      source: result.source,
    };
  } catch (error) {
    if (STRICT_CONTENT_FETCH && !ALLOW_CONTENT_BACKUP_FALLBACK) {
      throw new Error(`columns Supabase fetch failed and strict fallback is enabled: ${error instanceof Error ? error.message : String(error)}`);
    }
    const backup = readBackupTable('columns');
    const { rows, duplicates } = splitDuplicateColumns(backup.rows.filter((row) => row.published !== false));
    return {
      rows: sortByPublishedDesc(rows).slice(0, limit),
      duplicates,
      source: backup.source,
      fallbackReason: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function loadDreamsDataset({ limit = SEO_LIMITS.dreams } = {}) {
  const snapshot = readBuildSnapshotTable('dreams');
  if (snapshot) {
    return {
      rows: selectPriorityDreamRows(snapshot.rows, limit),
      source: snapshot.source,
    };
  }

  try {
    const result = await fetchRestTable('dreams', {
      select: 'id,keyword,slug,interpretation,traditional_meaning,psychological_meaning,category,grade,score,published_at,created_at,updated_at,published,seo_data',
      filters: [{ field: 'published', value: true }],
      // published_at 정렬은 Supabase에서 statement timeout을 유발할 수 있어,
      // 기본 키로 페이지를 안정적으로 가져온 뒤 기존 로컬 정렬을 적용합니다.
      order: ['id.asc'],
      limit,
    });

    const selectedSlugs = new Set(result.rows.map((row) => row.slug));
    const missing = PRIORITY_DREAM_SLUGS.filter((slug) => !selectedSlugs.has(slug));
    const priority = missing.length ? await fetchRestTable('dreams', {
      select: 'id,keyword,slug,interpretation,traditional_meaning,psychological_meaning,category,grade,score,published_at,created_at,updated_at,published,seo_data',
      filters: [{ field: 'published', value: true }, { field: 'slug', op: 'in', value: `(${missing.join(',')})` }],
      order: ['id.asc'],
      limit: missing.length,
    }) : { rows: [] };
    return {
      rows: selectPriorityDreamRows([...result.rows, ...priority.rows], limit),
      source: result.source,
    };
  } catch (error) {
    if (STRICT_CONTENT_FETCH && !ALLOW_CONTENT_BACKUP_FALLBACK) {
      throw new Error(`dreams Supabase fetch failed and strict fallback is enabled: ${error instanceof Error ? error.message : String(error)}`);
    }
    const backup = readBackupTable('dreams');
    return {
      rows: selectPriorityDreamRows(backup.rows, limit),
      source: backup.source,
      fallbackReason: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function loadDictionaryDataset({ limit = SEO_LIMITS.dictionary } = {}) {
  const snapshot = readBuildSnapshotTable('fortune_dictionary');
  if (snapshot) {
    return {
      rows: sortByPublishedDesc(snapshot.rows.filter((row) => row.published !== false)).slice(0, limit).map(normalizeDictionaryMeta),
      source: snapshot.source,
    };
  }

  try {
    const result = await fetchRestTable('fortune_dictionary', {
      select: 'id,slug,title,subtitle,summary,original_meaning,modern_interpretation,muun_advice,category,tags,meta_title,meta_description,published_at,created_at,updated_at,published',
      filters: [{ field: 'published', value: true }],
      order: ['published_at.desc.nullslast', 'created_at.desc'],
      limit,
    });

    return {
      rows: sortByPublishedDesc(result.rows).map(normalizeDictionaryMeta),
      source: result.source,
    };
  } catch (error) {
    if (STRICT_CONTENT_FETCH && !ALLOW_CONTENT_BACKUP_FALLBACK) {
      throw new Error(`fortune_dictionary Supabase fetch failed and strict fallback is enabled: ${error instanceof Error ? error.message : String(error)}`);
    }
    const backup = readBackupTable('fortune_dictionary');
    return {
      rows: sortByPublishedDesc(backup.rows.filter((row) => row.published !== false)).slice(0, limit).map(normalizeDictionaryMeta),
      source: backup.source,
      fallbackReason: error instanceof Error ? error.message : String(error),
    };
  }
}
