import {
  DEFAULT_WHATSAPP,
  GITHUB_ISSUES_URL,
  GITHUB_REPO_URL,
  type AboutData,
  type ProjectItem,
  type SkillsMap,
  type WorkExperience,
} from './github-cms';
import { escapeHtml, getInitials, sanitizeColor, sanitizePhone, sanitizeUrl } from './sanitize';

function setText(id: string, value: string): void {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function setAttr(id: string, attr: string, value: string): void {
  const el = document.getElementById(id);
  if (el) el.setAttribute(attr, value);
}

function replayFadeAnimations(container: HTMLElement): void {
  container.querySelectorAll<HTMLElement>('.animate-fade-in-up').forEach((el) => {
    el.style.animation = 'none';
    void el.offsetHeight;
    el.style.animation = '';
  });
}

export function revealPrimarySections(): void {
  const idxSkeleton = document.getElementById('preview-index-skeleton');
  const idxContent = document.getElementById('preview-index-content');
  if (idxSkeleton) idxSkeleton.classList.add('hidden');
  if (idxContent) {
    idxContent.classList.remove('hidden');
    replayFadeAnimations(idxContent);
  }

  const abtSkeleton = document.getElementById('preview-about-skeleton');
  const abtContent = document.getElementById('preview-about-content');
  if (abtSkeleton) abtSkeleton.classList.add('hidden');
  if (abtContent) {
    abtContent.classList.remove('hidden');
    replayFadeAnimations(abtContent);
  }
}

export function showSyncBanner(
  kind: 'info' | 'warning' | 'error',
  message: string,
  onRetry?: () => void
): void {
  const banner = document.getElementById('cms-sync-banner');
  if (!banner) return;

  banner.classList.remove('hidden', 'banner-info', 'banner-warning', 'banner-error');
  banner.classList.add(`banner-${kind}`);

  banner.innerHTML = `
    <div class="flex items-start gap-3 flex-1 min-w-0">
      <span class="banner-dot flex-shrink-0 mt-1.5"></span>
      <div class="min-w-0 flex-1">
        <p class="text-xs font-mono leading-relaxed">${escapeHtml(message)}</p>
      </div>
    </div>
    <div class="flex items-center gap-2 flex-shrink-0">
      ${onRetry ? `<button type="button" id="btn-retry-cms-sync" class="banner-btn">Retry</button>` : ''}
      <a href="${escapeHtml(GITHUB_ISSUES_URL)}" target="_blank" rel="noopener" class="banner-btn banner-btn-ghost">Issues</a>
      <button type="button" id="btn-dismiss-cms-banner" class="banner-dismiss" aria-label="Dismiss notice">&times;</button>
    </div>
  `;

  banner.querySelector('#btn-retry-cms-sync')?.addEventListener('click', () => {
    onRetry?.();
  });
  banner.querySelector('#btn-dismiss-cms-banner')?.addEventListener('click', () => {
    banner.classList.add('hidden');
  });
}

export function hideSyncBanner(): void {
  const banner = document.getElementById('cms-sync-banner');
  if (banner) banner.classList.add('hidden');
}

export function renderAbout(about: AboutData): void {
  const safeName = about.name || 'Rizky Pratama Yudha';
  const safeTitle = about.title || 'Developer';
  const safeDesc = about.description || '';
  const safeLocation = about.location || 'Indonesia';
  const safeEducation = about.education || '-';
  const safeEmail = about.email || '';
  const safeGithub = sanitizeUrl(about.github, GITHUB_REPO_URL);
  const safeCv = sanitizeUrl(about.cv, '#');
  const safePhone = sanitizePhone(about.whatsapp, DEFAULT_WHATSAPP);
  const safeAvatar = sanitizeUrl(about.avatar, '');

  // Preview Index Hero
  setText('preview-index-name-gradient', safeName);
  setText('preview-index-title', safeTitle);
  setText('preview-index-desc', safeDesc);
  setText('preview-index-location', safeLocation);
  setText('preview-index-education', safeEducation);
  setAttr('preview-index-education', 'title', safeEducation);

  const indexCv = document.getElementById('preview-index-cv') as HTMLAnchorElement | null;
  if (indexCv) {
    indexCv.setAttribute('href', safeCv);
    if (safeCv === '#') {
      indexCv.classList.add('opacity-50', 'pointer-events-none');
      indexCv.setAttribute('aria-disabled', 'true');
    } else {
      indexCv.classList.remove('opacity-50', 'pointer-events-none');
      indexCv.removeAttribute('aria-disabled');
    }
  }

  // Code Panel: Index
  setText('code-index-name', safeName);
  setText('code-index-title', safeTitle);
  setText('code-index-desc', safeDesc);
  setText('code-index-github', safeGithub);
  setText('code-index-email', safeEmail);

  // Preview About
  setText('preview-about-name', safeName);
  setText('preview-about-title', safeTitle);
  setText('code-about-author', safeName);
  setText('code-about-bio', about.bio || '');

  const aboutEmail = document.getElementById('preview-about-email');
  if (aboutEmail) {
    if (safeEmail) {
      aboutEmail.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg><span>${escapeHtml(safeEmail)}</span>`;
      aboutEmail.classList.remove('hidden');
    } else {
      aboutEmail.classList.add('hidden');
    }
  }

  const aboutLocDet = document.getElementById('preview-about-location-detail');
  if (aboutLocDet) {
    aboutLocDet.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg><span>${escapeHtml(safeLocation)}</span>`;
  }

  const avatarFallback = document.getElementById('preview-about-avatar-fallback');
  if (avatarFallback) avatarFallback.textContent = getInitials(safeName);

  const avatarImg = document.getElementById('preview-about-avatar') as HTMLImageElement | null;
  if (avatarImg && safeAvatar) {
    const isSame = avatarImg.getAttribute('src') === safeAvatar;
    if (!isSame) {
      avatarImg.classList.add('opacity-0');
      avatarImg.src = safeAvatar;
    }
    avatarImg.style.display = 'block';
    if (avatarImg.complete && avatarImg.naturalWidth > 0) {
      avatarImg.classList.remove('opacity-0');
    }
  }

  const bioContainer = document.getElementById('preview-about-bio-container');
  if (bioContainer) {
    const paragraphs = (about.bio || '')
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    bioContainer.innerHTML =
      paragraphs.length > 0
        ? paragraphs.map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br />')}</p>`).join('')
        : '<p class="italic opacity-60">No biography published yet.</p>';
  }

  // Education timeline
  const timelineContainer = document.getElementById('preview-about-timeline');
  if (timelineContainer) {
    if (about.education_timeline.length > 0) {
      timelineContainer.innerHTML = about.education_timeline
        .map(
          (item, i) => `
          <div class="relative animate-fade-in-up stagger-${Math.min(i + 1, 8)}">
            <div class="timeline-dot timeline-dot-indigo"></div>
            <div class="preview-card ${i % 2 === 0 ? 'card-blue' : 'card-purple'} rounded-xl p-4 space-y-2">
              <span class="pill-badge pill-badge-purple text-[10px] px-2 py-0.5">${escapeHtml(item.period || '')}</span>
              <h5 class="font-bold text-slate-200 mt-1 text-sm font-display">${escapeHtml(item.institution || '')}</h5>
              <p class="text-xs text-indigo-400 font-mono">${escapeHtml(item.major || '')}</p>
              <p class="text-xs text-slate-400/80 leading-relaxed">${escapeHtml(item.description || '')}</p>
            </div>
          </div>
        `
        )
        .join('');
    } else {
      timelineContainer.innerHTML =
        '<p class="text-xs font-mono text-slate-500 italic pl-1">No education timeline entries yet.</p>';
    }
  }

  // Contact links (preview + bottom panel + code panel)
  setAttr('preview-contact-whatsapp', 'href', `https://wa.me/${safePhone}`);
  setAttr('preview-contact-github', 'href', safeGithub);
  if (safeEmail) {
    setAttr('preview-contact-email', 'href', `mailto:${safeEmail}`);
  }

  setText('code-contact-name', safeName);
  setText('code-contact-title', safeTitle);
  setText('code-contact-email', safeEmail);
  setText('code-contact-whatsapp', safePhone);
  setText('code-contact-github', safeGithub);
  setText('code-contact-location', safeLocation);

  // Sync BottomPanel contact fields
  setText('bp-contact-comment', `// ${safeName}`);
  setText('bp-contact-name', `"${safeName}"`);
  setText('bp-contact-location', `"${safeLocation}"`);
  const bpEmail = document.getElementById('bp-contact-email');
  if (bpEmail) {
    bpEmail.textContent = `"${safeEmail}"`;
    if (safeEmail) bpEmail.setAttribute('href', `mailto:${safeEmail}`);
  }
  const bpWa = document.getElementById('bp-contact-whatsapp');
  if (bpWa) {
    bpWa.textContent = `"${safePhone}"`;
    bpWa.setAttribute('href', `https://wa.me/${safePhone}`);
  }
  const bpGithub = document.getElementById('bp-contact-github');
  if (bpGithub) {
    bpGithub.textContent = `"${safeGithub}"`;
    bpGithub.setAttribute('href', safeGithub);
  }
  const bpQuickGithub = document.getElementById('bp-quick-github');
  if (bpQuickGithub) bpQuickGithub.setAttribute('href', safeGithub);
  const bpQuickEmail = document.getElementById('bp-quick-email');
  if (bpQuickEmail && safeEmail) bpQuickEmail.setAttribute('href', `mailto:${safeEmail}`);
  const bpQuickWa = document.getElementById('bp-quick-whatsapp');
  if (bpQuickWa) bpQuickWa.setAttribute('href', `https://wa.me/${safePhone}`);
}

export function renderExperiences(experiences: WorkExperience[]): void {
  const expContainer = document.getElementById('preview-about-experience');
  if (!expContainer) return;

  if (experiences.length === 0) {
    expContainer.innerHTML =
      '<p class="text-xs font-mono text-slate-500 italic pl-1">No work experience entries yet. Add one via GitHub Issues.</p>';
    return;
  }

  expContainer.innerHTML = experiences
    .map(
      (item, i) => `
      <div class="relative animate-fade-in-up stagger-${Math.min(i + 1, 8)}">
        <div class="timeline-dot timeline-dot-teal"></div>
        <div class="preview-card ${i % 2 === 0 ? 'card-teal' : 'card-blue'} rounded-xl p-4 space-y-2">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <span class="pill-badge pill-badge-teal text-[10px] px-2 py-0.5">${escapeHtml(item.period || '')}</span>
            ${item.location ? `<span class="text-[10px] font-mono text-slate-500">${escapeHtml(item.location)}</span>` : ''}
          </div>
          <h5 class="font-bold text-slate-200 mt-1 text-sm font-display">${escapeHtml(item.role || '')}</h5>
          <p class="text-xs text-teal-400 font-mono font-semibold">${escapeHtml(item.company || '')}</p>
          <p class="text-xs text-slate-400/80 leading-relaxed whitespace-pre-line">${escapeHtml(item.description || '')}</p>
          ${
            item.technologies && item.technologies.length > 0
              ? `<div class="flex flex-wrap gap-1.5 pt-1">
                  ${item.technologies.map((t) => `<span class="skill-tag tag-teal text-[10px]">${escapeHtml(t)}</span>`).join('')}
                </div>`
              : ''
          }
        </div>
      </div>
    `
    )
    .join('');
}

export function renderSkills(
  skills: SkillsMap,
  onSelectSkill?: (skillName?: string) => void
): void {
  const skillsGrid = document.getElementById('preview-skills-grid');
  const codeSkillsJson = document.getElementById('code-skills-json');
  const sidebarSkills = document.getElementById('skills-children');

  const entries = Object.entries(skills).filter(([, list]) => list.length > 0);
  const totalSkills = entries.reduce((acc, [, list]) => acc + list.length, 0);

  if (totalSkills === 0) {
    if (skillsGrid) {
      skillsGrid.innerHTML = `
        <div class="preview-card rounded-xl p-6 bento-span-2 text-center space-y-2">
          <p class="text-sm font-mono text-slate-400">No skills published yet.</p>
          <p class="text-xs text-slate-500">Create and close a GitHub Issue labeled <code class="px-1.5 py-0.5 rounded bg-white/5">skill</code> to display it here.</p>
        </div>
      `;
    }
    if (codeSkillsJson) {
      codeSkillsJson.innerHTML = `<span class="comment">// No skills synced from GitHub Issues yet.</span>\n<span class="bracket">{}</span>`;
    }
    return;
  }

  if (skillsGrid) {
    const cardColors = ['card-blue', 'card-teal', 'card-purple', 'card-pink'];
    const tagColors = ['tag-blue', 'tag-teal', 'tag-purple', 'tag-pink', 'tag-orange'];

    skillsGrid.innerHTML = entries
      .map(([category, list], catIdx) => {
        const cardColor = cardColors[catIdx % cardColors.length];
        const accent = sanitizeColor(list[0]?.color, '#6366f1');
        return `
          <div class="preview-card ${cardColor} rounded-xl p-5 space-y-4">
            <h3 class="font-semibold text-sm uppercase tracking-wider text-slate-400 flex items-center gap-2 font-display">
              <span class="w-2 h-2 rounded-full flex-shrink-0" style="background: ${accent};"></span>
              ${escapeHtml(category)}
              <span class="ml-auto text-[10px] font-mono opacity-60">${list.length}</span>
            </h3>
            <div class="flex flex-wrap gap-2 pt-1">
              ${list
                .map((skill, sIdx) => {
                  const safeIcon = sanitizeUrl(skill.icon, '');
                  const safeColor = sanitizeColor(skill.color, '#007acc');
                  return `
                    <button
                      type="button"
                      class="skill-tag skill-tag-clickable ${tagColors[sIdx % tagColors.length]} inline-flex items-center gap-1.5"
                      data-skill-filter="${escapeHtml(skill.name)}"
                      title="Filter projects using ${escapeHtml(skill.name)}"
                    >
                      ${
                        safeIcon
                          ? `<img src="${escapeHtml(safeIcon)}" alt="${escapeHtml(skill.name)}" loading="lazy" decoding="async" width="16" height="16" class="w-4 h-4 object-contain flex-shrink-0" onerror="this.style.display='none'" />`
                          : `<span class="w-2 h-2 rounded-full flex-shrink-0" style="background: ${safeColor};"></span>`
                      }
                      <span>${escapeHtml(skill.name)}</span>
                    </button>
                  `;
                })
                .join('')}
            </div>
          </div>
        `;
      })
      .join('');

    skillsGrid.querySelectorAll<HTMLElement>('[data-skill-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onSelectSkill?.(btn.dataset.skillFilter);
      });
    });
  }

  if (codeSkillsJson) {
    const body = entries
      .map(([category, list], catIdx) => {
        const items = list
          .map((skill, skillIdx) => {
            const safeColor = sanitizeColor(skill.color, '#007acc');
            const safeIcon = sanitizeUrl(skill.icon, '');
            const iconPart = safeIcon
              ? `, <span class="key">"icon"</span>: <span class="string">"${escapeHtml(safeIcon)}"</span>`
              : '';
            return `    <span class="bracket">{</span> <span class="key">"name"</span>: <span class="string">"${escapeHtml(skill.name)}"</span>, <span class="key">"color"</span>: <span class="string">"${safeColor}"</span>${iconPart} <span class="bracket">}</span>${skillIdx < list.length - 1 ? ',' : ''}`;
          })
          .join('\n');
        return `  <span class="key">"${escapeHtml(category)}"</span>: <span class="bracket">[</span>\n${items}\n  <span class="bracket">]</span>${catIdx < entries.length - 1 ? ',' : ''}`;
      })
      .join('\n');

    codeSkillsJson.innerHTML = `<span class="comment">/**\n * Skills &amp; Technologies (Synced from GitHub Issues)\n */</span>\n<span class="bracket">{</span>\n${body}\n<span class="bracket">}</span>`;
  }

  if (sidebarSkills) {
    sidebarSkills.innerHTML = entries
      .map(
        ([category, list]) => `
        <div>
          <div class="folder-item" style="padding-left: 32px;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" class="flex-shrink-0" aria-hidden="true">
              <path d="M22 19a2 2 0 01-2 2H4a2 2 0 01-2-2V5a2 2 0 012-2h5l2 3h9a2 2 0 012 2z"></path>
            </svg>
            <span class="text-[12px] font-mono truncate">${escapeHtml(category)}/</span>
          </div>
          ${list
            .map(
              (skill) => `
              <button type="button" class="file-item" style="padding-left: 44px;" data-skill="${escapeHtml(skill.name)}">
                <span class="w-2 h-2 rounded-full flex-shrink-0" style="background: ${sanitizeColor(skill.color, '#007acc')};"></span>
                <span class="truncate flex-1">${escapeHtml(skill.name.toLowerCase())}.js</span>
              </button>
            `
            )
            .join('')}
        </div>
      `
      )
      .join('');

    sidebarSkills.querySelectorAll('[data-skill]').forEach((btn) => {
      btn.addEventListener('click', () => {
        onSelectSkill?.();
      });
    });
  }
}

export function renderProjectsGridOnly(
  projects: ProjectItem[],
  onOpenProject: (projectId: string) => void,
  onFilterByTech?: (tech: string) => void,
  onClearFilter?: () => void,
  emptyFilteredMessage?: string
): void {
  const projectsGrid = document.getElementById('preview-projects-grid');
  if (!projectsGrid) return;

  if (projects.length === 0) {
    projectsGrid.innerHTML = emptyFilteredMessage
      ? `
        <div class="preview-card rounded-xl p-6 bento-span-2 text-center space-y-3">
          <p class="text-sm font-mono text-slate-400">${escapeHtml(emptyFilteredMessage)}</p>
          ${onClearFilter ? `<button type="button" id="btn-empty-clear-filter" class="btn-ghost text-xs">Clear filters</button>` : ''}
        </div>
      `
      : `
        <div class="preview-card rounded-xl p-6 bento-span-2 text-center space-y-2">
          <p class="text-sm font-mono text-slate-400">No projects published yet.</p>
          <p class="text-xs text-slate-500">Create and close a GitHub Issue labeled <code class="px-1.5 py-0.5 rounded bg-white/5">project</code> to showcase it here.</p>
        </div>
      `;
    projectsGrid.querySelector('#btn-empty-clear-filter')?.addEventListener('click', () => {
      onClearFilter?.();
    });
    return;
  }

  projectsGrid.innerHTML = projects
    .map((project) => {
      const safeImg = sanitizeUrl(project.image, '');
      const safeGithub = sanitizeUrl(project.github, '#');
      const safeDemo = sanitizeUrl(project.demo, '#');
      const initials = getInitials(project.title);

      return `
        <article class="preview-card gradient-border rounded-xl p-5 flex flex-col justify-between space-y-4 cursor-pointer group transition-all duration-200" data-project-id="${project.id}" tabindex="0" role="button" aria-label="View details for ${escapeHtml(project.title)}">
          <div class="h-36 rounded-lg overflow-hidden relative project-cover-stage ${safeImg ? '' : 'project-cover-placeholder'} flex items-center justify-center">
            ${
              safeImg
                ? `<span class="text-3xl font-bold font-mono tracking-wider text-slate-700/40 select-none uppercase" aria-hidden="true">${escapeHtml(initials)}</span>
                   <img src="${escapeHtml(safeImg)}" alt="${escapeHtml(project.title)}" loading="lazy" decoding="async" class="absolute inset-0 w-full h-full object-cover opacity-0 transition-all duration-300 rounded-lg group-hover:scale-105" onload="this.classList.remove('opacity-0')" onerror="this.style.display='none'" />`
                : `<div class="project-cover-fallback flex flex-col items-center justify-center gap-2 px-4 text-center">
                     <span class="project-cover-badge font-mono text-2xl font-extrabold tracking-widest uppercase">${escapeHtml(initials)}</span>
                     <span class="text-[10px] font-mono uppercase tracking-[0.18em] opacity-70 truncate max-w-full">${escapeHtml(project.tech.slice(0, 2).join(' · ') || 'Enterprise App')}</span>
                   </div>`
            }
            ${
              project.images.length > 1
                ? `<span class="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-full bg-black/75 text-white text-[10px] font-mono flex items-center gap-1 backdrop-blur-md border border-white/10 shadow-lg">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                    ${project.images.length} Photos
                  </span>`
                : ''
            }
          </div>

          <div class="space-y-2">
            <div class="flex justify-between items-start gap-2">
              <h3 class="font-bold text-base text-slate-200 leading-snug font-display group-hover:text-indigo-400 transition-colors">${escapeHtml(project.title)}</h3>
              <span class="text-[10px] font-mono px-2 py-0.5 rounded-full border flex-shrink-0 ${
                project.status === 'completed'
                  ? 'bg-teal-500/10 text-teal-400 border-teal-500/25'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/25'
              }">
                ${project.status === 'completed' ? '✓ Done' : '⚙ WIP'}
              </span>
            </div>
            <p class="text-xs text-slate-400/80 leading-relaxed line-clamp-2">${escapeHtml(project.description)}</p>
          </div>

          <div class="space-y-3 pt-2">
            <div class="flex flex-wrap gap-1.5">
              ${project.tech
                .map(
                  (tech) =>
                    `<button type="button" class="skill-tag skill-tag-clickable tag-blue text-[10px] project-external-link" data-tech-filter="${escapeHtml(tech)}" title="Filter by ${escapeHtml(tech)}">${escapeHtml(tech)}</button>`
                )
                .join('')}
            </div>

            <div class="flex items-center justify-between pt-2 border-t border-white/5">
              <div class="flex items-center gap-3">
                ${
                  safeGithub !== '#'
                    ? `<a href="${escapeHtml(safeGithub)}" target="_blank" rel="noopener" class="text-xs font-semibold text-slate-400 hover:text-white flex items-center gap-1.5 transition-colors project-external-link">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 4.77 5.07 5.07 0 0 0 19.91 1S18.73.65 16 2.48a13.38 13.38 0 0 0-7 0C6.27.65 5.09 1 5.09 1A5.07 5.07 0 0 0 5 4.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 18.13V22"></path></svg>
                        Source
                      </a>`
                    : ''
                }
                ${
                  safeDemo !== '#'
                    ? `<a href="${escapeHtml(safeDemo)}" target="_blank" rel="noopener" class="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5 transition-colors project-external-link">
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"></path></svg>
                        Live Demo
                      </a>`
                    : ''
                }
              </div>
              <span class="text-[10px] font-mono text-indigo-400 group-hover:translate-x-1 transition-transform flex items-center gap-1">
                Details &rarr;
              </span>
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  projectsGrid.querySelectorAll<HTMLImageElement>('img').forEach((img) => {
    if (img.complete && img.naturalWidth > 0) {
      img.classList.remove('opacity-0');
    }
  });

  projectsGrid.querySelectorAll<HTMLElement>('[data-tech-filter]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const tech = btn.dataset.techFilter;
      if (tech) onFilterByTech?.(tech);
    });
  });

  projectsGrid.querySelectorAll<HTMLElement>('[data-project-id]').forEach((card) => {
    const open = () => {
      const id = card.dataset.projectId;
      if (id) onOpenProject(id);
    };
    card.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('.project-external-link')) return;
      open();
    });
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        if ((e.target as HTMLElement).closest('.project-external-link')) return;
        e.preventDefault();
        open();
      }
    });
  });
}

export function renderProjects(
  projects: ProjectItem[],
  onOpenProject: (projectId: string) => void,
  onFilterByTech?: (tech: string) => void
): void {
  const codeProjectsJson = document.getElementById('code-projects-json');
  const sidebarProjects = document.getElementById('projects-children');

  renderProjectsGridOnly(projects, onOpenProject, onFilterByTech);

  if (projects.length === 0) {
    if (codeProjectsJson) {
      codeProjectsJson.innerHTML = `<span class="comment">// No projects synced from GitHub Issues yet.</span>\n<span class="bracket">[]</span>`;
    }
    return;
  }

  if (codeProjectsJson) {
    const items = projects
      .map(
        (project, index) => `  <span class="bracket">{</span>
    <span class="key">"id"</span>: <span class="syntax-number">${project.id}</span>,
    <span class="key">"title"</span>: <span class="string">"${escapeHtml(project.title)}"</span>,
    <span class="key">"tech"</span>: <span class="bracket">[</span>${project.tech.map((t) => `<span class="string">"${escapeHtml(t)}"</span>`).join(', ')}<span class="bracket">]</span>,
    <span class="key">"status"</span>: <span class="syntax-type">"${escapeHtml(project.status)}"</span>
  <span class="bracket">}</span>${index < projects.length - 1 ? ',' : ''}`
      )
      .join('\n');

    codeProjectsJson.innerHTML = `<span class="comment">/**\n * Projects Portfolio (Synced from GitHub Issues)\n */</span>\n<span class="bracket">[</span>\n${items}\n<span class="bracket">]</span>`;
  }

  if (sidebarProjects) {
    sidebarProjects.innerHTML = projects
      .map(
        (project) => `
        <button type="button" class="file-item" style="padding-left: 32px;" data-project="${project.id}">
          <span class="w-2 h-2 rounded-full flex-shrink-0 bg-green-400"></span>
          <span class="truncate flex-1">project${project.id}.json</span>
        </button>
      `
      )
      .join('');

    sidebarProjects.querySelectorAll<HTMLElement>('[data-project]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.project;
        if (id) onOpenProject(id);
      });
    });
  }
}
