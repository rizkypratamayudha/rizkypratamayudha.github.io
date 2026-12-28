import { GITHUB_REPO_OWNER } from './github-cms';
import { escapeHtml, sanitizeUrl } from './sanitize';

export interface GitHubStatsData {
  publicRepos: number;
  followers: number;
  totalStars: number;
  topLanguages: Array<{ name: string; count: number; pct: number }>;
  recentRepos: Array<{ name: string; url: string; language: string; stars: number; pushedAt: string }>;
}

const CACHE_KEY = `portfolio_gh_stats_v1_${GITHUB_REPO_OWNER}`;
const CACHE_TIME_KEY = `portfolio_gh_stats_time_v1_${GITHUB_REPO_OWNER}`;
const TTL_MS = 30 * 60 * 1000;

interface GhUser {
  public_repos?: number;
  followers?: number;
}

interface GhRepo {
  name?: string;
  html_url?: string;
  language?: string | null;
  stargazers_count?: number;
  pushed_at?: string;
  fork?: boolean;
}

export async function fetchGitHubStats(): Promise<GitHubStatsData | null> {
  try {
    const cachedRaw = localStorage.getItem(CACHE_KEY);
    const cachedTime = parseInt(localStorage.getItem(CACHE_TIME_KEY) || '0', 10);
    if (cachedRaw && Date.now() - cachedTime < TTL_MS) {
      return JSON.parse(cachedRaw) as GitHubStatsData;
    }
  } catch {
    // Ignore storage issues
  }

  try {
    const [userRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${GITHUB_REPO_OWNER}`, {
        headers: { Accept: 'application/vnd.github+json' },
      }),
      fetch(`https://api.github.com/users/${GITHUB_REPO_OWNER}/repos?sort=pushed&per_page=30`, {
        headers: { Accept: 'application/vnd.github+json' },
      }),
    ]);

    if (!userRes.ok || !reposRes.ok) return null;

    const user = (await userRes.json()) as GhUser;
    const repos = ((await reposRes.json()) as GhRepo[]).filter((r) => !r.fork);

    let totalStars = 0;
    const langCounts = new Map<string, number>();

    for (const repo of repos) {
      totalStars += repo.stargazers_count || 0;
      if (repo.language) {
        langCounts.set(repo.language, (langCounts.get(repo.language) || 0) + 1);
      }
    }

    const totalWithLang = [...langCounts.values()].reduce((a, b) => a + b, 0) || 1;
    const topLanguages = [...langCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / totalWithLang) * 100),
      }));

    const recentRepos = repos.slice(0, 4).map((r) => ({
      name: r.name || 'repo',
      url: sanitizeUrl(r.html_url || '', '#'),
      language: r.language || 'Other',
      stars: r.stargazers_count || 0,
      pushedAt: r.pushed_at ? r.pushed_at.slice(0, 10) : '',
    }));

    const stats: GitHubStatsData = {
      publicRepos: user.public_repos ?? repos.length,
      followers: user.followers ?? 0,
      totalStars,
      topLanguages,
      recentRepos,
    };

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(stats));
      localStorage.setItem(CACHE_TIME_KEY, Date.now().toString());
    } catch {
      // Ignore quota errors
    }

    return stats;
  } catch {
    return null;
  }
}

export function renderGitHubStatsPanel(stats: GitHubStatsData | null): void {
  const container = document.getElementById('panel-stats-content');
  if (!container) return;

  if (!stats) {
    container.innerHTML = `<p class="text-xs font-mono opacity-70">Unable to load GitHub stats (rate limit or offline).</p>`;
    return;
  }

  const langBars = stats.topLanguages
    .map(
      (lang) => `
      <div class="space-y-1">
        <div class="flex justify-between text-[11px]">
          <span>${escapeHtml(lang.name)}</span>
          <span class="opacity-70">${lang.pct}% (${lang.count})</span>
        </div>
        <div class="h-1.5 rounded-full overflow-hidden" style="background: var(--vscode-border);">
          <div class="h-full rounded-full" style="width: ${lang.pct}%; background: var(--vscode-accent);"></div>
        </div>
      </div>
    `
    )
    .join('');

  const reposHtml = stats.recentRepos
    .map(
      (repo) => `
      <a href="${escapeHtml(repo.url)}" target="_blank" rel="noopener" class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded hover:bg-[var(--vscode-hover)] transition-colors">
        <span class="truncate font-semibold" style="color: var(--vscode-accent);">${escapeHtml(repo.name)}</span>
        <span class="text-[10px] opacity-70 flex-shrink-0">${escapeHtml(repo.language)} · ★${repo.stars} · ${escapeHtml(repo.pushedAt)}</span>
      </a>
    `
    )
    .join('');

  container.innerHTML = `
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div class="space-y-2">
        <p class="text-[10px] uppercase tracking-wider opacity-60">Overview</p>
        <div class="grid grid-cols-3 gap-2 text-center">
          <div class="p-2 rounded-lg" style="background: var(--vscode-hover); border: 1px solid var(--vscode-border);">
            <div class="text-base font-bold" style="color: var(--vscode-text);">${stats.publicRepos}</div>
            <div class="text-[10px] opacity-60">Repos</div>
          </div>
          <div class="p-2 rounded-lg" style="background: var(--vscode-hover); border: 1px solid var(--vscode-border);">
            <div class="text-base font-bold" style="color: var(--vscode-text);">${stats.totalStars}</div>
            <div class="text-[10px] opacity-60">Stars</div>
          </div>
          <div class="p-2 rounded-lg" style="background: var(--vscode-hover); border: 1px solid var(--vscode-border);">
            <div class="text-base font-bold" style="color: var(--vscode-text);">${stats.followers}</div>
            <div class="text-[10px] opacity-60">Followers</div>
          </div>
        </div>
      </div>

      <div class="space-y-2">
        <p class="text-[10px] uppercase tracking-wider opacity-60">Top Languages</p>
        <div class="space-y-2">${langBars || '<p class="text-[11px] opacity-60">No language data</p>'}</div>
      </div>

      <div class="space-y-1.5">
        <p class="text-[10px] uppercase tracking-wider opacity-60">Recent Activity</p>
        <div class="flex flex-col">${reposHtml || '<p class="text-[11px] opacity-60">No repositories</p>'}</div>
      </div>
    </div>
  `;
}
