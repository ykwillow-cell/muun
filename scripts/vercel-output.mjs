/**
 * Vercel Build Output API 구조 생성 스크립트
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadColumnsDataset, SEO_LIMITS } from './utils/content-data.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcDir = path.join(root, 'client', 'dist', 'public');
const outDir = path.join(root, '.vercel', 'output');
const staticDir = path.join(outDir, 'static');
const vercelConfigPath = path.join(root, 'vercel.json');
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GUIDE_HEX_SUFFIX_PATTERN = /-[0-9a-f]{8}$/i;

console.log('📦 Generating Vercel Build Output API structure...');
fs.mkdirSync(staticDir, { recursive: true });
function copyDir(src, dest) { fs.mkdirSync(dest, { recursive: true }); for (const entry of fs.readdirSync(src, { withFileTypes: true })) { const srcPath = path.join(src, entry.name); const destPath = path.join(dest, entry.name); if (entry.isDirectory()) copyDir(srcPath, destPath); else fs.copyFileSync(srcPath, destPath); } }
copyDir(srcDir, staticDir);
console.log('✅ Copied dist/public → .vercel/output/static');
function escapeRegex(str) { return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function normalizeSlug(value) { return String(value || '').trim().toLowerCase(); }
function decodedPath(value) {
  try { return decodeURIComponent(value); } catch { return value; }
}
function staticPageExists(urlPath) {
  const pathname = decodedPath(urlPath);
  if (!pathname.startsWith('/') || pathname.split('/').includes('..')) return false;
  const relative = pathname.replace(/^\/+/, '');
  return fs.existsSync(path.join(staticDir, relative, 'index.html'));
}
function isHubDestination(destination) {
  return ['/dream', '/guide', '/fortune-dictionary'].includes(destination);
}
function loadRedirectsFromVercelJson() {
  try {
    if (!fs.existsSync(vercelConfigPath)) return [];
    const config = JSON.parse(fs.readFileSync(vercelConfigPath, 'utf-8'));
    const preferred = new Map();
    for (const redirect of config.redirects || []) {
      const source = decodedPath(redirect.source);
      // 새 빌드에서 원래 페이지를 복구했다면 옛 301이 본문을 가로채지 않게 합니다.
      if (staticPageExists(source)) continue;
      const previous = preferred.get(source);
      // 한글/퍼센트 인코딩 URL에 서로 다른 목적지가 있으면 상세 페이지를 우선합니다.
      if (!previous || (isHubDestination(previous.destination) && !isHubDestination(redirect.destination))) {
        preferred.set(source, redirect);
      }
    }
    return [...preferred].flatMap(([source, redirect]) =>
      [...new Set([source, encodeURI(source), redirect.source])].map((variant) => ({
        src: `^${escapeRegex(variant)}$`, status: redirect.statusCode || 301,
        headers: { Location: redirect.destination },
      }))
    );
  } catch (error) {
    console.warn('⚠️ vercel.json 리다이렉트 로드 실패:', error instanceof Error ? error.message : error);
    return [];
  }
}
function shortIdFromUuid(id) {
  return String(id || '').trim().toLowerCase().match(/^([0-9a-f]{8})/)?.[1] || null;
}

function resolveGuideCanonicalSlug(slug, id) {
  const normalized = normalizeSlug(slug);
  if (!SLUG_PATTERN.test(normalized)) return null;
  if (GUIDE_HEX_SUFFIX_PATTERN.test(normalized)) return normalized;

  const shortId = shortIdFromUuid(id);
  return shortId ? `${normalized}-${shortId}` : normalized;
}

function addRedirect(redirects, seen, sourcePath, destinationPath) {
  if (!sourcePath || !destinationPath || sourcePath === destinationPath) return;
  const src = `^${escapeRegex(sourcePath)}$`;
  if (seen.has(src)) return;
  seen.add(src);
  redirects.push({ src, status: 301, headers: { Location: destinationPath } });
}

async function buildGuideCanonicalRedirects() {
  try {
    const { rows, duplicates = [], source, fallbackReason } = await loadColumnsDataset({ limit: SEO_LIMITS.columns });
    if (fallbackReason) {
      console.warn(`⚠️ guide canonical redirects using fallback dataset (${source}): ${fallbackReason}`);
    }

    const redirects = [];
    const seen = new Set();

    for (const row of rows || []) {
      const id = String(row.id || '').trim();
      const slug = normalizeSlug(row.slug);
      const canonicalSlug = resolveGuideCanonicalSlug(slug, id);
      if (!canonicalSlug || canonicalSlug === id) continue;

      const canonicalPath = `/guide/${canonicalSlug}`;

      // UUID 상세 URL은 색인 대상이 아니므로 정식 SEO URL로 보냅니다.
      if (UUID_PATTERN.test(id)) {
        addRedirect(redirects, seen, `/guide/${id}`, canonicalPath);
      }

      // DB slug가 아직 hex suffix 없는 구형 slug라면 정식 slug-id8 URL로 보냅니다.
      // 예: /guide/does-changing-name-change-luck → /guide/does-changing-name-change-luck-0f7858ac
      if (slug && slug !== canonicalSlug) {
        addRedirect(redirects, seen, `/guide/${slug}`, canonicalPath);
      }
    }

    // 같은 본문으로 두 번 발행된 칼럼은 나중 글의 모든 주소를 원래 글로 보냅니다.
    for (const { duplicate, original } of duplicates) {
      const originalSlug = resolveGuideCanonicalSlug(original.slug, original.id) || String(original.id || '').trim();
      if (!originalSlug) continue;
      const originalPath = `/guide/${originalSlug}`;
      const duplicateSlug = normalizeSlug(duplicate.slug);
      const duplicateCanonical = resolveGuideCanonicalSlug(duplicateSlug, duplicate.id);
      if (duplicateCanonical) addRedirect(redirects, seen, `/guide/${duplicateCanonical}`, originalPath);
      if (duplicateSlug) addRedirect(redirects, seen, `/guide/${duplicateSlug}`, originalPath);
      if (duplicate.id) addRedirect(redirects, seen, `/guide/${String(duplicate.id).trim()}`, originalPath);
    }
    if (duplicates.length) console.log(`✅ Redirecting ${duplicates.length} duplicate columns to their originals`);

    console.log(`✅ Built ${redirects.length} guide canonical redirects from ${source}`);
    return redirects;
  } catch (error) {
    console.warn('⚠️ guide canonical 리다이렉트 생성 실패:', error instanceof Error ? error.message : error);
    return [];
  }
}

// Search Console Soft 404 표본 및 삭제된 구형 URL은 SPA 홈페이지 200 폴백 대신 관련 허브로 명시적으로 이동합니다.
const deletedUrls = ['/dream/shining-light-floating-dream-meaning','/dictionary/sinchuk-characteristics-daily-pillar','/dictionary/gyeong-guk-ji-saek-meaning','/dream/싸우는 꿈','/dictionary/baekho-sal','/dictionary/bi-gyeop','/dictionary/byeong-hwa','/dictionary/gab-mok','/dictionary/chung','/dictionary/dae-un','/dictionary/earthly-branches','/dictionary/eul-mok','/dictionary/fire-element','/dictionary/gi-sin','/dictionary/gi-to','/dictionary/gwanseong','/dictionary/gwimun-sal','/dictionary/gye-su','/dictionary/heavenly-stems','/dictionary/hui-sin','/dictionary/hwagae-sal','/dictionary/hyeong','/dictionary/im-su','/dictionary/inseong','/dictionary/jaeseong','/dictionary/jeong-hwa','/dictionary/metal-element','/dictionary/mu-to','/dictionary/sam-jae','/dictionary/se-un','/dictionary/siksang','/dictionary/sin-geum','/dictionary/wonjin-sal','/dictionary/wood-element','/dictionary/yin-yang-five-elements','/dictionary/yong-sin','/guide/column-001','/guide/column-002','/guide/column-003','/guide/saju-basics','/dream/가위','/dream/강도','/dream/개','/dream/거미','/dream/거북이','/dream/거울','/dream/거지','/dream/결혼','/dream/경찰','/dream/고래','/dream/고양이','/dream/과일','/dream/기린','/dream/기본','/dream/길','/dream/꽃','/dream/나무','/dream/냉장고','/dream/노인','/dream/눈(신체','/dream/달','/dream/닭','/dream/대통령','/dream/도둑','/dream/도망치는 꿈','/dream/돈','/dream/동굴','/dream/동물','/dream/돼지','/dream/떨어지는 꿈','/dream/똥','/dream/물','/dream/바늘','/dream/바다','/dream/밥','/dream/벌','/dream/보석','/dream/봉황','/dream/불','/dream/비','/dream/비행기','/dream/사냥하는 꿈','/dream/사자','/dream/산','/dream/상어','/dream/샘물','/dream/소','/dream/손가락','/dream/술','/dream/숲','/dream/시계','/dream/시험','/dream/씨앗','/dream/아이','/dream/안개','/dream/양','/dream/얼음','/dream/연예인','/dream/예수님','/dream/우는 꿈','/dream/웃는 꿈','/dream/원숭이','/dream/의사','/dream/이별','/dream/이사','/dream/입','/dream/죽음','/dream/쥐','/dream/지네','/dream/지진','/dream/집','/dream/쫓기는 꿈','/dream/책','/dream/천둥번개','/dream/침대','/dream/코','/dream/코끼리','/dream/태양','/dream/토끼','/dream/폭포','/dream/하늘','/dream/하늘을 나는 꿈','/dream/학교','/dream/호랑이','/dream/홍수','/dream/화내는 꿈','/dream/화산폭발','/dream/화해하는 꿈','/dream/흙','/dream/TV'];
function buildDeletedUrlRedirects() { return deletedUrls.flatMap((url) => { if (staticPageExists(url)) return []; const destination = url.startsWith('/dictionary/') ? '/fortune-dictionary' : url.startsWith('/dream/') ? '/dream' : url.startsWith('/guide/') ? '/guide' : '/'; const routes = [{ src: `^${escapeRegex(url)}$`, status: 301, headers: { Location: destination } }]; const encoded = encodeURI(url); if (encoded !== url) routes.push({ src: `^${escapeRegex(encoded)}$`, status: 301, headers: { Location: destination } }); return routes; }); }
function dedupeRoutes(routes) { const seen = new Set(); return routes.filter((route) => { if (!route?.src) return false; if (seen.has(route.src)) return false; seen.add(route.src); return true; }); }
const extraRedirects = [{ src: '^/dictionary$', status: 301, headers: { Location: '/fortune-dictionary' } }];
const headers = [{ src: '^/yearly-fortune/.+$', headers: { 'X-Robots-Tag': 'noindex, follow' }, continue: true }, { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true }, { src: '/(.*)\\.js', headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' }, continue: true }, { src: '/(.*)\\.css', headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' }, continue: true }, { src: '/(.*)\\.(?:webp|jpg|jpeg|png|gif|svg|ico)', headers: { 'Cache-Control': 'public, max-age=86400, s-maxage=86400' }, continue: true }, { src: '/sitemap(?:-[\\w-]+)?\\.xml', headers: { 'Cache-Control': 'public, max-age=0, s-maxage=3600, must-revalidate' }, continue: true }, { src: '/(.*)\\.html', headers: { 'Cache-Control': 'public, max-age=3600, s-maxage=3600' }, continue: true }];
// 프리렌더된 파일이나 API가 없는 주소는 홈 화면(200)이 아니라 진짜 404로 응답합니다.
// 예전에는 모든 미지 주소가 홈 HTML과 홈 canonical을 받아 검색엔진이 '홈과 같은 페이지'(soft 404)로 분류했습니다.
async function main() { const redirectRoutes = dedupeRoutes([...extraRedirects, ...loadRedirectsFromVercelJson(), ...(await buildGuideCanonicalRedirects()), ...buildDeletedUrlRedirects()]); const config = { version: 3, routes: [...redirectRoutes, ...headers, { src: '^/yearly-fortune/[0-9]{4}-[0-9]{2}-[0-9]{2}$', dest: '/yearly-fortune-detail' }, { handle: 'filesystem' }, // 빌드 시점에 생성되지 않은 신규 DB 상세 페이지도 SPA에서 열 수 있도록 기존 동작을 보존합니다.
      { src: '^/(?:dream|dictionary|guide)/[^/]+$', dest: '/index.html' }, { src: '/.*', status: 404, dest: '/404.html' }] }; fs.writeFileSync(path.join(outDir, 'config.json'), JSON.stringify(config, null, 2)); console.log(`✅ Generated .vercel/output/config.json with ${redirectRoutes.length} redirects`); console.log('🎉 Vercel Build Output API structure ready!'); }
main().catch((error) => { console.error('❌ Failed to build Vercel output:', error instanceof Error ? error.message : error); process.exit(1); });
