import {
  DEFAULT_WHATSAPP,
  GITHUB_REPO_FULL,
  GITHUB_REPO_URL,
  fetchPortfolioFromGitHub,
  hasAnyPortfolioContent,
  type PortfolioData,
  type ProjectItem,
} from '../lib/github-cms';
import {
  hideSyncBanner,
  renderAbout,
  renderExperiences,
  renderProjects,
  renderProjectsGridOnly,
  renderSkills,
  revealPrimarySections,
  showSyncBanner,
} from '../lib/renderers';
import { escapeHtml, sanitizePhone, sanitizeUrl } from '../lib/sanitize';
import { trapFocusInContainer } from '../lib/focus-trap';
import { fetchGitHubStats, renderGitHubStatsPanel } from '../lib/github-stats';
import { initHeroScene, isHero3DEnabled, setHero3DEnabled } from '../lib/hero-scene';
import { applyLocale, getSavedLocale, t, type Locale } from '../lib/i18n';
import { attachHorizontalSwipe } from '../lib/swipe';
import { initInteractiveTerminal } from '../lib/terminal';
import { showToast } from '../lib/toast';

type ViewMode = 'code' | 'split' | 'preview';
type PanelTab = 'terminal' | 'stats' | 'output' | 'contact' | 'quicklinks';
type ProjectStatusFilter = 'all' | 'completed' | 'in-progress';

interface PaletteItem {
  kind: 'file' | 'skill' | 'experience' | 'project' | 'command';
  name: string;
  description: string;
  section?: string;
  projectId?: number;
  shortcut?: string;
  action?: () => void;
}

const FILE_ORDER = ['index', 'about', 'skills', 'projects', 'contact'] as const;

const FILE_META: Record<string, { file: string; lang: string }> = {
  index: { file: 'index.html', lang: 'HTML' },
  about: { file: 'about.md', lang: 'Markdown' },
  skills: { file: 'skills.json', lang: 'JSON' },
  projects: { file: 'projects.json', lang: 'JSON' },
  contact: { file: 'contact.json', lang: 'JSON' },
};

export function initPortfolioApp(): void {
  let portfolioData: PortfolioData = {
    about: null,
    experiences: [],
    skills: {},
    projects: [],
  };

  let currentModalImages: string[] = [];
  let currentImageIndex = 0;
  let lastFocusedElement: HTMLElement | null = null;
  let isProgrammaticScroll = false;
  let currentActiveSection = '';
  let panelOpen = false;
  let sidebarOpenMobile = false;
  let sidebarOpenDesktop = true;

  // Closeable tabs state
  const openTabs = new Set<string>(FILE_ORDER);
  let activeLocale: Locale = getSavedLocale();
  let statsLoaded = false;

  // Project cross-filter state
  let projectStatusFilter: ProjectStatusFilter = 'all';
  let projectSearchQuery = '';
  let projectTechFilter = '';

  // Palette navigation state
  let activePaletteItems: PaletteItem[] = [];
  let activePaletteIndex = 0;

  // ── Logging helper (Bottom Panel -> Output) ─────────────────────────────
  function logOutput(message: string): void {
    const panel = document.getElementById('panel-output');
    if (!panel) return;

    const cursor = panel.querySelector('.animate-pulse');
    if (cursor) cursor.remove();

    const line = document.createElement('p');
    line.style.color = 'var(--vscode-text-muted)';
    line.textContent = message;
    panel.appendChild(line);

    const newCursor = document.createElement('p');
    newCursor.className = 'animate-pulse select-none';
    newCursor.style.color = 'var(--vscode-accent)';
    newCursor.textContent = '▌';
    panel.appendChild(newCursor);
    panel.scrollTop = panel.scrollHeight;
  }

  function setStatusSync(text: string): void {
    const el = document.getElementById('status-sync');
    if (el) el.textContent = text;
  }

  function updateCursorPosition(line: number, col = 1): void {
    const text = `Ln ${line}, Col ${col}`;
    const statusPos = document.getElementById('status-pos');
    const breadcrumbPos = document.getElementById('breadcrumb-pos');
    if (statusPos) statusPos.textContent = text;
    if (breadcrumbPos) breadcrumbPos.textContent = text;
  }

  // ── Theme Controller ────────────────────────────────────────────────────
  const html = document.documentElement;
  const themeBtn = document.getElementById('btn-theme');
  const darkIcon = document.getElementById('theme-icon-dark');
  const lightIcon = document.getElementById('theme-icon-light');
  const menuThemeLabel = document.getElementById('menu-theme-label');
  const metaThemeColor = document.getElementById('meta-theme-color');

  function getTheme(): 'dark' | 'light' {
    return html.classList.contains('light') ? 'light' : 'dark';
  }

  function syncThemeUI(): void {
    const isLight = getTheme() === 'light';
    darkIcon?.classList.toggle('hidden', isLight);
    lightIcon?.classList.toggle('hidden', !isLight);
    if (menuThemeLabel) menuThemeLabel.textContent = isLight ? 'Light' : 'Dark';
    if (metaThemeColor) metaThemeColor.setAttribute('content', isLight ? '#f3f3f3' : '#1e1e1e');
  }

  function setTheme(mode: 'dark' | 'light' | 'toggle', announce = false): void {
    const target: 'dark' | 'light' =
      mode === 'toggle' ? (getTheme() === 'light' ? 'dark' : 'light') : mode;
    html.classList.toggle('light', target === 'light');
    html.classList.toggle('dark', target === 'dark');
    localStorage.setItem('portfolio-theme', target);
    syncThemeUI();
    if (announce) showToast(`Theme switched to ${target === 'light' ? 'Light' : 'Dark'} mode`, 'info');
  }

type ThemePreset = 'dark-plus' | 'tokyo-night' | 'dracula' | 'light';
const PRESET_ORDER: ThemePreset[] = ['dark-plus', 'tokyo-night', 'dracula', 'light'];
const PRESET_LABELS: Record<ThemePreset, string> = {
  'dark-plus': 'Dark+',
  'tokyo-night': 'Tokyo Night',
  dracula: 'Dracula',
  light: 'GitHub Light',
};
const menuPresetLabel = document.getElementById('menu-preset-label');

function getSavedPreset(): ThemePreset {
  const saved = localStorage.getItem('portfolio-preset');
  if (saved === 'tokyo-night' || saved === 'dracula' || saved === 'light') return saved;
  return html.classList.contains('light') ? 'light' : 'dark-plus';
}

function setThemePreset(preset: ThemePreset, announce = false): void {
  localStorage.setItem('portfolio-preset', preset);
  if (preset === 'light') {
    html.classList.add('light');
    html.classList.remove('dark');
    html.removeAttribute('data-preset');
    localStorage.setItem('portfolio-theme', 'light');
  } else {
    html.classList.remove('light');
    html.classList.add('dark');
    localStorage.setItem('portfolio-theme', 'dark');
    if (preset === 'dark-plus') html.removeAttribute('data-preset');
    else html.setAttribute('data-preset', preset);
  }
  syncThemeUI();
  if (menuPresetLabel) menuPresetLabel.textContent = PRESET_LABELS[preset];
  if (announce) showToast(`Preset: ${PRESET_LABELS[preset]}`, 'info');
}

function cycleThemePreset(): void {
  const cur = getSavedPreset();
  const next = PRESET_ORDER[(PRESET_ORDER.indexOf(cur) + 1) % PRESET_ORDER.length];
  setThemePreset(next, true);
}

  syncThemeUI();
  if (menuPresetLabel) menuPresetLabel.textContent = PRESET_LABELS[getSavedPreset()];
  themeBtn?.addEventListener('click', () => setTheme('toggle', true));
  document.getElementById('menu-cycle-preset')?.addEventListener('click', () => {
    cycleThemePreset();
    closeSettings();
  });

  // ── Locale (EN / ID) & 3D Hero Animation Toggles ────────────────────────
  const hero3dLabel = document.getElementById('menu-hero3d-label');

  function syncHero3DUI(): void {
    if (hero3dLabel) hero3dLabel.textContent = isHero3DEnabled() ? 'On' : 'Off';
  }

  function toggleLocale(): void {
    activeLocale = activeLocale === 'en' ? 'id' : 'en';
    applyLocale(activeLocale);
    applyProjectFilters();
    showToast(
      activeLocale === 'id' ? 'Bahasa diubah ke Indonesia' : 'Language switched to English',
      'info'
    );
  }

  function toggleHero3D(): void {
    const next = !isHero3DEnabled();
    setHero3DEnabled(next);
    syncHero3DUI();
    showToast(next ? '3D Hero animation enabled' : '3D Hero animation paused', 'info');
  }

  applyLocale(activeLocale);
  syncHero3DUI();
  document.getElementById('menu-toggle-lang')?.addEventListener('click', () => {
    toggleLocale();
    closeSettings();
  });
  document.getElementById('btn-status-locale')?.addEventListener('click', toggleLocale);
  document.getElementById('menu-toggle-hero3d')?.addEventListener('click', () => {
    toggleHero3D();
    closeSettings();
  });

  // ── View Mode Switcher ──────────────────────────────────────────────────
  const vscodeWindow = document.getElementById('vscode-window');
  const modeBtns: Record<ViewMode, HTMLElement | null> = {
    code: document.getElementById('mode-btn-code'),
    split: document.getElementById('mode-btn-split'),
    preview: document.getElementById('mode-btn-preview'),
  };

  function updateViewMode(mode: ViewMode, announce = false): void {
    if (!vscodeWindow) return;
    localStorage.setItem('portfolio-view-mode', mode);
    vscodeWindow.setAttribute('data-view-mode', mode);

    (Object.keys(modeBtns) as ViewMode[]).forEach((key) => {
      const btn = modeBtns[key];
      if (!btn) return;
      if (key === mode) {
        btn.style.background = 'var(--vscode-accent)';
        btn.style.color = '#ffffff';
        btn.setAttribute('aria-pressed', 'true');
      } else {
        btn.style.background = 'transparent';
        btn.style.color = 'var(--vscode-text-muted)';
        btn.setAttribute('aria-pressed', 'false');
      }
    });

    if (mode !== 'preview') refreshCodeGutter();
    if (announce) showToast(`View mode: ${mode.charAt(0).toUpperCase() + mode.slice(1)}`, 'info');
  }

  // ── Code Gutter, Active Line & Copy Snippet ─────────────────────────────
  const codeGutter = document.getElementById('code-gutter');
  const codeLinesHost = document.getElementById('code-lines-host');
  const activeLineBand = document.getElementById('code-active-line-band');
  const copyCodeBtn = document.getElementById('btn-copy-code');

  const rawSavedMode = localStorage.getItem('portfolio-view-mode');
  const initialMode: ViewMode =
    rawSavedMode === 'code' || rawSavedMode === 'split' || rawSavedMode === 'preview'
      ? rawSavedMode
      : 'split';
  updateViewMode(initialMode);

  modeBtns.code?.addEventListener('click', () => updateViewMode('code'));
  modeBtns.split?.addEventListener('click', () => updateViewMode('split'));
  modeBtns.preview?.addEventListener('click', () => updateViewMode('preview'));
  document.getElementById('editor-action-split')?.addEventListener('click', () => updateViewMode('split'));
  document.getElementById('editor-action-preview')?.addEventListener('click', () => updateViewMode('preview'));
  document.getElementById('editor-action-palette')?.addEventListener('click', () => openSearch('>'));

  function getActiveCodeBlock(): HTMLElement | null {
    return document.getElementById(`code-block-${currentActiveSection || 'index'}`);
  }

  function refreshCodeGutter(): void {
    const block = getActiveCodeBlock();
    if (!block || !codeGutter) return;
    const pre = block.querySelector('pre');
    if (!pre) return;
    const rawText = pre.textContent || '';
    const lineCount = Math.max(rawText.split('\n').length, 1);

    const nums: string[] = [];
    for (let i = 1; i <= lineCount; i++) {
      nums.push(`<span>${i}</span>`);
    }
    codeGutter.innerHTML = nums.join('');
    activeLineBand?.classList.add('hidden');
    updateCursorPosition(1, 1);
  }

  codeLinesHost?.addEventListener('click', (e) => {
    const block = getActiveCodeBlock();
    const pre = block?.querySelector('pre');
    if (!pre || !codeLinesHost || !activeLineBand) return;

    const styles = window.getComputedStyle(pre);
    const lineHeight = parseFloat(styles.lineHeight) || 21;
    const rawCount = Math.max((pre.textContent || '').split('\n').length, 1);
    const rect = pre.getBoundingClientRect();
    const relY = Math.max(0, e.clientY - rect.top);
    const relX = Math.max(0, e.clientX - rect.left);
    const line = Math.min(rawCount, Math.floor(relY / lineHeight) + 1);
    const col = Math.max(1, Math.floor(relX / 7.8) + 1);

    const hostTop = pre.offsetTop;
    activeLineBand.style.top = `${hostTop + (line - 1) * lineHeight}px`;
    activeLineBand.style.height = `${lineHeight}px`;
    activeLineBand.classList.remove('hidden');

    codeGutter?.querySelectorAll('span').forEach((el, idx) => {
      el.classList.toggle('active-line-num', idx + 1 === line);
    });

    updateCursorPosition(line, col);
  });

  copyCodeBtn?.addEventListener('click', async () => {
    const block = getActiveCodeBlock();
    const text = block?.querySelector('pre')?.textContent?.trim() || '';
    if (!text) return;

    const meta = FILE_META[currentActiveSection] || FILE_META.index;
    try {
      await navigator.clipboard.writeText(text);
      showToast(`Copied ${meta.file} to clipboard`, 'success');
    } catch {
      showToast('Clipboard access blocked by browser', 'warning');
    }
  });

  // ── Tabs (Closeable + Reopenable + Empty State) ─────────────────────────
  const sidebarButtons = document.querySelectorAll<HTMLElement>('.file-item[data-section]');
  const tabWrappers = document.querySelectorAll<HTMLElement>('.tab-wrapper[data-tab]');
  const emptyEditorState = document.getElementById('editor-empty-state');
  const codeBlocks = document.querySelectorAll<HTMLElement>('.code-block');
  const sections = document.querySelectorAll<HTMLElement>('section[data-section-name]');
  const previewPanel = document.getElementById('main-preview-panel');
  const breadcrumb = document.getElementById('breadcrumb-file');
  const breadcrumbLang = document.getElementById('breadcrumb-lang');
  const statusLang = document.getElementById('status-lang');

  function syncTabsVisibility(): void {
    tabWrappers.forEach((tab) => {
      const id = tab.dataset.tab || '';
      tab.classList.toggle('hidden', !openTabs.has(id));
    });
    const hasOpen = openTabs.size > 0;
    emptyEditorState?.classList.toggle('hidden', hasOpen);
  }

  function setActiveSectionUI(sectionId: string): void {
    if (!FILE_META[sectionId]) return;
    if (!openTabs.has(sectionId)) {
      openTabs.add(sectionId);
      syncTabsVisibility();
    }

    if (currentActiveSection === sectionId) return;
    currentActiveSection = sectionId;

    sidebarButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === sectionId);
    });

    tabWrappers.forEach((tab) => {
      const active = tab.dataset.tab === sectionId;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.setAttribute('tabindex', active ? '0' : '-1');
    });

    codeBlocks.forEach((block) => {
      block.classList.toggle('hidden', block.id !== `code-block-${sectionId}`);
    });

    const meta = FILE_META[sectionId] || FILE_META.index;
    if (breadcrumb) breadcrumb.textContent = meta.file;
    if (breadcrumbLang) breadcrumbLang.textContent = meta.lang;
    if (statusLang) statusLang.textContent = meta.lang;

    refreshCodeGutter();
  }

  function closeTab(tabId: string): void {
    if (!openTabs.has(tabId)) return;
    openTabs.delete(tabId);
    syncTabsVisibility();

    if (openTabs.size === 0) {
      currentActiveSection = '';
      sidebarButtons.forEach((btn) => btn.classList.remove('active'));
      if (breadcrumb) breadcrumb.textContent = 'No open editor';
      if (breadcrumbLang) breadcrumbLang.textContent = 'Plain Text';
      if (statusLang) statusLang.textContent = 'Plain Text';
      return;
    }

    if (currentActiveSection === tabId) {
      const next = FILE_ORDER.find((id) => openTabs.has(id));
      if (next) navigateToSection(next);
    }
  }

  function reopenAllTabs(): void {
    FILE_ORDER.forEach((id) => openTabs.add(id));
    syncTabsVisibility();
    navigateToSection(currentActiveSection || 'index');
    showToast('All editor tabs restored', 'info');
  }

  function navigateToSection(sectionId: string, updateHash = true): void {
    setActiveSectionUI(sectionId);
    closeMobileSidebar();

    if (updateHash && window.location.hash !== `#${sectionId}`) {
      history.replaceState(null, '', `#${sectionId}`);
    }

    const targetSection = document.getElementById(`section-${sectionId}`);
    if (targetSection && previewPanel) {
      isProgrammaticScroll = true;
      targetSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      window.setTimeout(() => {
        isProgrammaticScroll = false;
      }, 650);
    }
  }

  tabWrappers.forEach((tab) => {
    tab.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-close-tab]')) return;
      if (tab.dataset.tab) navigateToSection(tab.dataset.tab);
    });
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        if (tab.dataset.tab) navigateToSection(tab.dataset.tab);
      }
    });
  });

  document.querySelectorAll<HTMLElement>('[data-close-tab]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.closeTab;
      if (id) closeTab(id);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-reopen-all-tabs]').forEach((btn) => {
    btn.addEventListener('click', reopenAllTabs);
  });
  document.querySelectorAll<HTMLElement>('[data-open-command-palette]').forEach((btn) => {
    btn.addEventListener('click', () => openSearch('>'));
  });
  document.querySelectorAll<HTMLElement>('[data-open-terminal]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setBottomPanelOpen(true, 'terminal');
      terminal.focus();
    });
  });

  setActiveSectionUI('index');

  if (previewPanel && sections.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        if (isProgrammaticScroll || openTabs.size === 0) return;
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const name = (entry.target as HTMLElement).dataset.sectionName;
            if (name && openTabs.has(name)) setActiveSectionUI(name);
          }
        });
      },
      { root: previewPanel, rootMargin: '-18% 0px -55% 0px', threshold: 0 }
    );
    sections.forEach((section) => observer.observe(section));
  }

  sidebarButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.section) navigateToSection(btn.dataset.section);
    });
  });

  document.querySelectorAll<HTMLElement>('[data-navigate-section]').forEach((el) => {
    el.addEventListener('click', () => {
      const section = el.dataset.navigateSection;
      if (section) navigateToSection(section);
    });
  });

  // ── Sidebar Toggle (Mobile Drawer + Desktop Collapse) ───────────────────
  const sidebar = document.getElementById('portfolio-sidebar');
  const sidebarBackdrop = document.getElementById('sidebar-backdrop');
  const explorerBtn = document.getElementById('btn-explorer');
  const closeSidebarMobileBtn = document.getElementById('btn-close-sidebar-mobile');

  function isMobileViewport(): boolean {
    return window.innerWidth < 1024;
  }

  function applySidebarState(): void {
    if (!sidebar) return;
    if (isMobileViewport()) {
      sidebar.classList.toggle('w-64', sidebarOpenMobile);
      sidebar.classList.toggle('w-0', !sidebarOpenMobile);
      sidebar.classList.remove('lg:w-64', 'lg:w-0');
      sidebarBackdrop?.classList.toggle('hidden', !sidebarOpenMobile);
      explorerBtn?.setAttribute('aria-expanded', sidebarOpenMobile ? 'true' : 'false');
      explorerBtn?.classList.toggle('activity-active', sidebarOpenMobile);
    } else {
      sidebar.classList.remove('w-64');
      sidebar.classList.add('w-0');
      sidebar.classList.toggle('lg:w-64', sidebarOpenDesktop);
      sidebar.classList.toggle('lg:w-0', !sidebarOpenDesktop);
      sidebarBackdrop?.classList.add('hidden');
      explorerBtn?.setAttribute('aria-expanded', sidebarOpenDesktop ? 'true' : 'false');
      explorerBtn?.classList.toggle('activity-active', sidebarOpenDesktop);
    }
  }

  function closeMobileSidebar(): void {
    if (isMobileViewport() && sidebarOpenMobile) {
      sidebarOpenMobile = false;
      applySidebarState();
    }
  }

  function toggleSidebar(): void {
    if (isMobileViewport()) sidebarOpenMobile = !sidebarOpenMobile;
    else sidebarOpenDesktop = !sidebarOpenDesktop;
    applySidebarState();
  }

  explorerBtn?.addEventListener('click', toggleSidebar);
  closeSidebarMobileBtn?.addEventListener('click', closeMobileSidebar);
  sidebarBackdrop?.addEventListener('click', closeMobileSidebar);
  window.addEventListener('resize', applySidebarState);
  applySidebarState();

  const skillsFolder = document.getElementById('skills-folder');
  const skillsChildren = document.getElementById('skills-children');
  skillsFolder?.addEventListener('click', () => {
    const isHidden = skillsChildren?.classList.toggle('hidden');
    skillsFolder.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
  });

  const projectsFolder = document.getElementById('projects-folder');
  const projectsChildren = document.getElementById('projects-children');
  projectsFolder?.addEventListener('click', () => {
    const isHidden = projectsChildren?.classList.toggle('hidden');
    projectsFolder.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
  });

  // ── Bottom Panel Controller ─────────────────────────────────────────────
  const bottomPanel = document.getElementById('bottom-panel');
  const panelTabs = document.querySelectorAll<HTMLElement>('[data-panel]');
  const statusPanelBtn = document.getElementById('btn-toggle-panel');
  const gitBtn = document.getElementById('btn-git');
  const closePanelBtn = document.getElementById('close-panel');
  const panelContents: Record<PanelTab, HTMLElement | null> = {
    terminal: document.getElementById('panel-terminal'),
    stats: document.getElementById('panel-stats'),
    output: document.getElementById('panel-output'),
    contact: document.getElementById('panel-contact'),
    quicklinks: document.getElementById('panel-quicklinks'),
  };

  function selectPanelTab(tabId: PanelTab): void {
    panelTabs.forEach((tab) => {
      const active = tab.dataset.panel === tabId;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
    });

    (Object.keys(panelContents) as PanelTab[]).forEach((key) => {
      panelContents[key]?.classList.toggle('hidden', key !== tabId);
    });

    if (tabId === 'terminal' && panelOpen) terminal.focus();
    if (tabId === 'stats' && !statsLoaded) {
      statsLoaded = true;
      void fetchGitHubStats().then(renderGitHubStatsPanel);
    }
  }

  function setBottomPanelOpen(open: boolean, tab?: PanelTab): void {
    if (!bottomPanel) return;
    panelOpen = open;
    bottomPanel.style.height = open ? '255px' : '0px';
    statusPanelBtn?.setAttribute('aria-expanded', open ? 'true' : 'false');
    gitBtn?.classList.toggle('activity-active', open);
    if (open && tab) selectPanelTab(tab);
    else if (open) terminal.focus();
  }

  panelTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const id = tab.dataset.panel as PanelTab | undefined;
      if (id) selectPanelTab(id);
    });
  });

  statusPanelBtn?.addEventListener('click', () => setBottomPanelOpen(!panelOpen));
  gitBtn?.addEventListener('click', () => setBottomPanelOpen(!panelOpen, 'output'));
  closePanelBtn?.addEventListener('click', () => setBottomPanelOpen(false));

  // ── Quick Settings Popover ──────────────────────────────────────────────
  const settingsBtn = document.getElementById('btn-settings');
  const settingsPopover = document.getElementById('settings-popover');

  function closeSettings(): void {
    settingsPopover?.classList.add('hidden');
    settingsBtn?.setAttribute('aria-expanded', 'false');
  }

  settingsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = settingsPopover?.classList.toggle('hidden');
    settingsBtn.setAttribute('aria-expanded', isHidden ? 'false' : 'true');
  });

  document.addEventListener('click', (e) => {
    if (
      settingsPopover &&
      !settingsPopover.classList.contains('hidden') &&
      !settingsPopover.contains(e.target as Node) &&
      e.target !== settingsBtn
    ) {
      closeSettings();
    }
  });

  document.getElementById('menu-toggle-theme')?.addEventListener('click', () => {
    setTheme('toggle', true);
    closeSettings();
  });
  document.getElementById('menu-refresh-cms')?.addEventListener('click', () => {
    closeSettings();
    void syncPortfolio(true);
  });
  document.getElementById('menu-toggle-panel')?.addEventListener('click', () => {
    closeSettings();
    setBottomPanelOpen(!panelOpen, 'terminal');
  });
  document.getElementById('menu-open-search')?.addEventListener('click', () => {
    closeSettings();
    openSearch('');
  });

  // ── Project Cross-Filtering ─────────────────────────────────────────────
  const projectFilterInput = document.getElementById('project-filter-input') as HTMLInputElement | null;
  const projectFilterCount = document.getElementById('project-filter-count');
  const projectTechPill = document.getElementById('project-tech-filter-pill');
  const projectTechLabel = document.getElementById('project-tech-filter-label');
  const statusFilterButtons = document.querySelectorAll<HTMLElement>('[data-project-status]');

  function getFilteredProjects(): ProjectItem[] {
    const q = projectSearchQuery.trim().toLowerCase();
    const tech = projectTechFilter.trim().toLowerCase();

    return portfolioData.projects.filter((project) => {
      if (projectStatusFilter !== 'all' && project.status !== projectStatusFilter) return false;
      if (tech) {
        const hasTech =
          project.tech.some((t) => t.toLowerCase().includes(tech)) ||
          project.title.toLowerCase().includes(tech) ||
          project.description.toLowerCase().includes(tech);
        if (!hasTech) return false;
      }
      if (q) {
        const matches =
          project.title.toLowerCase().includes(q) ||
          project.description.toLowerCase().includes(q) ||
          project.tech.some((t) => t.toLowerCase().includes(q));
        if (!matches) return false;
      }
      return true;
    });
  }

  function applyProjectFilters(): void {
    const allCount = portfolioData.projects.length;
    const filtered = getFilteredProjects();
    const completedCount = portfolioData.projects.filter((p) => p.status === 'completed').length;
    const wipCount = portfolioData.projects.filter((p) => p.status === 'in-progress').length;

    statusFilterButtons.forEach((btn) => {
      const s = btn.dataset.projectStatus as ProjectStatusFilter;
      btn.classList.toggle('active', s === projectStatusFilter);
      if (s === 'all') btn.textContent = allCount > 0 ? `${t(activeLocale, 'filter.all')} (${allCount})` : t(activeLocale, 'filter.all');
      if (s === 'completed') btn.textContent = allCount > 0 ? `${t(activeLocale, 'filter.completed')} (${completedCount})` : t(activeLocale, 'filter.completed');
      if (s === 'in-progress') btn.textContent = allCount > 0 ? `${t(activeLocale, 'filter.wip')} (${wipCount})` : t(activeLocale, 'filter.wip');
    });

    if (projectFilterCount) {
      projectFilterCount.textContent =
        allCount > 0
          ? activeLocale === 'id'
            ? `Menampilkan ${filtered.length} dari ${allCount} proyek`
            : `Showing ${filtered.length} of ${allCount} projects`
          : '';
    }

    if (projectTechPill && projectTechLabel) {
      if (projectTechFilter) {
        projectTechLabel.textContent = projectTechFilter;
        projectTechPill.classList.remove('hidden');
      } else {
        projectTechPill.classList.add('hidden');
      }
    }

    const hasActiveFilter =
      projectStatusFilter !== 'all' || Boolean(projectSearchQuery.trim()) || Boolean(projectTechFilter);
    const emptyMsg = hasActiveFilter
      ? activeLocale === 'id'
        ? 'Tidak ada proyek yang cocok dengan filter saat ini.'
        : 'No projects match the current filter.'
      : undefined;

    renderProjectsGridOnly(
      filtered,
      openProjectModal,
      (tech) => filterProjectsByTech(tech, true),
      hasActiveFilter ? clearProjectFilters : undefined,
      emptyMsg
    );
  }

  function clearProjectFilters(): void {
    projectStatusFilter = 'all';
    projectSearchQuery = '';
    projectTechFilter = '';
    if (projectFilterInput) projectFilterInput.value = '';
    applyProjectFilters();
  }

  function filterProjectsByTech(tech: string, navigate = true): void {
    projectTechFilter = tech.trim();
    applyProjectFilters();
    if (navigate && projectTechFilter) {
      navigateToSection('projects');
      showToast(`Filtered projects by "${projectTechFilter}"`, 'info');
    }
  }

  statusFilterButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      projectStatusFilter = (btn.dataset.projectStatus as ProjectStatusFilter) || 'all';
      applyProjectFilters();
    });
  });

  projectFilterInput?.addEventListener('input', () => {
    projectSearchQuery = projectFilterInput.value;
    applyProjectFilters();
  });

  document.getElementById('btn-clear-tech-filter')?.addEventListener('click', () => {
    projectTechFilter = '';
    applyProjectFilters();
  });

  // ── Panel Resizer (Pointer Events + double-click reset) ─────────────────
  const resizer = document.querySelector<HTMLElement>('.panel-resizer');
  const panelContainer = resizer?.closest<HTMLElement>('.panel-container');
  const codePanel = panelContainer?.querySelector<HTMLElement>('.code-panel');

  function applySplitRatio(pct: number): void {
    if (!codePanel || !previewPanel) return;
    codePanel.style.width = `${pct}%`;
    previewPanel.style.width = `${100 - pct}%`;
  }

  if (resizer && panelContainer && codePanel && previewPanel) {
    let dragging = false;
    let startX = 0;
    let startWidth = 0;

    resizer.addEventListener('pointerdown', (e) => {
      if (vscodeWindow?.getAttribute('data-view-mode') !== 'split') return;
      dragging = true;
      startX = e.clientX;
      startWidth = codePanel.getBoundingClientRect().width;
      resizer.classList.add('dragging');
      resizer.setPointerCapture(e.pointerId);
      document.body.style.userSelect = 'none';
      e.preventDefault();
    });

    resizer.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const total = panelContainer.getBoundingClientRect().width;
      if (total <= 0) return;
      const clamped = Math.min(Math.max(startWidth + (e.clientX - startX), total * 0.18), total * 0.72);
      const pct = (clamped / total) * 100;
      applySplitRatio(pct);
      sessionStorage.setItem('panelSplitRatio', pct.toFixed(1));
    });

    const stopDrag = () => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('dragging');
      document.body.style.userSelect = '';
    };

    resizer.addEventListener('pointerup', stopDrag);
    resizer.addEventListener('pointercancel', stopDrag);

    resizer.addEventListener('dblclick', () => {
      applySplitRatio(34);
      sessionStorage.setItem('panelSplitRatio', '34');
      showToast('Split ratio reset to default', 'info');
    });

    const savedRatio = parseFloat(sessionStorage.getItem('panelSplitRatio') || '');
    if (!Number.isNaN(savedRatio) && savedRatio >= 18 && savedRatio <= 72) {
      applySplitRatio(savedRatio);
    }
  }

  if (previewPanel) {
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.target.getBoundingClientRect().width;
        previewPanel.querySelectorAll<HTMLElement>('.preview-hero-title').forEach((el) => {
          el.classList.remove('text-3xl', 'text-4xl', 'text-5xl');
          el.classList.add(w < 380 ? 'text-3xl' : w < 520 ? 'text-4xl' : 'text-5xl');
        });
        previewPanel.querySelectorAll<HTMLElement>('.preview-hero-subtitle').forEach((el) => {
          el.classList.remove('text-lg', 'text-xl', 'text-2xl');
          el.classList.add(w < 420 ? 'text-lg' : w < 560 ? 'text-xl' : 'text-2xl');
        });
      }
    });
    ro.observe(previewPanel);
  }

  // ── Project Detail Modal + Carousel ─────────────────────────────────────
  const modal = document.getElementById('project-detail-modal');
  const modalCloseBtn = document.getElementById('btn-close-project-modal');
  const modalPrevBtn = document.getElementById('modal-carousel-prev');
  const modalNextBtn = document.getElementById('modal-carousel-next');

  function updateCarouselView(): void {
    const imgEl = document.getElementById('modal-carousel-img') as HTMLImageElement | null;
    const skeletonEl = document.getElementById('modal-carousel-skeleton');
    const emptyEl = document.getElementById('modal-carousel-empty');
    const counter = document.getElementById('modal-carousel-counter');
    const thumbsContainer = document.getElementById('modal-carousel-thumbnails');

    const total = currentModalImages.length;
    const activeUrl = sanitizeUrl(currentModalImages[currentImageIndex] || '', '');

    if (imgEl && emptyEl) {
      if (activeUrl) {
        const isSameSrc = imgEl.getAttribute('src') === activeUrl && imgEl.complete;
        emptyEl.classList.add('hidden');
        imgEl.classList.remove('hidden');

        if (!isSameSrc) {
          imgEl.classList.add('opacity-0');
          skeletonEl?.classList.remove('hidden');
          imgEl.onload = () => {
            skeletonEl?.classList.add('hidden');
            imgEl.classList.remove('opacity-0');
          };
          imgEl.onerror = () => {
            skeletonEl?.classList.add('hidden');
            imgEl.classList.add('hidden');
            emptyEl.classList.remove('hidden');
          };
          imgEl.src = activeUrl;
        } else {
          skeletonEl?.classList.add('hidden');
          imgEl.classList.remove('opacity-0');
        }
      } else {
        skeletonEl?.classList.add('hidden');
        imgEl.removeAttribute('src');
        imgEl.classList.add('hidden');
        emptyEl.classList.remove('hidden');
      }
    }

    const showControls = total > 1;
    modalPrevBtn?.classList.toggle('hidden', !showControls);
    modalNextBtn?.classList.toggle('hidden', !showControls);
    counter?.classList.toggle('hidden', !showControls);
    thumbsContainer?.classList.toggle('hidden', !showControls);

    if (showControls && counter) {
      counter.textContent = `${currentImageIndex + 1} / ${total}`;
    }

    if (showControls && thumbsContainer) {
      thumbsContainer.innerHTML = currentModalImages
        .map((url, idx) => {
          const safe = sanitizeUrl(url, '');
          const activeClass =
            idx === currentImageIndex
              ? 'border-indigo-500 scale-105 shadow-md shadow-indigo-500/30'
              : 'border-slate-500/30 opacity-60 hover:opacity-100';
          return `<button type="button" class="w-16 h-12 rounded-lg overflow-hidden border-2 flex-shrink-0 transition-all ${activeClass}" data-thumb-index="${idx}" aria-label="View screenshot ${idx + 1}">
            <img src="${escapeHtml(safe)}" alt="Thumbnail ${idx + 1}" loading="lazy" decoding="async" class="w-full h-full object-cover" />
          </button>`;
        })
        .join('');

      thumbsContainer.querySelectorAll<HTMLElement>('[data-thumb-index]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.thumbIndex || '0', 10);
          if (!Number.isNaN(idx)) {
            currentImageIndex = idx;
            updateCarouselView();
          }
        });
      });
    }
  }

  function openProjectModal(projectId: string | number): void {
    const project = portfolioData.projects.find((p) => String(p.id) === String(projectId));
    if (!project || !modal) return;

    lastFocusedElement = document.activeElement as HTMLElement | null;

    const title = document.getElementById('modal-project-title');
    const status = document.getElementById('modal-project-status');
    const desc = document.getElementById('modal-project-desc');
    const tech = document.getElementById('modal-project-tech');
    const github = document.getElementById('modal-project-github') as HTMLAnchorElement | null;
    const demo = document.getElementById('modal-project-demo') as HTMLAnchorElement | null;

    if (title) title.textContent = project.title;
    if (status) {
      status.innerHTML =
        project.status === 'completed'
          ? `<span class="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-teal-500/10 text-teal-400 border-teal-500/25">✓ Completed</span>`
          : `<span class="text-[11px] font-mono px-2.5 py-0.5 rounded-full border bg-amber-500/10 text-amber-400 border-amber-500/25">⚙ In Progress</span>`;
    }
    if (desc) desc.textContent = project.description || 'No detailed description provided.';
    if (tech) {
      tech.innerHTML = project.tech
        .map((t) => `<span class="skill-tag tag-blue text-xs font-mono">${escapeHtml(t)}</span>`)
        .join('');
    }

    const safeGithub = sanitizeUrl(project.github, '#');
    if (github) {
      github.href = safeGithub;
      github.style.display = safeGithub !== '#' ? 'inline-flex' : 'none';
    }

    const safeDemo = sanitizeUrl(project.demo, '#');
    if (demo) {
      demo.href = safeDemo;
      demo.style.display = safeDemo !== '#' ? 'inline-flex' : 'none';
    }

    currentModalImages = project.images.length > 0 ? project.images : [];
    currentImageIndex = 0;
    updateCarouselView();

    modal.classList.remove('hidden');
    void modal.offsetHeight;
    modal.classList.remove('opacity-0', 'pointer-events-none');
    modal.classList.add('opacity-100', 'pointer-events-auto');
    if (window.location.hash !== `#project-${project.id}`) {
      history.pushState(null, '', `#project-${project.id}`);
    }
    modalCloseBtn?.focus();
    closeMobileSidebar();
  }

  function closeProjectModal(syncHash = true): void {
    if (!modal || modal.classList.contains('hidden')) return;
    modal.classList.remove('opacity-100', 'pointer-events-auto');
    modal.classList.add('opacity-0', 'pointer-events-none');
    if (syncHash && window.location.hash.startsWith('#project-')) {
      history.replaceState(null, '', `#${currentActiveSection || 'projects'}`);
    }
    window.setTimeout(() => {
      modal.classList.add('hidden');
      lastFocusedElement?.focus();
    }, 200);
  }

  function stepCarousel(delta: number): void {
    if (currentModalImages.length <= 1) return;
    currentImageIndex =
      (currentImageIndex + delta + currentModalImages.length) % currentModalImages.length;
    updateCarouselView();
  }

  modalCloseBtn?.addEventListener('click', () => closeProjectModal());
  modal?.addEventListener('click', (e) => {
    if (e.target === modal) closeProjectModal();
  });
  modalPrevBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    stepCarousel(-1);
  });
  modalNextBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    stepCarousel(1);
  });

  // Touch swipe navigation inside the project carousel stage
  const modalStage = modal?.querySelector<HTMLElement>('.project-modal-stage');
  if (modalStage) {
    attachHorizontalSwipe(modalStage, (dir) => stepCarousel(dir === 'next' ? 1 : -1));
  }

  // ── Interactive Terminal ────────────────────────────────────────────────
  const terminal = initInteractiveTerminal({
    getData: () => portfolioData,
    navigate: navigateToSection,
    openProject: openProjectModal,
    setTheme: (t) => setTheme(t, true),
    setPreset: (p) => setThemePreset(p, true),
    setMode: (m) => updateViewMode(m, true),
    refreshCms: () => void syncPortfolio(true),
    filterProjectsByTech: (tech) => {
      if (!tech) clearProjectFilters();
      else filterProjectsByTech(tech, true);
    },
    getTheme,
  });

  // ── Search & Command Palette Overlay ────────────────────────────────────
  const searchOverlay = document.getElementById('search-overlay');
  const searchInput = document.getElementById('search-input') as HTMLInputElement | null;
  const searchResults = document.getElementById('search-results');
  const searchModeBadge = document.getElementById('search-mode-badge');
  const searchBtn = document.getElementById('btn-search');

  function getCommands(): PaletteItem[] {
    return [
      { kind: 'command', name: 'View: Toggle Color Theme', description: `Currently ${getTheme()} mode`, action: () => setTheme('toggle', true) },
      { kind: 'command', name: 'Theme Preset: VS Dark+', description: 'Classic VS Code dark theme', action: () => setThemePreset('dark-plus', true) },
      { kind: 'command', name: 'Theme Preset: Tokyo Night', description: 'Deep indigo-blue night palette', action: () => setThemePreset('tokyo-night', true) },
      { kind: 'command', name: 'Theme Preset: Dracula', description: 'High-contrast purple dark palette', action: () => setThemePreset('dracula', true) },
      { kind: 'command', name: 'Theme Preset: GitHub Light', description: 'Clean bright workspace palette', action: () => setThemePreset('light', true) },
      { kind: 'command', name: 'Resume: Open Print-Friendly View', description: 'ATS-friendly /resume page ready to print', action: () => { window.location.href = '/resume'; } },
      { kind: 'command', name: 'View: Toggle Language (EN / ID)', description: `Currently ${activeLocale.toUpperCase()}`, action: toggleLocale },
      { kind: 'command', name: 'View: Toggle 3D Hero Animation', description: `Currently ${isHero3DEnabled() ? 'On' : 'Off'}`, action: toggleHero3D },
      { kind: 'command', name: 'GitHub: Open Stats Panel', description: 'Show repos, stars, and top languages', action: () => setBottomPanelOpen(true, 'stats') },
      { kind: 'command', name: 'View: Split Mode', description: 'Show Code and Preview side by side', action: () => updateViewMode('split', true) },
      { kind: 'command', name: 'View: Code Mode', description: 'Developer view (code only)', action: () => updateViewMode('code', true) },
      { kind: 'command', name: 'View: Preview Mode', description: 'Visual recruiter preview only', action: () => updateViewMode('preview', true) },
      { kind: 'command', name: 'Terminal: Focus Portfolio Shell', description: 'Run commands like neofetch or projects', shortcut: 'Ctrl+J', action: () => setBottomPanelOpen(true, 'terminal') },
      { kind: 'command', name: 'View: Toggle Explorer Sidebar', description: 'Show or hide workspace tree', action: toggleSidebar },
      { kind: 'command', name: 'CMS: Refresh GitHub Issues', description: 'Bypass cache and fetch latest issues', action: () => void syncPortfolio(true) },
      { kind: 'command', name: 'Editor: Reopen All Tabs', description: 'Restore closed editor tabs', action: reopenAllTabs },
      { kind: 'command', name: 'Editor: Reset Split Ratio', description: 'Reset divider to 34% / 66%', action: () => { applySplitRatio(34); sessionStorage.setItem('panelSplitRatio', '34'); showToast('Split ratio reset', 'info'); } },
      { kind: 'command', name: 'Projects: Clear Filters', description: 'Show all portfolio projects', action: () => { clearProjectFilters(); navigateToSection('projects'); } },
      { kind: 'command', name: 'GitHub: Open Repository', description: GITHUB_REPO_FULL, action: () => window.open(GITHUB_REPO_URL, '_blank', 'noopener') },
    ];
  }

  function getContentIndex(): PaletteItem[] {
    const baseFiles: PaletteItem[] = FILE_ORDER.map((id) => ({
      kind: 'file',
      section: id,
      name: FILE_META[id].file,
      description: `Open ${FILE_META[id].lang} file`,
    }));
    const projectEntries: PaletteItem[] = portfolioData.projects.map((p) => ({
      kind: 'project',
      section: 'projects',
      name: p.title,
      description: p.description || p.tech.join(', '),
      projectId: p.id,
    }));
    const skillEntries: PaletteItem[] = Object.entries(portfolioData.skills).flatMap(([cat, list]) =>
      list.map((s) => ({
        kind: 'skill',
        section: 'skills',
        name: s.name,
        description: `${cat.charAt(0).toUpperCase() + cat.slice(1)} Skill · Click to filter projects`,
        action: () => filterProjectsByTech(s.name, true),
      }))
    );
    const expEntries: PaletteItem[] = portfolioData.experiences.map((exp) => ({
      kind: 'experience',
      section: 'about',
      name: `${exp.role}${exp.company ? ` @ ${exp.company}` : ''}`,
      description: exp.period || exp.description,
    }));
    return [...baseFiles, ...projectEntries, ...skillEntries, ...expEntries];
  }

  function executePaletteItem(item: PaletteItem): void {
    closeSearch();
    if (item.action) {
      item.action();
    } else if (item.projectId !== undefined) {
      navigateToSection('projects');
      openProjectModal(item.projectId);
    } else if (item.section) {
      navigateToSection(item.section);
    }
  }

  function highlightActivePaletteRow(): void {
    if (!searchResults) return;
    searchResults.querySelectorAll<HTMLElement>('[data-palette-idx]').forEach((row) => {
      const idx = parseInt(row.dataset.paletteIdx || '-1', 10);
      const active = idx === activePaletteIndex;
      row.classList.toggle('palette-row-active', active);
      row.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) row.scrollIntoView({ block: 'nearest' });
    });
  }

  function renderSearchResults(rawQuery: string): void {
    if (!searchResults) return;
    const isCommandMode = rawQuery.trimStart().startsWith('>');
    const cleanQuery = (isCommandMode ? rawQuery.trimStart().slice(1) : rawQuery).trim().toLowerCase();

    if (searchModeBadge) {
      searchModeBadge.textContent = isCommandMode ? 'CMD' : 'SEARCH';
    }

    const pool = isCommandMode ? getCommands() : getContentIndex();
    const filtered = cleanQuery
      ? pool.filter(
          (item) =>
            item.name.toLowerCase().includes(cleanQuery) ||
            item.description.toLowerCase().includes(cleanQuery)
        )
      : isCommandMode
        ? pool
        : pool.slice(0, 8);

    activePaletteItems = filtered;
    activePaletteIndex = 0;

    if (filtered.length === 0) {
      searchResults.innerHTML = `<div class="p-4 text-center text-xs font-mono" style="color: var(--vscode-text-muted);">No results found for "${escapeHtml(rawQuery.trim())}"</div>`;
      return;
    }

    const iconMap: Record<PaletteItem['kind'], string> = {
      file: '📄',
      skill: '⚡',
      experience: '💼',
      project: '📦',
      command: '⌘',
    };

    searchResults.innerHTML = filtered
      .map(
        (item, idx) => `
        <button
          type="button"
          role="option"
          aria-selected="${idx === 0 ? 'true' : 'false'}"
          data-palette-idx="${idx}"
          class="palette-row ${idx === 0 ? 'palette-row-active' : ''} w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors"
        >
          <span aria-hidden="true" class="flex-shrink-0 w-5 text-center">${iconMap[item.kind]}</span>
          <div class="flex-1 min-w-0">
            <div class="text-sm font-mono truncate" style="color: var(--vscode-text);">${escapeHtml(item.name)}</div>
            <div class="text-xs truncate" style="color: var(--vscode-text-muted);">${escapeHtml(item.description)}</div>
          </div>
          ${
            item.shortcut
              ? `<kbd class="text-[10px] px-1.5 py-0.5 rounded font-mono flex-shrink-0" style="background: var(--vscode-hover); color: var(--vscode-text-muted); border: 1px solid var(--vscode-border);">${escapeHtml(item.shortcut)}</kbd>`
              : `<span class="text-[10px] px-1.5 py-0.5 rounded font-mono flex-shrink-0" style="background: var(--vscode-hover); color: var(--vscode-text-muted);">${item.kind}</span>`
          }
        </button>
      `
      )
      .join('');

    searchResults.querySelectorAll<HTMLElement>('[data-palette-idx]').forEach((row) => {
      row.addEventListener('click', () => {
        const idx = parseInt(row.dataset.paletteIdx || '-1', 10);
        const item = activePaletteItems[idx];
        if (item) executePaletteItem(item);
      });
    });
  }

  function openSearch(prefix = ''): void {
    searchOverlay?.classList.remove('hidden');
    if (searchInput) searchInput.value = prefix;
    renderSearchResults(prefix);
    window.setTimeout(() => searchInput?.focus(), 40);
  }

  function closeSearch(): void {
    searchOverlay?.classList.add('hidden');
    if (searchInput) searchInput.value = '';
    activePaletteItems = [];
    activePaletteIndex = 0;
  }

  searchBtn?.addEventListener('click', () => openSearch(''));
  document.getElementById('btn-switch-to-commands')?.addEventListener('click', () => openSearch('>'));
  searchOverlay?.addEventListener('click', (e) => {
    if (e.target === searchOverlay) closeSearch();
  });
  searchInput?.addEventListener('input', () => renderSearchResults(searchInput.value));
  searchInput?.addEventListener('keydown', (e) => {
    if (activePaletteItems.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      activePaletteIndex = (activePaletteIndex + 1) % activePaletteItems.length;
      highlightActivePaletteRow();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      activePaletteIndex =
        (activePaletteIndex - 1 + activePaletteItems.length) % activePaletteItems.length;
      highlightActivePaletteRow();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = activePaletteItems[activePaletteIndex];
      if (chosen) executePaletteItem(chosen);
    }
  });

  // ── Global Keyboard Shortcuts ───────────────────────────────────────────
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      openSearch('>');
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (searchOverlay?.classList.contains('hidden')) openSearch('');
      else closeSearch();
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
      e.preventDefault();
      setBottomPanelOpen(!panelOpen, panelOpen ? undefined : 'terminal');
      return;
    }

    if (e.key === 'Escape') {
      if (searchOverlay && !searchOverlay.classList.contains('hidden')) closeSearch();
      else if (modal && !modal.classList.contains('hidden')) closeProjectModal();
      else if (settingsPopover && !settingsPopover.classList.contains('hidden')) closeSettings();
      else closeMobileSidebar();
      return;
    }

    if (e.key === 'Tab') {
      if (searchOverlay && !searchOverlay.classList.contains('hidden')) {
        trapFocusInContainer(searchOverlay, e);
        return;
      }
      if (modal && !modal.classList.contains('hidden')) {
        trapFocusInContainer(modal, e);
        return;
      }
    }

    if (modal && !modal.classList.contains('hidden')) {
      if (e.key === 'ArrowLeft') stepCarousel(-1);
      if (e.key === 'ArrowRight') stepCarousel(1);
    }
  });

  // ── Contact Form (WhatsApp + Email Fallback) ────────────────────────────
  const contactForm = document.getElementById('contact-whatsapp-form') as HTMLFormElement | null;
  contactForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = document.getElementById('contact-name-input') as HTMLInputElement | null;
    const msgInput = document.getElementById('contact-message-input') as HTMLTextAreaElement | null;
    const name = nameInput?.value.trim() || '';
    const message = msgInput?.value.trim() || '';
    const phone = sanitizePhone(portfolioData.about?.whatsapp, DEFAULT_WHATSAPP);
    const text =
      activeLocale === 'id'
        ? `Halo, nama saya ${name}.\n\n${message}`
        : `Hello, my name is ${name}.\n\n${message}`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
    showToast(
      activeLocale === 'id' ? 'Membuka WhatsApp...' : 'Opening WhatsApp chat...',
      'success'
    );
  });

  document.getElementById('btn-send-email')?.addEventListener('click', () => {
    const nameInput = document.getElementById('contact-name-input') as HTMLInputElement | null;
    const msgInput = document.getElementById('contact-message-input') as HTMLTextAreaElement | null;
    const name = nameInput?.value.trim() || '';
    const message = msgInput?.value.trim() || '';
    const email = portfolioData.about?.email || 'masrizki87@gmail.com';
    const subject = name ? `Portfolio Inquiry from ${name}` : 'Portfolio Inquiry';
    const body = name ? `${message}\n\n— ${name}` : message;
    window.location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    showToast(
      activeLocale === 'id' ? 'Membuka aplikasi email...' : 'Opening email client...',
      'info'
    );
  });

  // ── GitHub Issues CMS Sync ──────────────────────────────────────────────
  document.getElementById('btn-refresh-cms')?.addEventListener('click', () => {
    void syncPortfolio(true);
  });

  function applyHashRoute(): void {
    const hash = window.location.hash.replace(/^#/, '').trim();
    if (!hash) return;
    if (hash.startsWith('project-')) {
      const id = hash.slice('project-'.length);
      if (portfolioData.projects.some((p) => String(p.id) === id)) {
        navigateToSection('projects', false);
        openProjectModal(id);
      }
      return;
    }
    if (modal && !modal.classList.contains('hidden')) {
      closeProjectModal(false);
    }
    if (FILE_META[hash]) {
      navigateToSection(hash, false);
    }
  }

  window.addEventListener('hashchange', applyHashRoute);

  async function syncPortfolio(forceRefresh = false): Promise<void> {
    setStatusSync('CMS: Syncing...');
    logOutput(
      `[GitHub Sync] ${forceRefresh ? 'Refreshing' : 'Fetching'} issues from ${GITHUB_REPO_FULL}...`
    );

    const result = await fetchPortfolioFromGitHub({ forceRefresh });
    portfolioData = result.data;

    revealPrimarySections();

    if (result.data.about) renderAbout(result.data.about);
    renderExperiences(result.data.experiences);
    renderSkills(result.data.skills, (skillName) => {
      if (skillName) filterProjectsByTech(skillName, true);
      else navigateToSection('skills');
    });
    renderProjects(result.data.projects, openProjectModal, (tech) =>
      filterProjectsByTech(tech, true)
    );
    applyProjectFilters();
    refreshCodeGutter();
    applyHashRoute();

    if (result.source === 'error') {
      setStatusSync('CMS: Offline');
      logOutput(`[GitHub Sync] Error: ${result.error || 'Unable to reach GitHub API.'}`);
      showSyncBanner(
        'error',
        `Could not load content from GitHub Issues (${result.error || 'network error'}).`,
        () => void syncPortfolio(true)
      );
      if (forceRefresh) showToast('Failed to refresh GitHub CMS', 'error');
      return;
    }

    if (result.source === 'cache-fallback') {
      setStatusSync('CMS: Cached');
      logOutput(`[GitHub Sync] ${result.error} Using cached data (${result.issueCount} issues).`);
      showSyncBanner(
        'warning',
        `Showing cached portfolio data (${result.error || 'API unavailable'}).`,
        () => void syncPortfolio(true)
      );
      if (forceRefresh) showToast('API unavailable — showing cached data', 'warning');
      return;
    }

    if (!hasAnyPortfolioContent(result.data)) {
      setStatusSync('CMS: Empty');
      logOutput(
        `[GitHub Sync] Connected (${result.issueCount} closed issues found), but none matched about/experience/skill/project labels.`
      );
      showSyncBanner(
        'info',
        `Connected to ${GITHUB_REPO_FULL}, but no closed issues with labels about, experience, skill, or project were found yet.`,
        () => void syncPortfolio(true)
      );
      return;
    }

    hideSyncBanner();
    const totalSkills = Object.values(result.data.skills).flat().length;
    setStatusSync(
      `CMS: ${result.data.projects.length}P · ${totalSkills}S${result.source === 'cache' ? ' (cached)' : ''}`
    );
    logOutput(
      `[GitHub Sync] Ready (${result.source}). Loaded ${result.data.projects.length} projects, ${totalSkills} skills, ${result.data.experiences.length} experience items.`
    );
    if (forceRefresh) {
      showToast(`CMS synced: ${result.data.projects.length} projects, ${totalSkills} skills`, 'success');
    }
  }

  void syncPortfolio(false);
  initHeroScene();
}
