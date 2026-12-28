import { GITHUB_REPO_FULL, GITHUB_REPO_URL, type PortfolioData } from './github-cms';
import { escapeHtml } from './sanitize';

export interface TerminalCallbacks {
  getData: () => PortfolioData;
  navigate: (section: string) => void;
  openProject: (projectId: string | number) => void;
  setTheme: (theme: 'dark' | 'light' | 'toggle') => void;
  setPreset: (preset: 'dark-plus' | 'tokyo-night' | 'dracula' | 'light') => void;
  setMode: (mode: 'code' | 'split' | 'preview') => void;
  refreshCms: () => void;
  filterProjectsByTech: (tech: string) => void;
  getTheme: () => 'dark' | 'light';
}

const VIRTUAL_FILES = [
  'index.html',
  'about.md',
  'skills.json',
  'projects.json',
  'contact.json',
];

const FILE_TO_SECTION: Record<string, string> = {
  'index.html': 'index',
  'about.md': 'about',
  'skills.json': 'skills',
  'projects.json': 'projects',
  'contact.json': 'contact',
};

const COMMAND_NAMES = [
  'help',
  'whoami',
  'neofetch',
  'ls',
  'cat',
  'about',
  'experience',
  'exp',
  'skills',
  'projects',
  'contact',
  'open',
  'filter',
  'theme',
  'mode',
  'refresh',
  'clear',
];

export function initInteractiveTerminal(callbacks: TerminalCallbacks): {
  focus: () => void;
  runCommand: (raw: string) => void;
} {
  const outputEl = document.getElementById('terminal-output');
  const formEl = document.getElementById('terminal-form') as HTMLFormElement | null;
  const inputEl = document.getElementById('terminal-input') as HTMLInputElement | null;

  const history: string[] = [];
  let historyIndex = -1;

  function appendLine(html: string, className = ''): void {
    if (!outputEl) return;
    const div = document.createElement('div');
    div.className = `terminal-line ${className}`.trim();
    div.innerHTML = html;
    outputEl.appendChild(div);
    outputEl.scrollTop = outputEl.scrollHeight;
  }

  function printPromptEcho(cmd: string): void {
    appendLine(
      `<span class="term-prompt">visitor@portfolio</span><span class="term-muted">:</span><span class="term-path">~</span><span class="term-muted">$</span> <span class="term-cmd">${escapeHtml(cmd)}</span>`
    );
  }

  function printText(text: string, cls = ''): void {
    appendLine(escapeHtml(text), cls);
  }

  function executeCommand(rawInput: string): void {
    const trimmed = rawInput.trim();
    if (!trimmed) return;

    history.push(trimmed);
    historyIndex = history.length;
    printPromptEcho(trimmed);

    const parts = trimmed.split(/\s+/);
    const cmd = parts[0].toLowerCase();
    const arg = parts.slice(1).join(' ').trim();
    const argLower = arg.toLowerCase();
    const data = callbacks.getData();

    switch (cmd) {
      case 'clear':
      case 'cls':
        if (outputEl) outputEl.innerHTML = '';
        return;

      case 'help': {
        const rows = [
          ['help', 'Show available commands'],
          ['whoami', 'Quick profile summary'],
          ['neofetch', 'Display ASCII system card'],
          ['ls', 'List portfolio workspace files'],
          ['cat <file>', 'Open & preview a file (e.g. cat about.md)'],
          ['skills [cat]', 'List skills (optional category filter)'],
          ['projects [q]', 'List projects (optional search query)'],
          ['exp', 'Show work experience timeline'],
          ['open <target>', 'Open section or project ID (e.g. open 39)'],
          ['filter <tech>', 'Filter projects by technology'],
          ['theme [dark|light]', 'Switch or toggle color theme'],
          ['preset <name>', 'dark-plus | tokyo-night | dracula | light'],
          ['resume', 'Open print-friendly /resume page'],
          ['mode [code|split|preview]', 'Switch editor view mode'],
          ['refresh', 'Force refresh GitHub Issues CMS'],
          ['contact', 'Show contact links & open Contact'],
          ['clear', 'Clear terminal output'],
        ];
        appendLine(
          rows
            .map(
              ([k, v]) =>
                `<div class="flex gap-3"><span class="term-accent w-48 flex-shrink-0">${escapeHtml(k)}</span><span class="term-muted">${escapeHtml(v)}</span></div>`
            )
            .join('')
        );
        return;
      }

      case 'whoami': {
        const name = data.about?.name || 'Rizky Pratama Yudha';
        const title = data.about?.title || 'Software Engineer';
        const loc = data.about?.location || 'Indonesia';
        appendLine(
          `<span class="term-accent font-semibold">${escapeHtml(name)}</span> — ${escapeHtml(title)} <span class="term-muted">(${escapeHtml(loc)})</span>`
        );
        return;
      }

      case 'neofetch': {
        const totalSkills = Object.values(data.skills).flat().length;
        const name = data.about?.name || 'Rizky Pratama Yudha';
        const title = data.about?.title || 'Software Engineer';
        const loc = data.about?.location || 'Indonesia';
        const edu = data.about?.education || '-';
        const art = [
          '  _____  _____ __   __',
          ' |  __ \\|  __ \\\\ \\ / /',
          ' | |__) | |__) |\\ V / ',
          ' |  _  /|  ___/  \\ /  ',
          ' | | \\ \\| |      | |  ',
          ' |_|  \\_\\_|      |_|  ',
        ].join('\n');

        const info = [
          `<span class="term-accent font-bold">${escapeHtml(name)}</span>`,
          `<span class="term-muted">----------------------</span>`,
          `<span class="term-key">Role:</span> ${escapeHtml(title)}`,
          `<span class="term-key">Repo:</span> ${escapeHtml(GITHUB_REPO_FULL)}`,
          `<span class="term-key">Location:</span> ${escapeHtml(loc)}`,
          `<span class="term-key">Education:</span> ${escapeHtml(edu)}`,
          `<span class="term-key">Theme:</span> ${callbacks.getTheme()}`,
          `<span class="term-key">Projects:</span> ${data.projects.length}`,
          `<span class="term-key">Skills:</span> ${totalSkills}`,
          `<span class="term-key">Experience:</span> ${data.experiences.length}`,
        ].join('\n');

        appendLine(
          `<div class="flex flex-wrap gap-5 my-1"><pre class="term-accent leading-tight m-0">${escapeHtml(art)}</pre><pre class="leading-snug m-0">${info}</pre></div>`
        );
        return;
      }

      case 'ls': {
        appendLine(
          VIRTUAL_FILES.map((f) => `<span class="term-path mr-4">${escapeHtml(f)}</span>`).join('') +
            `<span class="term-accent mr-4">skills/</span><span class="term-accent">projects/</span>`
        );
        return;
      }

      case 'cat': {
        const key = argLower;
        if (!key) {
          printText('Usage: cat <file>  (e.g. cat about.md)', 'term-warn');
          return;
        }
        const section = FILE_TO_SECTION[key] || (VIRTUAL_FILES.find((f) => f.startsWith(key)) ? FILE_TO_SECTION[VIRTUAL_FILES.find((f) => f.startsWith(key))!] : undefined);
        if (!section) {
          printText(`cat: ${arg}: No such file in workspace`, 'term-err');
          return;
        }
        callbacks.navigate(section);
        printText(`Opened ${Object.entries(FILE_TO_SECTION).find(([, v]) => v === section)?.[0] || section}`, 'term-ok');
        return;
      }

      case 'about':
        callbacks.navigate('about');
        if (data.about?.bio) {
          printText(data.about.bio.slice(0, 280) + (data.about.bio.length > 280 ? '...' : ''));
        } else {
          printText('Opened about.md', 'term-ok');
        }
        return;

      case 'exp':
      case 'experience': {
        callbacks.navigate('about');
        if (data.experiences.length === 0) {
          printText('No work experience entries synced yet.', 'term-muted');
          return;
        }
        appendLine(
          data.experiences
            .map(
              (exp) =>
                `<div><span class="term-accent">${escapeHtml(exp.role)}</span> <span class="term-muted">@</span> ${escapeHtml(exp.company)} <span class="term-muted">[${escapeHtml(exp.period)}]</span></div>`
            )
            .join('')
        );
        return;
      }

      case 'skills': {
        const entries = Object.entries(data.skills).filter(([, list]) => list.length > 0);
        const filtered = argLower
          ? entries.filter(([cat]) => cat.toLowerCase().includes(argLower))
          : entries;
        if (filtered.length === 0) {
          printText(arg ? `No skill category matching "${arg}".` : 'No skills synced yet.', 'term-warn');
          return;
        }
        appendLine(
          filtered
            .map(
              ([cat, list]) =>
                `<div><span class="term-key">${escapeHtml(cat)}</span><span class="term-muted">:</span> ${list.map((s) => escapeHtml(s.name)).join(', ')}</div>`
            )
            .join('')
        );
        return;
      }

      case 'projects': {
        const list = argLower
          ? data.projects.filter(
              (p) =>
                p.title.toLowerCase().includes(argLower) ||
                p.tech.some((t) => t.toLowerCase().includes(argLower))
            )
          : data.projects;

        if (list.length === 0) {
          printText(arg ? `No projects matching "${arg}".` : 'No projects synced yet.', 'term-warn');
          return;
        }

        appendLine(
          list
            .map(
              (p) =>
                `<div class="flex flex-wrap gap-2"><span class="term-muted">#${p.id}</span><button type="button" class="term-link" data-term-project="${p.id}">${escapeHtml(p.title)}</button><span class="term-muted">[${escapeHtml(p.tech.slice(0, 3).join(', '))}]</span></div>`
            )
            .join('')
        );
        outputEl?.querySelectorAll<HTMLElement>('[data-term-project]').forEach((btn) => {
          btn.onclick = () => {
            const id = btn.dataset.termProject;
            if (id) callbacks.openProject(id);
          };
        });
        return;
      }

      case 'open': {
        if (!argLower) {
          printText('Usage: open <index|about|skills|projects|contact|projectId>', 'term-warn');
          return;
        }
        if (/^\d+$/.test(argLower)) {
          const found = data.projects.find((p) => String(p.id) === argLower);
          if (found) {
            callbacks.navigate('projects');
            callbacks.openProject(found.id);
            printText(`Opened project #${found.id}: ${found.title}`, 'term-ok');
            return;
          }
          printText(`Project #${argLower} not found.`, 'term-err');
          return;
        }
        const sectionFromFile = FILE_TO_SECTION[argLower];
        const target = sectionFromFile || (['index', 'about', 'skills', 'projects', 'contact'].includes(argLower) ? argLower : null);
        if (target) {
          callbacks.navigate(target);
          printText(`Switched to ${target}`, 'term-ok');
          return;
        }
        const matchedProj = data.projects.find((p) => p.title.toLowerCase().includes(argLower));
        if (matchedProj) {
          callbacks.navigate('projects');
          callbacks.openProject(matchedProj.id);
          printText(`Opened ${matchedProj.title}`, 'term-ok');
          return;
        }
        printText(`Unknown target: ${arg}`, 'term-err');
        return;
      }

      case 'filter': {
        if (!arg) {
          callbacks.filterProjectsByTech('');
          printText('Cleared project filter.', 'term-ok');
          return;
        }
        callbacks.filterProjectsByTech(arg);
        printText(`Filtered projects by "${arg}".`, 'term-ok');
        return;
      }

      case 'theme': {
        if (argLower === 'dark' || argLower === 'light') {
          callbacks.setTheme(argLower);
          printText(`Theme switched to ${argLower}.`, 'term-ok');
        } else {
          callbacks.setTheme('toggle');
          printText(`Theme toggled to ${callbacks.getTheme()}.`, 'term-ok');
        }
        return;
      }

      case 'preset': {
        const valid = ['dark-plus', 'tokyo-night', 'dracula', 'light'] as const;
        if ((valid as readonly string[]).includes(argLower)) {
          callbacks.setPreset(argLower as (typeof valid)[number]);
          printText(`Color preset set to ${argLower}.`, 'term-ok');
        } else {
          printText('Usage: preset <dark-plus|tokyo-night|dracula|light>', 'term-warn');
        }
        return;
      }

      case 'resume':
        window.location.href = '/resume';
        return;

      case 'mode': {
        if (argLower === 'code' || argLower === 'split' || argLower === 'preview') {
          callbacks.setMode(argLower);
          printText(`View mode set to ${argLower}.`, 'term-ok');
        } else {
          printText('Usage: mode <code|split|preview>', 'term-warn');
        }
        return;
      }

      case 'refresh':
        callbacks.refreshCms();
        printText('Refreshing GitHub Issues CMS...', 'term-ok');
        return;

      case 'contact': {
        callbacks.navigate('contact');
        const email = data.about?.email || 'masrizki87@gmail.com';
        const github = data.about?.github || GITHUB_REPO_URL;
        appendLine(
          `<div><span class="term-key">Email:</span> ${escapeHtml(email)}</div><div><span class="term-key">GitHub:</span> ${escapeHtml(github)}</div>`
        );
        return;
      }

      case 'echo':
        printText(arg);
        return;

      default:
        printText(`Command not found: ${cmd}. Type "help" for available commands.`, 'term-err');
    }
  }

  // Handle form submit
  formEl?.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!inputEl) return;
    const value = inputEl.value;
    inputEl.value = '';
    executeCommand(value);
  });

  // Handle command history + Tab autocomplete
  inputEl?.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowUp') {
      if (history.length === 0) return;
      e.preventDefault();
      historyIndex = Math.max(0, historyIndex - 1);
      inputEl.value = history[historyIndex] || '';
      return;
    }
    if (e.key === 'ArrowDown') {
      if (history.length === 0) return;
      e.preventDefault();
      historyIndex = Math.min(history.length, historyIndex + 1);
      inputEl.value = history[historyIndex] || '';
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const val = inputEl.value.trimStart();
      const parts = val.split(/\s+/);
      if (parts.length <= 1) {
        const match = COMMAND_NAMES.find((c) => c.startsWith(parts[0].toLowerCase()));
        if (match) inputEl.value = match + ' ';
      } else if (parts[0].toLowerCase() === 'cat') {
        const match = VIRTUAL_FILES.find((f) => f.startsWith(parts[1].toLowerCase()));
        if (match) inputEl.value = `${parts[0]} ${match}`;
      } else if (parts[0].toLowerCase() === 'theme') {
        const match = ['dark', 'light'].find((t) => t.startsWith(parts[1].toLowerCase()));
        if (match) inputEl.value = `${parts[0]} ${match}`;
      } else if (parts[0].toLowerCase() === 'mode') {
        const match = ['code', 'split', 'preview'].find((m) => m.startsWith(parts[1].toLowerCase()));
        if (match) inputEl.value = `${parts[0]} ${match}`;
      }
    }
  });

  // Click quick-command chips
  document.querySelectorAll<HTMLElement>('[data-terminal-quick]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const cmd = chip.dataset.terminalQuick;
      if (cmd) {
        executeCommand(cmd);
        inputEl?.focus();
      }
    });
  });

  // Welcome banner
  appendLine(
    `<span class="term-accent font-semibold">Portfolio Interactive Shell</span> <span class="term-muted">— type</span> <span class="term-key">help</span> <span class="term-muted">or click a quick command below.</span>`
  );

  return {
    focus: () => window.setTimeout(() => inputEl?.focus(), 60),
    runCommand: (raw: string) => executeCommand(raw),
  };
}
