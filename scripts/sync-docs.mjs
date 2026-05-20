#!/usr/bin/env node
// Sync docs/ from the converge framework repo into src/content/docs/ for Starlight.
//
// 1. Download the converge repo tarball (no GitHub auth needed; one HTTPS request).
// 2. Extract only the docs/ tree from it.
// 3. Read _ia.json and resolve `kind: "glob"` entries against the extracted tree.
// 4. Rewrite markdown links so the resulting files render correctly under /docs/.
// 5. Write everything to src/content/docs/ and persist the IA at src/.content/docs-ia.json.

import { mkdir, rm, writeFile, readFile, readdir, stat } from 'node:fs/promises';
import { createGunzip } from 'node:zlib';
import { Buffer } from 'node:buffer';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = 'openplaybooks-dev/converge';
const REF = 'main';
const TARBALL_URL = `https://codeload.github.com/${REPO}/tar.gz/${REF}`;

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT_DIR = join(ROOT, 'src', 'content', 'docs');
const IA_OUT = join(ROOT, 'src', '.content', 'docs-ia.json');
const REDIRECTS_OUT = join(ROOT, 'src', '.content', 'docs-redirects.json');
const PUBLIC_REDIRECTS_OUT = join(ROOT, 'public', '_redirects');

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

// Minimal tar (ustar) parser. GitHub tarballs are gzipped ustar.
// Returns array of { name, contents (Buffer), type } for regular files in docs/.
function parseTar(buf) {
  const entries = [];
  let offset = 0;
  let longName = null;
  while (offset + 512 <= buf.length) {
    const header = buf.subarray(offset, offset + 512);
    if (header[0] === 0) break;
    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const sizeStr = header.subarray(124, 124 + 12).toString('utf8').replace(/\0.*$/, '').trim();
    const size = parseInt(sizeStr, 8) || 0;
    const typeFlag = String.fromCharCode(header[156]);
    const dataStart = offset + 512;
    const dataEnd = dataStart + size;
    if (typeFlag === 'L') {
      longName = buf.subarray(dataStart, dataEnd).toString('utf8').replace(/\0.*$/, '');
    } else if (typeFlag === '0' || typeFlag === '\0' || typeFlag === '') {
      const fullName = longName ?? name;
      longName = null;
      entries.push({ name: fullName, contents: buf.subarray(dataStart, dataEnd) });
    } else {
      longName = null;
    }
    offset = dataEnd + (512 - (size % 512)) % 512;
  }
  return entries;
}

async function fetchTarball() {
  console.log(`→ fetching ${TARBALL_URL}`);
  const res = await fetch(TARBALL_URL, { headers: { 'user-agent': 'converge-landing-sync' } });
  if (!res.ok) throw new Error(`tarball fetch failed: ${res.status} ${res.statusText}`);
  const gunzip = createGunzip();
  const reader = res.body.getReader();
  (async () => {
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        gunzip.write(value);
      }
    } finally {
      gunzip.end();
    }
  })();
  const tarBuf = await streamToBuffer(gunzip);
  return parseTar(tarBuf);
}

// Convert a markdown link target to a Starlight-friendly /docs/... URL.
// - Bare absolute paths starting with /docs/...md → strip .md
// - Paths starting with /something/... that look like docs slugs → /docs/something/...
// - Relative ./foo or ../bar (no scheme) → resolved relative to current file's slug, prefixed /docs/
// - External (http(s)://, mailto:, anchors #foo) → untouched
function rewriteLink(href, currentSlug) {
  if (!href) return href;
  const m = href.match(/^([^#?]*)([#?].*)?$/);
  const path = m[1];
  const suffix = m[2] ?? '';
  if (!path || /^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')) return href;
  if (path.startsWith('#')) return href;

  let normalized = path;

  // strip trailing .md / .mdx; Starlight uses extensionless URLs
  normalized = normalized.replace(/\.mdx?($|\/)/i, '$1');

  if (normalized.startsWith('/docs/')) {
    return normalized + suffix;
  }
  if (normalized.startsWith('/')) {
    // Upstream uses absolute paths like /concepts/foo — these target docs subtree.
    return '/docs' + normalized + suffix;
  }

  // Relative path. Resolve against the directory of currentSlug.
  // currentSlug already starts with "docs/" so we just root it at "/".
  const baseDir = posix.dirname('/' + currentSlug);
  const joined = posix.normalize(posix.join(baseDir, normalized));
  return joined + suffix;
}

function rewriteMarkdownBody(body, slug) {
  // [text](href) — exclude image alt
  return body.replace(/(\]\()([^)]+)(\))/g, (_full, open, href, close) => {
    return open + rewriteLink(href.trim(), slug) + close;
  });
}

function titleFromSlug(slug) {
  const last = slug.split('/').pop() ?? slug;
  return last
    .replace(/^\d+[-_.]/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
}

// Starlight requires `title` in frontmatter. If a doc has no frontmatter, prepend one
// using the first H1 (and strip the H1 so it doesn't render twice). If frontmatter
// exists but lacks `title`, inject it.
function ensureFrontmatter(body, slug) {
  const hasFrontmatter = /^---\r?\n/.test(body);
  if (hasFrontmatter) {
    const close = body.indexOf('\n---', 4);
    if (close > 0) {
      const block = body.slice(0, close + 4);
      if (/\btitle\s*:/.test(block)) return body;
      const titleLine = `title: "${titleFromSlug(slug).replace(/"/g, '\\"')}"\n`;
      return body.slice(0, 4) + titleLine + body.slice(4);
    }
  }
  const h1Match = body.match(/^#\s+(.+?)\s*$/m);
  const title = (h1Match ? h1Match[1] : titleFromSlug(slug)).replace(/"/g, '\\"');
  const cleaned = h1Match ? body.replace(h1Match[0] + '\n', '') : body;
  return `---\ntitle: "${title}"\n---\n${cleaned}`;
}

// Convert "docs/getting-started/why-converge.md" → slug "docs/getting-started/why-converge".
// We keep the "docs/" prefix on the slug so Starlight emits routes under /docs/.
function pathToSlug(docsRelPath) {
  return docsRelPath.replace(/\.mdx?$/i, '');
}

function isMarkdown(name) {
  return /\.mdx?$/i.test(name);
}

// Resolve _ia.json `kind: "glob"` entries against the extracted file list.
function resolveGlobs(ia, allDocsPaths) {
  const out = JSON.parse(JSON.stringify(ia));
  for (const group of out.groups) {
    const expanded = [];
    for (const page of group.pages) {
      if (page.kind === 'page') {
        expanded.push(page);
      } else if (page.kind === 'glob' && page.glob) {
        const prefix = page.glob.replace(/\/\*+$/, '/');
        const matches = allDocsPaths
          .filter(p => p.startsWith(prefix) && isMarkdown(p))
          .map(p => pathToSlug(p));
        if (page.sort === 'numeric') {
          matches.sort((a, b) => {
            const na = parseInt(a.split('/').pop(), 10);
            const nb = parseInt(b.split('/').pop(), 10);
            if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
            return a.localeCompare(b);
          });
        } else {
          matches.sort();
        }
        expanded.push({
          kind: 'group',
          label: page.label ?? group.label,
          pages: matches.map(slug => ({ kind: 'page', slug, title: slug.split('/').pop() })),
        });
      }
    }
    group.pages = expanded;
  }
  return out;
}

async function main() {
  const entries = await fetchTarball();
  // Strip the leading "converge-<sha>/" prefix that GitHub adds.
  const stripped = entries
    .map(e => {
      const idx = e.name.indexOf('/');
      return idx >= 0 ? { name: e.name.slice(idx + 1), contents: e.contents } : null;
    })
    .filter(Boolean);

  const docsEntries = stripped.filter(e => e.name.startsWith('docs/'));
  if (docsEntries.length === 0) throw new Error('no docs/ entries in tarball');
  console.log(`→ found ${docsEntries.length} entries under docs/`);

  const allDocsPaths = docsEntries.map(e => e.name);

  // Locate _ia.json
  const iaEntry = docsEntries.find(e => e.name === 'docs/_ia.json');
  if (!iaEntry) throw new Error('docs/_ia.json missing');
  const ia = JSON.parse(iaEntry.contents.toString('utf8'));

  const redirectsEntry = docsEntries.find(e => e.name === 'docs/_redirects.json');
  const redirects = redirectsEntry ? JSON.parse(redirectsEntry.contents.toString('utf8')) : { redirects: [] };

  // Wipe the output dir for a clean sync.
  await rm(OUT_DIR, { recursive: true, force: true });
  await mkdir(OUT_DIR, { recursive: true });

  let written = 0;
  for (const entry of docsEntries) {
    if (!isMarkdown(entry.name)) continue;
    const slug = pathToSlug(entry.name);
    const outPath = join(OUT_DIR, slug + '.md');
    await mkdir(dirname(outPath), { recursive: true });
    const body = entry.contents.toString('utf8');
    const withFrontmatter = ensureFrontmatter(body, slug);
    const rewritten = rewriteMarkdownBody(withFrontmatter, slug);
    await writeFile(outPath, rewritten, 'utf8');
    written += 1;
  }

  const resolvedIa = resolveGlobs(ia, allDocsPaths);
  await mkdir(dirname(IA_OUT), { recursive: true });
  await writeFile(IA_OUT, JSON.stringify(resolvedIa, null, 2), 'utf8');
  await writeFile(REDIRECTS_OUT, JSON.stringify(redirects, null, 2), 'utf8');

  // Render Cloudflare Pages _redirects file from the canonical JSON.
  const header = `# Generated by scripts/sync-docs.mjs from docs/_redirects.json upstream.
# Do not edit manually — regenerate via \`pnpm sync-docs\`.

# Canonical /docs root:
/docs                  /docs/getting-started/why-converge   301
/docs/                 /docs/getting-started/why-converge   301

# Legacy aliases from docs/_redirects.json:
`;
  const body = (redirects.redirects ?? [])
    .map(r => `${r.from.padEnd(40)} ${r.to.padEnd(40)} ${r.code}`)
    .join('\n');
  await writeFile(PUBLIC_REDIRECTS_OUT, header + body + '\n', 'utf8');

  console.log(`✓ wrote ${written} markdown files to ${OUT_DIR}`);
  console.log(`✓ wrote IA manifest to ${IA_OUT}`);
  console.log(`✓ wrote redirects to ${REDIRECTS_OUT}`);
  console.log(`✓ wrote Cloudflare _redirects to ${PUBLIC_REDIRECTS_OUT}`);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
