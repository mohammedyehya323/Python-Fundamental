import { Marked } from 'marked';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/core';
import python from 'highlight.js/lib/languages/python';
import cpp from 'highlight.js/lib/languages/cpp';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import bash from 'highlight.js/lib/languages/bash';
import css from 'highlight.js/lib/languages/css';
import xml from 'highlight.js/lib/languages/xml';
import sql from 'highlight.js/lib/languages/sql';
import hljsTheme from 'highlight.js/styles/github-dark.css?inline';
import './style.css';

hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('cpp', cpp);
hljs.registerLanguage('c++', cpp);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('json', json);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('css', css);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('sql', sql);

const baseHighlightCss = document.createElement('style');
baseHighlightCss.textContent = hljsTheme;
document.head.append(baseHighlightCss);

const content = document.querySelector('#documentContent');
const nav = document.querySelector('#chapterNav');
const sidebar = document.querySelector('#sidebar');
const menuToggle = document.querySelector('#menuToggle');
const scrim = document.querySelector('#mobileScrim');
const navSearch = document.querySelector('#navSearch');
const loadStatus = document.querySelector('#loadStatus');
const loadError = document.querySelector('#loadError');
const slugCounts = new Map();

function plainText(tokens = []) {
  return tokens.map((token) => token.text ?? token.raw ?? '').join('').replace(/[`*_~]/g, '');
}

function makeSlug(text) {
  const base = text.toLocaleLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section';
  const count = slugCounts.get(base) ?? 0;
  slugCounts.set(base, count + 1);
  return count ? `${base}-${count + 1}` : base;
}

function formatReadingText(root) {
  root.querySelectorAll('p, li, td, th, blockquote, dd, figcaption').forEach((element) => {
    element.classList.add('reading-text');
  });

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.parentElement.closest('code, pre, script, style, button, .author-name, .english-word')) textNodes.push(node);
  }

  const englishWord = /[A-Za-z]+(?:[’'-][A-Za-z]+)*(?:\+\+|#)?/g;
  for (const node of textNodes) {
    const text = node.nodeValue;
    englishWord.lastIndex = 0;
    if (!englishWord.test(text)) continue;
    englishWord.lastIndex = 0;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    let match;
    while ((match = englishWord.exec(text))) {
      const before = text.slice(cursor, match.index);
      fragment.append(document.createTextNode(before));
      const previous = text[match.index - 1] || before.at(-1) || '';
      if (previous && !/\s/.test(previous) && /[\p{L}\p{N}]/u.test(previous)) fragment.append(document.createTextNode(' '));
      const span = document.createElement('span');
      span.className = 'english-word';
      span.dir = 'ltr';
      span.textContent = match[0];
      fragment.append(span);
      const next = text[englishWord.lastIndex] || '';
      if (next && /[\p{L}\p{N}]/u.test(next)) fragment.append(document.createTextNode(' '));
      cursor = englishWord.lastIndex;
    }
    fragment.append(document.createTextNode(text.slice(cursor)));
    node.replaceWith(fragment);
  }
}

const marked = new Marked({ gfm: true, breaks: false, async: false });
marked.use({
  renderer: {
    heading({ tokens, depth }) {
      const title = plainText(tokens);
      return `<h${depth} id="${makeSlug(title)}">${this.parser.parseInline(tokens)}</h${depth}>\n`;
    },
    code({ text, lang = '' }) {
      const rawLang = lang.trim().split(/[\s,{]/)[0].toLowerCase();
      const aliases = { py: 'python', 'c++': 'cpp', js: 'javascript', sh: 'bash', html: 'xml' };
      const language = aliases[rawLang] || rawLang;
      const valid = language && hljs.getLanguage(language);
      const result = valid ? hljs.highlight(text, { language }).value : hljs.highlightAuto(text).value;
      const safeLanguage = (valid ? language : 'plaintext').replace(/[^a-z0-9-]/g, '');
      const escapedText = text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const highlighted = result || escapedText;
      return `<div class="code-frame" dir="ltr"><div class="code-toolbar"><span class="code-language">${safeLanguage}</span><button class="copy-code" type="button" aria-label="نسخ الكود" title="نسخ الكود">نسخ <span aria-hidden="true">⧉</span></button></div><pre dir="ltr"><code class="hljs language-${safeLanguage}" dir="ltr">${highlighted}</code></pre></div>\n`;
    },
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      const safeHref = DOMPurify.sanitize(href || '', { ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|[^a-z]|[a-z+.-]+(?:[^a-z+.-:]|$))/i });
      const titleAttr = title ? ` title="${DOMPurify.sanitize(title)}"` : '';
      const external = /^https?:/i.test(safeHref);
      return `<a href="${safeHref}"${titleAttr}${external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${label}</a>`;
    },
  },
});

function makeChapterNavigation() {
  const headings = [...content.querySelectorAll('h1')];
  const fragment = document.createDocumentFragment();
  headings.forEach((heading, index) => {
    const link = document.createElement('a');
    link.className = `chapter-link${index === 0 ? ' is-current' : ''}`;
    link.href = `#${heading.id}`;
    link.textContent = heading.textContent.trim();
    link.dataset.search = heading.textContent.trim().toLocaleLowerCase();
    link.addEventListener('click', () => closeMenu());
    fragment.append(link);
  });
  nav.replaceChildren(fragment);
  document.querySelector('#chapterCount').textContent = `${headings.length} أقسام`;
}

function openMenu() {
  sidebar.classList.add('is-open');
  scrim.classList.add('is-visible');
  menuToggle.setAttribute('aria-expanded', 'true');
  menuToggle.setAttribute('aria-label', 'إغلاق قائمة الفصول');
  document.body.classList.add('menu-open');
}
function closeMenu() {
  sidebar.classList.remove('is-open');
  scrim.classList.remove('is-visible');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.setAttribute('aria-label', 'فتح قائمة الفصول');
  document.body.classList.remove('menu-open');
}

menuToggle.addEventListener('click', () => menuToggle.getAttribute('aria-expanded') === 'true' ? closeMenu() : openMenu());
scrim.addEventListener('click', closeMenu);
document.querySelector('#backToTop').addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
document.querySelector('#themeToggle').addEventListener('click', () => {
  const dark = document.documentElement.classList.toggle('dark');
  localStorage.setItem('pyguide-theme', dark ? 'dark' : 'light');
  document.querySelector('#themeToggle').setAttribute('aria-label', dark ? 'تفعيل المظهر الفاتح' : 'تفعيل المظهر الداكن');
  document.querySelector('#themeIcon').textContent = dark ? '☼' : '◐';
});
if (localStorage.getItem('pyguide-theme') === 'dark') {
  document.documentElement.classList.add('dark');
  document.querySelector('#themeToggle').setAttribute('aria-label', 'تفعيل المظهر الفاتح');
  document.querySelector('#themeIcon').textContent = '☼';
}
navSearch.addEventListener('input', () => {
  const query = navSearch.value.trim().toLocaleLowerCase();
  nav.querySelectorAll('.chapter-link').forEach((link) => { link.hidden = query && !link.dataset.search.includes(query); });
});
document.addEventListener('keydown', (event) => {
  if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) { event.preventDefault(); navSearch.focus(); }
  if (event.key === 'Escape') closeMenu();
});
content.addEventListener('click', async (event) => {
  const button = event.target.closest('.copy-code');
  if (!button) return;
  const code = button.closest('.code-frame').querySelector('code').textContent;
  try {
    await navigator.clipboard.writeText(code);
    button.innerHTML = 'تم النسخ <span aria-hidden="true">✓</span>';
    setTimeout(() => { button.innerHTML = 'نسخ <span aria-hidden="true">⧉</span>'; }, 1600);
  } catch {
    button.textContent = 'تعذّر النسخ';
  }
});

const progressBar = document.querySelector('#progressBar');
let ticking = false;
window.addEventListener('scroll', () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progressBar.style.width = `${max > 0 ? Math.min(100, (window.scrollY / max) * 100) : 0}%`;
    ticking = false;
  });
}, { passive: true });

const observer = new IntersectionObserver((entries) => {
  const current = entries.filter((entry) => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
  if (!current) return;
  nav.querySelectorAll('.chapter-link').forEach((link) => link.classList.toggle('is-current', link.hash === `#${current.target.id}`));
}, { rootMargin: '-12% 0px -78% 0px', threshold: 0 });

async function loadGuide() {
  try {
  const response = await fetch('/guide.md');
  if (!response.ok) throw new Error(`Guide request failed: ${response.status}`);
  const source = await response.text();
  const rendered = marked.parse(source);
  content.innerHTML = DOMPurify.sanitize(rendered, { ADD_ATTR: ['dir', 'target', 'rel', 'class', 'id', 'aria-label', 'title'] });
  formatReadingText(content);
  content.querySelectorAll('pre').forEach((pre) => { pre.setAttribute('dir', 'ltr'); pre.closest('.code-frame')?.setAttribute('dir', 'ltr'); });
  content.querySelectorAll('h1, h2, h3, h4').forEach((heading) => {
    if (!heading.id) heading.id = makeSlug(heading.textContent);
    heading.setAttribute('tabindex', '-1');
    observer.observe(heading);
  });
  makeChapterNavigation();
  loadStatus.textContent = `${source.split(/\r?\n/).length.toLocaleString('en')} سطر من المعرفة`;
  content.setAttribute('aria-busy', 'false');
  } catch (error) {
    console.error(error);
    loadStatus.textContent = 'تعذّر تحميل المحتوى';
    loadError.hidden = false;
    content.setAttribute('aria-busy', 'false');
  }
}
loadGuide();
