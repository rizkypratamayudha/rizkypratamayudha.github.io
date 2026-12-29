/**
 * Pure TypeScript unit test target — also re-used by tests/sanitize-and-cms.test.mjs
 * via Node 22 strip-types or directly verified.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  escapeHtml,
  sanitizeUrl,
  sanitizeColor,
  sanitizePhone,
  getInitials,
  cleanIssueValue,
} from '../src/lib/sanitize.ts';
import {
  parseMarkdownBody,
  extractUrl,
  extractAllUrls,
  parseIssuesToPortfolio,
} from '../src/lib/github-cms.ts';

test('escapeHtml neutralizes XSS vectors', () => {
  assert.equal(
    escapeHtml('<img src=x onerror="alert(\'xss\')">'),
    '&lt;img src=x onerror=&quot;alert(&#39;xss&#39;)&quot;&gt;'
  );
  assert.equal(escapeHtml(null), '');
  assert.equal(escapeHtml(undefined), '');
});

test('sanitizeUrl allows safe protocols and blocks dangerous ones', () => {
  assert.equal(sanitizeUrl('https://example.com/a'), 'https://example.com/a');
  assert.equal(sanitizeUrl('http://example.com'), 'http://example.com/');
  assert.equal(sanitizeUrl('mailto:test@example.com'), 'mailto:test@example.com');
  assert.equal(sanitizeUrl('/assets/cms/avatar.webp'), '/assets/cms/avatar.webp');
  assert.equal(sanitizeUrl('#projects'), '#projects');
  assert.equal(sanitizeUrl('javascript:alert(1)'), '#');
  assert.equal(sanitizeUrl('data:text/html,<script>alert(1)</script>'), '#');
  assert.equal(sanitizeUrl('//evil.example.com'), '#');
});

test('sanitizeColor accepts only valid hex colors', () => {
  assert.equal(sanitizeColor('#ff2d20'), '#ff2d20');
  assert.equal(sanitizeColor('#0f0'), '#0f0');
  assert.equal(sanitizeColor('red; background:url(x)'), '#007acc');
  assert.equal(sanitizeColor('not-a-color', '#123456'), '#123456');
});

test('sanitizePhone strips non-digits and falls back when invalid', () => {
  assert.equal(sanitizePhone('+62 812-3456-7890'), '6281234567890');
  assert.equal(sanitizePhone('abc', '628000000000'), '628000000000');
});

test('getInitials and cleanIssueValue handle edge cases', () => {
  assert.equal(getInitials('Rizky Pratama Yudha'), 'RPY');
  assert.equal(getInitials('HRC - HR Club Pasuruan'), 'HRC');
  assert.equal(getInitials(''), 'RP');
  assert.equal(cleanIssueValue('_No response_'), '');
  assert.equal(cleanIssueValue('  Hello  '), 'Hello');
});

test('parseMarkdownBody and URL extractors handle GitHub issue forms', () => {
  const body = [
    '### Description',
    'My cool app',
    '',
    '### Images / Screenshots',
    '![shot1](https://github.com/user-attachments/assets/aaa)',
    '<img src="https://github.com/user-attachments/assets/bbb" />',
    '',
    '### GitHub Link',
    'https://github.com/rizkypratamayudha/demo',
  ].join('\n');

  const meta = parseMarkdownBody(body);
  assert.equal(meta.description, 'My cool app');
  assert.equal(extractUrl(meta.github_link), 'https://github.com/rizkypratamayudha/demo');
  assert.deepEqual(extractAllUrls(meta.images_screenshots), [
    'https://github.com/user-attachments/assets/aaa',
    'https://github.com/user-attachments/assets/bbb',
  ]);
});

test('parseIssuesToPortfolio picks newest [About] and keeps standalone [Experience]', () => {
  const parsed = parseIssuesToPortfolio([
    {
      number: 1,
      title: '[About] Old Profile',
      created_at: '2024-01-01T00:00:00Z',
      updated_at: '2024-01-01T00:00:00Z',
      labels: [{ name: 'about' }],
      body: '### Title\nOld Role',
    },
    {
      number: 2,
      title: '[About] New Profile',
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-06-01T00:00:00Z',
      labels: [{ name: 'about' }],
      body: '### Title\nSoftware Engineer\n### Email\nme@example.com',
    },
    {
      number: 3,
      title: '[Experience] Backend Engineer',
      created_at: '2026-05-01T00:00:00Z',
      labels: [{ name: 'experience' }],
      body: '### Company Name\nAcme Corp\n### Period\n2025 - Present\n### Technologies Used (Opsional)\nGo, Docker',
    },
    {
      number: 4,
      title: '[Project] Demo App',
      created_at: '2026-04-01T00:00:00Z',
      labels: [{ name: 'project' }],
      body: '### Description\nBuilt fast\n### Technologies\nAstro, Three.js\n### Status\nin-progress',
    },
  ]);

  assert.equal(parsed.about?.name, 'New Profile');
  assert.equal(parsed.about?.title, 'Software Engineer');
  assert.equal(parsed.experiences.length, 1);
  assert.equal(parsed.experiences[0].company, 'Acme Corp');
  assert.deepEqual(parsed.experiences[0].technologies, ['Go', 'Docker']);
  assert.equal(parsed.projects.length, 1);
  assert.equal(parsed.projects[0].status, 'in-progress');
});

test('parseIssuesToPortfolio returns experiences even when [About] is missing', () => {
  const parsed = parseIssuesToPortfolio([
    {
      number: 10,
      title: '[Experience] Solo Entry',
      labels: [{ name: 'experience' }],
      body: '### Company Name\nSolo Inc\n### Period\n2024',
    },
  ]);
  assert.equal(parsed.about, null);
  assert.equal(parsed.experiences.length, 1);
  assert.equal(parsed.experiences[0].company, 'Solo Inc');
});
