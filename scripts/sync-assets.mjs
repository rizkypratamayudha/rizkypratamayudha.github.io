/**
 * Syncs GitHub Issues CMS assets & data at build time:
 *  - Compresses images (avatar, skills, projects) to WebP under public/assets/cms/
 *  - Mirrors CV PDF locally under public/assets/cms/
 *  - Writes public/assets/cms/asset-map.json for runtime URL remapping
 *  - Writes public/assets/cms/snapshot.json for Astro build-time SEO pre-rendering
 *  - Generates public/assets/cms/og-image.png (1200x630) for social share previews
 *
 * Safe to run repeatedly: existing files are reused from disk/cache.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'assets', 'cms');
const MAP_PATH = path.join(OUT_DIR, 'asset-map.json');
const SNAPSHOT_PATH = path.join(OUT_DIR, 'snapshot.json');
const OG_PATH = path.join(OUT_DIR, 'og-image.png');

const REPO = 'rizkypratamayudha/rizkypratamayudha.github.io';
const API_URL = `https://api.github.com/repos/${REPO}/issues?state=closed&per_page=100`;
const DEFAULT_WHATSAPP = '6282234052425';
const CONCURRENCY = 5;

const PRESETS = {
  avatar: { width: 256, height: 256, fit: 'cover', quality: 82 },
  skill: { width: 72, height: 72, fit: 'inside', quality: 85 },
  project: { width: 1200, height: 900, fit: 'inside', quality: 80 },
};

function hashUrl(url) {
  return crypto.createHash('sha1').update(url).digest('hex').slice(0, 12);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanValue(val) {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return trimmed.toLowerCase() === '_no response_' ? '' : trimmed;
}

function parseMarkdownBody(body) {
  if (!body) return {};
  const data = {};
  for (const sec of body.split('###')) {
    const lines = sec.trim().split(/\r?\n/);
    if (lines.length === 0) continue;
    const rawHeader = lines[0].trim().toLowerCase();
    if (!rawHeader) continue;
    const content = lines.slice(1).join('\n').trim();
    data[rawHeader] = content;
    data[rawHeader.replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_')] = content;
    data[rawHeader.replace(/[^a-z0-9_]/g, '_')] = content;
  }
  return data;
}

function extractUrl(text) {
  const cleaned = cleanValue(text);
  if (!cleaned) return '';
  const md = cleaned.match(/\((https?:\/\/[^\s)]+)\)/);
  if (md?.[1]) return md[1];
  const src = cleaned.match(/src=["']([^"']+)["']/i);
  if (src?.[1]) return src[1];
  const raw = cleaned.match(/https?:\/\/[^\s"'<>)]+/);
  if (raw?.[0]) return raw[0];
  return '';
}

function extractAllUrls(text) {
  const cleaned = cleanValue(text);
  if (!cleaned) return [];
  const urls = [];
  const add = (u) => {
    if (u && /^https?:\/\//i.test(u) && !urls.includes(u)) urls.push(u);
  };
  let m;
  const mdImg = /!\[.*?\]\((https?:\/\/[^\s)]+)\)/g;
  while ((m = mdImg.exec(cleaned)) !== null) add(m[1]);
  const link = /\[.*?\]\((https?:\/\/[^\s)]+)\)/g;
  while ((m = link.exec(cleaned)) !== null) add(m[1]);
  const src = /src=["']([^"']+)["']/gi;
  while ((m = src.exec(cleaned)) !== null) add(m[1]);
  if (urls.length === 0) {
    const raw = /https?:\/\/[^\s"'<>)]+/g;
    while ((m = raw.exec(cleaned)) !== null) add(m[0]);
  }
  return urls;
}

function safeJsonArray(raw) {
  const cleaned = cleanValue(raw);
  if (!cleaned) return [];
  const unfenced = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const parsed = JSON.parse(unfenced);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function isImageCandidate(url) {
  return (
    url.includes('github.com/user-attachments/assets/') ||
    url.includes('githubusercontent.com/') ||
    /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url)
  );
}

function parseIssues(rawIssues) {
  const issues = [...rawIssues]
    .filter((issue) => issue && !issue.pull_request)
    .sort((a, b) => {
      const tA = Date.parse(a.updated_at || a.created_at || '') || 0;
      const tB = Date.parse(b.updated_at || b.created_at || '') || 0;
      return tB - tA;
    });

  const projects = [];
  const experienceIssues = [];
  const skills = { backend: [], frontend: [], mobile: [], tools: [] };
  let about = null;
  const assetJobs = new Map();
  let cvUrl = '';

  const addJob = (url, kind) => {
    if (!url || !isImageCandidate(url)) return;
    if (!assetJobs.has(url)) assetJobs.set(url, { url, kind });
  };

  for (const issue of issues) {
    const labels = (issue.labels || []).map((l) => (l?.name || '').toLowerCase());
    const rawTitle = issue.title || '';
    const titleLower = rawTitle.toLowerCase();
    const meta = parseMarkdownBody(issue.body || '');

    const isProject =
      labels.includes('project') || titleLower.includes('[project]') || titleLower.startsWith('project:');
    const isSkill =
      labels.includes('skill') || titleLower.includes('[skill]') || titleLower.startsWith('skill:');
    const isAbout =
      labels.includes('about') || titleLower.includes('[about]') || titleLower.startsWith('about:');
    const isExperience =
      labels.includes('experience') ||
      titleLower.includes('[experience]') ||
      titleLower.startsWith('experience:');

    if (isProject) {
      const rawImages =
        meta.images || meta.image || meta.screenshots || meta.images___screenshots || meta['images / screenshots'] || issue.body || '';
      const images = extractAllUrls(rawImages);
      images.forEach((u) => addJob(u, 'project'));
      const techRaw = cleanValue(meta.technologies);
      const statusRaw = cleanValue(meta.status).toLowerCase();

      projects.push({
        id: issue.number,
        title: rawTitle.replace(/^\[project\]\s*/i, '').replace(/^project:\s*/i, '').trim() || `Project #${issue.number}`,
        description: cleanValue(meta.description),
        tech: techRaw ? techRaw.split(',').map(cleanValue).filter(Boolean) : [],
        images,
        image: images[0] || '',
        github: extractUrl(meta.github_link || '') || '#',
        demo: extractUrl(meta.live_demo || '') || '#',
        status: statusRaw === 'in-progress' ? 'in-progress' : 'completed',
      });
    } else if (isSkill) {
      const category =
        cleanValue(meta.category || 'backend').toLowerCase().replace(/[`\r\n]/g, '').trim() || 'backend';
      const iconRaw =
        meta.icon || meta.image || meta.icon_image || meta.icon___image || meta['icon / image'] || '';
      const iconUrl = extractUrl(iconRaw);
      if (iconUrl) addJob(iconUrl, 'skill');
      if (!skills[category]) skills[category] = [];
      skills[category].push({
        name: rawTitle.replace(/^\[skill\]\s*/i, '').replace(/^skill:\s*/i, '').trim(),
        color: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(cleanValue(meta.color))
          ? cleanValue(meta.color)
          : '#007acc',
        icon: iconUrl,
      });
    } else if (isExperience) {
      const techRaw =
        meta['technologies used (opsional)'] ||
        meta.technologies_used_opsional ||
        meta.technologies_used ||
        meta.technologies ||
        meta.tech ||
        '';
      const desc =
        meta['description / responsibilities'] ||
        meta.description_responsibilities ||
        meta.description___responsibilities ||
        meta.description ||
        '';
      const role =
        cleanValue(meta['role / title'] || meta.role_title || meta.role___title || meta.role) ||
        rawTitle.replace(/^\[experience\]\s*/i, '').replace(/^experience:\s*/i, '').trim();
      const company = cleanValue(meta['company name'] || meta.company_name || meta.company);
      const location = cleanValue(meta['location (opsional)'] || meta.location_opsional || meta.location);

      experienceIssues.push({
        role,
        company,
        period: cleanValue(meta.period),
        location,
        description: cleanValue(desc),
        technologies: cleanValue(techRaw) ? cleanValue(techRaw).split(',').map(cleanValue).filter(Boolean) : [],
      });
    } else if (isAbout && !about) {
      const avatar = extractUrl(meta.avatar || '');
      const cv = extractUrl(meta.cv || '');
      if (avatar) addJob(avatar, 'avatar');
      if (cv && /^https?:\/\//i.test(cv)) cvUrl = cv;
      const phone = cleanValue(meta.whatsapp).replace(/[^0-9]/g, '');

      about = {
        name: rawTitle.replace(/^\[about\]\s*/i, '').replace(/^about:\s*/i, '').trim() || 'Rizky Pratama Yudha',
        title: cleanValue(meta.title),
        description: cleanValue(meta.description),
        bio: cleanValue(meta.biography),
        location: cleanValue(meta.location),
        education: cleanValue(meta.education),
        email: cleanValue(meta.email),
        whatsapp: phone.length >= 6 ? phone : DEFAULT_WHATSAPP,
        github: cleanValue(meta.github) || `https://github.com/${REPO}`,
        avatar,
        cv: cv || '#',
        education_timeline: safeJsonArray(meta.education_timeline),
        work_experience: safeJsonArray(meta.work_experience),
      };
    }
  }

  return {
    about,
    experiences: [...experienceIssues, ...(about?.work_experience || [])],
    skills,
    projects,
    assetJobs: [...assetJobs.values()],
    cvUrl,
  };
}

async function fileExists(filePath) {
  try {
    const stat = await fs.stat(filePath);
    return stat.size > 0;
  } catch {
    return false;
  }
}

async function runPool(items, limit, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      await worker(items[index++]);
    }
  });
  await Promise.all(runners);
}

async function generateOgImage(sharp, about, projectCount, skillCount) {
  const name = escapeXml(about?.name || 'Rizky Pratama Yudha');
  const title = escapeXml(about?.title || 'Software Engineer');
  const loc = escapeXml(about?.location || 'Indonesia');
  const svg = `
    <svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#0e1117"/>
          <stop offset="60%" stop-color="#151b2b"/>
          <stop offset="100%" stop-color="#0f172a"/>
        </linearGradient>
        <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#818cf8"/>
          <stop offset="50%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#2dd4bf"/>
        </linearGradient>
      </defs>
      <rect width="1200" height="630" fill="url(#bg)"/>
      <circle cx="960" cy="315" r="220" fill="none" stroke="#6366f1" stroke-opacity="0.22" stroke-width="2"/>
      <circle cx="960" cy="315" r="150" fill="none" stroke="#2dd4bf" stroke-opacity="0.2" stroke-width="1.5"/>
      <polygon points="960,130 1120,240 1120,390 960,500 800,390 800,240" fill="none" stroke="#818cf8" stroke-opacity="0.32" stroke-width="2"/>
      <rect x="64" y="64" width="1072" height="502" rx="22" fill="#1e1e1e" fill-opacity="0.88" stroke="#ffffff" stroke-opacity="0.1"/>
      <rect x="64" y="64" width="1072" height="44" rx="22" fill="#252526"/>
      <rect x="64" y="88" width="1072" height="20" fill="#252526"/>
      <circle cx="96" cy="86" r="6" fill="#ff5f56"/>
      <circle cx="118" cy="86" r="6" fill="#ffbd2e"/>
      <circle cx="140" cy="86" r="6" fill="#27c93f"/>
      <text x="170" y="91" font-family="monospace" font-size="14" fill="#94a3b8">rizkypratamayudha.github.io — index.html</text>
      <text x="116" y="210" font-family="monospace" font-size="20" fill="#2dd4bf">&gt; Available for Projects</text>
      <text x="116" y="295" font-family="sans-serif" font-size="56" font-weight="700" fill="url(#accent)">${name}</text>
      <text x="116" y="352" font-family="sans-serif" font-size="28" fill="#cbd5e1">${title}</text>
      <text x="116" y="402" font-family="monospace" font-size="18" fill="#94a3b8">${loc}</text>
      <rect x="116" y="446" width="190" height="46" rx="12" fill="#6366f1" fill-opacity="0.22" stroke="#818cf8" stroke-opacity="0.45"/>
      <text x="211" y="476" text-anchor="middle" font-family="monospace" font-size="17" fill="#c7d2fe">${projectCount} Projects</text>
      <rect x="324" y="446" width="170" height="46" rx="12" fill="#14b8a6" fill-opacity="0.18" stroke="#2dd4bf" stroke-opacity="0.45"/>
      <text x="409" y="476" text-anchor="middle" font-family="monospace" font-size="17" fill="#99f6e4">${skillCount} Skills</text>
      <text x="1084" y="532" text-anchor="end" font-family="monospace" font-size="15" fill="#64748b">VS Code Portfolio · Astro · Three.js</text>
    </svg>
  `;

  await sharp(Buffer.from(svg)).png({ quality: 90 }).toFile(OG_PATH);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let sharp = null;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.warn('[sync-assets] sharp not available — skipping image compression.');
  }

  let existingMap = {};
  try {
    existingMap = JSON.parse(await fs.readFile(MAP_PATH, 'utf8'));
  } catch {
    existingMap = {};
  }

  const headers = { Accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  let issues = [];
  try {
    const res = await fetch(API_URL, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    issues = await res.json();
  } catch (err) {
    console.warn(`[sync-assets] Failed to fetch GitHub issues (${err.message}). Keeping existing assets.`);
    if (!(await fileExists(MAP_PATH))) await fs.writeFile(MAP_PATH, '{}\n', 'utf8');
    return;
  }

  const parsed = parseIssues(issues);
  console.log(`[sync-assets] Found ${parsed.assetJobs.length} image asset(s) across ${issues.length} closed issues.`);

  const nextMap = {};
  let totalRawBytes = 0;
  let totalOptBytes = 0;
  let downloaded = 0;
  let reused = 0;
  let skipped = 0;

  if (sharp) {
    await runPool(parsed.assetJobs, CONCURRENCY, async ({ url, kind }) => {
      const filename = `${kind}-${hashUrl(url)}.webp`;
      const localRel = `/assets/cms/${filename}`;
      const localAbs = path.join(OUT_DIR, filename);

      if (await fileExists(localAbs)) {
        nextMap[url] = localRel;
        const size = (await fs.stat(localAbs)).size;
        totalOptBytes += size;
        reused++;
        return;
      }

      try {
        const res = await fetch(url, { redirect: 'follow' });
        if (!res.ok) {
          skipped++;
          return;
        }
        const ct = (res.headers.get('content-type') || '').toLowerCase();
        if (!ct.startsWith('image/') || ct.includes('svg')) {
          if (existingMap[url]) nextMap[url] = existingMap[url];
          skipped++;
          return;
        }
        const raw = Buffer.from(await res.arrayBuffer());
        totalRawBytes += raw.byteLength;
        const preset = PRESETS[kind] || PRESETS.project;
        const optimized = await sharp(raw)
          .rotate()
          .resize(preset.width, preset.height, { fit: preset.fit, withoutEnlargement: true })
          .webp({ quality: preset.quality, effort: 5 })
          .toBuffer();
        await fs.writeFile(localAbs, optimized);
        nextMap[url] = localRel;
        totalOptBytes += optimized.byteLength;
        downloaded++;
      } catch (err) {
        console.warn(`[sync-assets] Image failed (${url.slice(0, 60)}): ${err.message}`);
        if (existingMap[url]) nextMap[url] = existingMap[url];
        skipped++;
      }
    });
  }

  // Mirror CV PDF locally so downloading CV is instant and cached
  if (parsed.cvUrl) {
    const cvFile = `cv-${hashUrl(parsed.cvUrl)}.pdf`;
    const cvRel = `/assets/cms/${cvFile}`;
    const cvAbs = path.join(OUT_DIR, cvFile);
    if (await fileExists(cvAbs)) {
      nextMap[parsed.cvUrl] = cvRel;
      console.log(`[sync-assets] CV PDF cached: ${cvFile}`);
    } else {
      try {
        const res = await fetch(parsed.cvUrl, { redirect: 'follow' });
        if (res.ok && (res.headers.get('content-type') || '').toLowerCase().includes('pdf')) {
          const pdfBuf = Buffer.from(await res.arrayBuffer());
          await fs.writeFile(cvAbs, pdfBuf);
          nextMap[parsed.cvUrl] = cvRel;
          console.log(`[sync-assets] CV PDF mirrored: ${(pdfBuf.byteLength / 1024).toFixed(0)}KB -> ${cvFile}`);
        }
      } catch (err) {
        console.warn(`[sync-assets] CV PDF mirror skipped: ${err.message}`);
      }
    }
  }

  const resolve = (u) => (u && nextMap[u] ? nextMap[u] : u);

  // Build SEO/SSR snapshot with mapped local URLs
  const snapshot = {
    generatedAt: new Date().toISOString(),
    about: parsed.about
      ? {
          ...parsed.about,
          avatar: resolve(parsed.about.avatar),
          cv: resolve(parsed.about.cv),
        }
      : null,
    experiences: parsed.experiences,
    skills: Object.fromEntries(
      Object.entries(parsed.skills).map(([cat, list]) => [
        cat,
        list.map((s) => ({ ...s, icon: resolve(s.icon) })),
      ])
    ),
    projects: parsed.projects.map((p) => {
      const mappedImages = p.images.map(resolve);
      return { ...p, images: mappedImages, image: mappedImages[0] || '' };
    }),
  };

  const sortedMap = Object.fromEntries(Object.entries(nextMap).sort(([a], [b]) => a.localeCompare(b)));
  await fs.writeFile(MAP_PATH, JSON.stringify(sortedMap, null, 2) + '\n', 'utf8');
  await fs.writeFile(SNAPSHOT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');

  const totalSkills = Object.values(snapshot.skills).flat().length;
  if (sharp) {
    try {
      await generateOgImage(sharp, snapshot.about, snapshot.projects.length, totalSkills);
      console.log('[sync-assets] Generated public/assets/cms/og-image.png (1200x630).');
    } catch (err) {
      console.warn(`[sync-assets] OG image generation skipped: ${err.message}`);
    }
  }

  console.log(
    `[sync-assets] Done: ${downloaded} optimized, ${reused} cached, ${skipped} skipped. ` +
      (totalRawBytes > 0
        ? `New images: ${(totalRawBytes / 1024 / 1024).toFixed(2)}MB -> ${(totalOptBytes / 1024 / 1024).toFixed(2)}MB total.`
        : `Total local WebP size: ${(totalOptBytes / 1024 / 1024).toFixed(2)}MB.`)
  );
}

main().catch((err) => {
  console.error('[sync-assets] Fatal error:', err);
  process.exit(1);
});
