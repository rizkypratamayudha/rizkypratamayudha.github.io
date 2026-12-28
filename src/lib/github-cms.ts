import { cleanIssueValue, sanitizeColor, sanitizePhone, sanitizeUrl } from './sanitize';

let runtimeAssetMap: Record<string, string> = {};
let assetMapLoaded = false;

async function ensureAssetMapLoaded(): Promise<void> {
  if (assetMapLoaded) return;
  assetMapLoaded = true;
  try {
    const res = await fetch('/assets/cms/asset-map.json');
    if (res.ok) {
      const json = await res.json();
      if (json && typeof json === 'object') {
        runtimeAssetMap = json as Record<string, string>;
      }
    }
  } catch {
    // Optional optimization manifest — safely fall back to remote URLs.
  }
}

export function resolveAssetUrl(url: string): string {
  if (!url) return '';
  const mapped = runtimeAssetMap[url];
  if (mapped && mapped.startsWith('/assets/cms/')) {
    return mapped;
  }
  return url;
}

export const GITHUB_REPO_OWNER = 'rizkypratamayudha';
export const GITHUB_REPO_NAME = 'rizkypratamayudha.github.io';
export const GITHUB_REPO_FULL = `${GITHUB_REPO_OWNER}/${GITHUB_REPO_NAME}`;
export const GITHUB_REPO_URL = `https://github.com/${GITHUB_REPO_FULL}`;
export const GITHUB_ISSUES_URL = `${GITHUB_REPO_URL}/issues`;
export const GITHUB_ISSUES_API = `https://api.github.com/repos/${GITHUB_REPO_FULL}/issues?state=closed&per_page=100`;

export const DEFAULT_WHATSAPP = '6282234052425';

const CACHE_KEY = `portfolio_gh_issues_cache_v2_${GITHUB_REPO_NAME}`;
const CACHE_TIME_KEY = `portfolio_gh_issues_time_v2_${GITHUB_REPO_NAME}`;
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export interface EducationItem {
  period: string;
  institution: string;
  major: string;
  description: string;
}

export interface WorkExperience {
  role: string;
  company: string;
  period: string;
  location: string;
  description: string;
  technologies: string[];
}

export interface AboutData {
  name: string;
  title: string;
  description: string;
  bio: string;
  location: string;
  education: string;
  email: string;
  whatsapp: string;
  github: string;
  avatar: string;
  cv: string;
  education_timeline: EducationItem[];
  work_experience: WorkExperience[];
}

export interface SkillItem {
  name: string;
  color: string;
  icon: string;
}

export type SkillsMap = Record<string, SkillItem[]>;

export interface ProjectItem {
  id: number;
  title: string;
  description: string;
  tech: string[];
  images: string[];
  image: string;
  github: string;
  demo: string;
  status: 'completed' | 'in-progress';
}

export interface PortfolioData {
  about: AboutData | null;
  experiences: WorkExperience[];
  skills: SkillsMap;
  projects: ProjectItem[];
}

export interface SyncResult {
  data: PortfolioData;
  source: 'network' | 'cache' | 'cache-fallback' | 'error';
  issueCount: number;
  error?: string;
}

interface GitHubIssue {
  number: number;
  title?: string;
  body?: string | null;
  created_at?: string;
  updated_at?: string;
  pull_request?: unknown;
  labels?: Array<{ name?: string }>;
}

export function parseMarkdownBody(body: string): Record<string, string> {
  if (!body) return {};
  const data: Record<string, string> = {};
  const sections = body.split('###');

  for (const sec of sections) {
    const lines = sec.trim().split(/\r?\n/);
    if (lines.length === 0) continue;

    const rawHeader = lines[0].trim().toLowerCase();
    if (!rawHeader) continue;

    const content = lines.slice(1).join('\n').trim();
    const singleUnderscore = rawHeader.replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_');
    const multiUnderscore = rawHeader.replace(/[^a-z0-9_]/g, '_');

    data[rawHeader] = content;
    data[singleUnderscore] = content;
    data[multiUnderscore] = content;
  }

  return data;
}

export function extractUrl(text: string): string {
  const cleaned = cleanIssueValue(text);
  if (!cleaned) return '';

  const mdMatch = cleaned.match(/\((https?:\/\/[^\s)]+)\)/);
  if (mdMatch?.[1]) return sanitizeUrl(mdMatch[1], '');

  const srcMatch = cleaned.match(/src=["']([^"']+)["']/i);
  if (srcMatch?.[1]) return sanitizeUrl(srcMatch[1], '');

  const rawMatch = cleaned.match(/https?:\/\/[^\s"'<>)]+/);
  if (rawMatch?.[0]) return sanitizeUrl(rawMatch[0], '');

  return sanitizeUrl(cleaned, '');
}

export function extractAllUrls(text: string): string[] {
  const cleaned = cleanIssueValue(text);
  if (!cleaned) return [];

  const urls: string[] = [];
  const pushUnique = (raw: string) => {
    const safe = sanitizeUrl(raw, '');
    if (safe && !urls.includes(safe)) {
      urls.push(safe);
    }
  };

  const mdImgRegex = /!\[.*?\]\((https?:\/\/[^\s)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdImgRegex.exec(cleaned)) !== null) {
    if (match[1]) pushUnique(match[1]);
  }

  const linkRegex = /\[.*?\]\((https?:\/\/[^\s)]+)\)/g;
  while ((match = linkRegex.exec(cleaned)) !== null) {
    if (match[1]) pushUnique(match[1]);
  }

  const srcRegex = /src=["']([^"']+)["']/gi;
  while ((match = srcRegex.exec(cleaned)) !== null) {
    if (match[1]) pushUnique(match[1]);
  }

  if (urls.length === 0) {
    const rawRegex = /https?:\/\/[^\s"'<>)]+/g;
    while ((match = rawRegex.exec(cleaned)) !== null) {
      if (match[0]) pushUnique(match[0]);
    }
  }

  return urls;
}

function safeJsonArray<T>(raw: string | undefined): T[] {
  const cleaned = cleanIssueValue(raw);
  if (!cleaned) return [];

  // Strip optional markdown code fences around JSON blocks
  const unfenced = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  try {
    const parsed = JSON.parse(unfenced);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

export function parseIssuesToPortfolio(rawIssues: GitHubIssue[]): PortfolioData {
  // Sort newest-first so the latest closed [About] issue always wins.
  const issues = [...rawIssues]
    .filter((issue) => issue && !issue.pull_request)
    .sort((a, b) => {
      const timeA = Date.parse(a.updated_at || a.created_at || '') || 0;
      const timeB = Date.parse(b.updated_at || b.created_at || '') || 0;
      return timeB - timeA;
    });

  const projects: ProjectItem[] = [];
  const experienceIssues: WorkExperience[] = [];
  const skills: SkillsMap = {
    backend: [],
    frontend: [],
    mobile: [],
    tools: [],
  };
  let about: AboutData | null = null;

  for (const issue of issues) {
    const labels = (issue.labels || []).map((l) => (l?.name || '').toLowerCase());
    const rawTitle = issue.title || '';
    const titleLower = rawTitle.toLowerCase();
    const metadata = parseMarkdownBody(issue.body || '');

    const isProject =
      labels.includes('project') ||
      titleLower.includes('[project]') ||
      titleLower.startsWith('project:');
    const isSkill =
      labels.includes('skill') ||
      titleLower.includes('[skill]') ||
      titleLower.startsWith('skill:');
    const isAbout =
      labels.includes('about') ||
      titleLower.includes('[about]') ||
      titleLower.startsWith('about:');
    const isExperience =
      labels.includes('experience') ||
      titleLower.includes('[experience]') ||
      titleLower.startsWith('experience:');

    if (isProject) {
      const rawImages =
        metadata.images ||
        metadata.image ||
        metadata.screenshots ||
        metadata.images___screenshots ||
        metadata['images / screenshots'] ||
        issue.body ||
        '';
      const extractedImages = extractAllUrls(rawImages).map(resolveAssetUrl);
      const techRaw = cleanIssueValue(metadata.technologies);
      const statusRaw = cleanIssueValue(metadata.status).toLowerCase();

      projects.push({
        id: issue.number,
        title: rawTitle.replace(/^\[project\]\s*/i, '').replace(/^project:\s*/i, '').trim() || `Project #${issue.number}`,
        description: cleanIssueValue(metadata.description),
        tech: techRaw
          ? techRaw
              .split(',')
              .map((t) => cleanIssueValue(t))
              .filter(Boolean)
          : [],
        images: extractedImages,
        image: extractedImages[0] || '',
        github: extractUrl(metadata.github_link || '') || '#',
        demo: extractUrl(metadata.live_demo || '') || '#',
        status: statusRaw === 'in-progress' ? 'in-progress' : 'completed',
      });
    } else if (isSkill) {
      const category =
        cleanIssueValue(metadata.category || 'backend')
          .toLowerCase()
          .replace(/[`\r\n]/g, '')
          .trim() || 'backend';
      const iconRaw =
        metadata.icon ||
        metadata.image ||
        metadata.icon_image ||
        metadata.icon___image ||
        metadata['icon / image'] ||
        '';

      if (!skills[category]) {
        skills[category] = [];
      }

      skills[category].push({
        name: rawTitle.replace(/^\[skill\]\s*/i, '').replace(/^skill:\s*/i, '').trim(),
        color: sanitizeColor(cleanIssueValue(metadata.color), '#007acc'),
        icon: resolveAssetUrl(extractUrl(iconRaw)),
      });
    } else if (isExperience) {
      const techRaw =
        metadata['technologies used (opsional)'] ||
        metadata.technologies_used_opsional ||
        metadata.technologies_used ||
        metadata.technologies ||
        metadata.tech ||
        '';
      const desc =
        metadata['description / responsibilities'] ||
        metadata.description_responsibilities ||
        metadata.description___responsibilities ||
        metadata.description ||
        '';
      const role =
        cleanIssueValue(
          metadata['role / title'] ||
            metadata.role_title ||
            metadata.role___title ||
            metadata.role
        ) ||
        rawTitle.replace(/^\[experience\]\s*/i, '').replace(/^experience:\s*/i, '').trim();
      const company = cleanIssueValue(
        metadata['company name'] || metadata.company_name || metadata.company
      );
      const location = cleanIssueValue(
        metadata['location (opsional)'] || metadata.location_opsional || metadata.location
      );

      experienceIssues.push({
        role,
        company,
        period: cleanIssueValue(metadata.period),
        location,
        description: cleanIssueValue(desc),
        technologies: cleanIssueValue(techRaw)
          ? cleanIssueValue(techRaw)
              .split(',')
              .map((t) => cleanIssueValue(t))
              .filter(Boolean)
          : [],
      });
    } else if (isAbout && !about) {
      const timeline = safeJsonArray<EducationItem>(metadata.education_timeline);
      const workExpFromAbout = safeJsonArray<WorkExperience>(metadata.work_experience);

      about = {
        name: rawTitle.replace(/^\[about\]\s*/i, '').replace(/^about:\s*/i, '').trim() || 'Rizky Pratama Yudha',
        title: cleanIssueValue(metadata.title),
        description: cleanIssueValue(metadata.description),
        bio: cleanIssueValue(metadata.biography),
        location: cleanIssueValue(metadata.location),
        education: cleanIssueValue(metadata.education),
        email: cleanIssueValue(metadata.email),
        whatsapp: sanitizePhone(cleanIssueValue(metadata.whatsapp), DEFAULT_WHATSAPP),
        github: sanitizeUrl(cleanIssueValue(metadata.github), GITHUB_REPO_URL),
        avatar: resolveAssetUrl(extractUrl(metadata.avatar || '')),
        cv: resolveAssetUrl(extractUrl(metadata.cv || '')) || '#',
        education_timeline: timeline,
        work_experience: workExpFromAbout,
      };
    }
  }

  const combinedExperiences: WorkExperience[] = [
    ...experienceIssues,
    ...(about?.work_experience || []),
  ];

  return {
    about,
    experiences: combinedExperiences,
    skills,
    projects,
  };
}

function readCache(): { issues: GitHubIssue[]; timestamp: number } | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const timeRaw = localStorage.getItem(CACHE_TIME_KEY);
    if (!raw || !timeRaw) return null;
    const issues = JSON.parse(raw);
    const timestamp = parseInt(timeRaw, 10);
    if (!Array.isArray(issues) || Number.isNaN(timestamp)) return null;
    return { issues, timestamp };
  } catch {
    return null;
  }
}

function writeCache(issues: GitHubIssue[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(issues));
    localStorage.setItem(CACHE_TIME_KEY, Date.now().toString());
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchPortfolioFromGitHub(options?: {
  forceRefresh?: boolean;
}): Promise<SyncResult> {
  await ensureAssetMapLoaded();
  const cached = readCache();
  const isExpired = !cached || Date.now() - cached.timestamp > CACHE_TTL_MS;

  if (!options?.forceRefresh && cached && !isExpired) {
    return {
      data: parseIssuesToPortfolio(cached.issues),
      source: 'cache',
      issueCount: cached.issues.length,
    };
  }

  try {
    const res = await fetch(GITHUB_ISSUES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    });

    if (res.ok) {
      const issues: GitHubIssue[] = await res.json();
      writeCache(issues);
      return {
        data: parseIssuesToPortfolio(issues),
        source: 'network',
        issueCount: issues.length,
      };
    }

    const reason =
      res.status === 403
        ? 'GitHub API rate limit reached (HTTP 403).'
        : `GitHub API returned HTTP ${res.status}.`;

    if (cached) {
      return {
        data: parseIssuesToPortfolio(cached.issues),
        source: 'cache-fallback',
        issueCount: cached.issues.length,
        error: reason,
      };
    }

    return {
      data: parseIssuesToPortfolio([]),
      source: 'error',
      issueCount: 0,
      error: reason,
    };
  } catch (err) {
    const reason = err instanceof Error ? err.message : 'Network error';
    if (cached) {
      return {
        data: parseIssuesToPortfolio(cached.issues),
        source: 'cache-fallback',
        issueCount: cached.issues.length,
        error: reason,
      };
    }

    return {
      data: parseIssuesToPortfolio([]),
      source: 'error',
      issueCount: 0,
      error: reason,
    };
  }
}

export function hasAnyPortfolioContent(data: PortfolioData): boolean {
  const totalSkills = Object.values(data.skills).flat().length;
  return Boolean(
    data.about ||
      data.experiences.length > 0 ||
      totalSkills > 0 ||
      data.projects.length > 0
  );
}
