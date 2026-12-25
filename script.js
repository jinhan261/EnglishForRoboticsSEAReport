(function () {
  'use strict';

  const root = document.documentElement;
  const body = document.body;
  const themeButton = document.getElementById('themeButton');
  const themeLabel = document.getElementById('themeLabel');
  const fontButton = document.getElementById('fontButton');
  const fontLabel = document.getElementById('fontLabel');
  const menuButton = document.getElementById('menuButton');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('drawerBackdrop');
  const toc = document.getElementById('toc');
  const backToTop = document.getElementById('backToTop');
  const printButton = document.getElementById('printButton');
  const hero = document.getElementById('top');

  const themeNames = { auto: '自动', light: '浅色', dark: '深色' };
  const sharedTheme = localStorage.getItem('hj-theme');
  const storedTheme = ['light', 'dark'].includes(sharedTheme) ? sharedTheme : localStorage.getItem('efr-theme');
  let theme = ['auto', 'light', 'dark'].includes(storedTheme) ? storedTheme : 'auto';
  const themeColors = { light: '#f5efe1', dark: '#211c15' };
  const themeMetas = Array.from(document.querySelectorAll('meta[name="theme-color"]'));

  function applyTheme(next) {
    theme = next;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    localStorage.setItem('efr-theme', theme);
    themeMetas.forEach(function (meta) {
      const own = /dark/.test(meta.media) ? 'dark' : 'light';
      meta.content = themeColors[theme === 'auto' ? own : theme];
    });
    if (themeLabel) themeLabel.textContent = themeNames[theme];
    if (themeButton) themeButton.setAttribute('aria-label', `当前${themeNames[theme]}主题，点击切换`);
  }

  if (themeButton) {
    themeButton.addEventListener('click', function () {
      const order = ['auto', 'light', 'dark'];
      applyTheme(order[(order.indexOf(theme) + 1) % order.length]);
    });
  }
  applyTheme(theme);

  const fontScales = [0.9, 1, 1.1, 1.2];
  const storedScale = Number(localStorage.getItem('efr-font-scale'));
  let fontScale = fontScales.includes(storedScale) ? storedScale : 1;

  function applyFontScale(next) {
    fontScale = next;
    if (fontScale === 1) root.style.removeProperty('--font-scale');
    else root.style.setProperty('--font-scale', String(fontScale));
    localStorage.setItem('efr-font-scale', String(fontScale));
    if (fontLabel) fontLabel.textContent = `${Math.round(fontScale * 100)}%`;
    if (fontButton) fontButton.setAttribute('aria-label', `当前正文字号${Math.round(fontScale * 100)}%，点击切换`);
  }

  if (fontButton) {
    fontButton.addEventListener('click', function () {
      applyFontScale(fontScales[(fontScales.indexOf(fontScale) + 1) % fontScales.length]);
    });
  }
  applyFontScale(fontScale);

  function setBackgroundInert(state) {
    document.querySelectorAll('#main-content, #top, .page-footer').forEach(function (element) {
      element.inert = state;
    });
  }

  function openDrawer() {
    if (!sidebar || !menuButton || !backdrop) return;
    sidebar.classList.add('open');
    sidebar.inert = false;
    backdrop.classList.add('visible');
    body.classList.add('drawer-open');
    menuButton.setAttribute('aria-expanded', 'true');
    setBackgroundInert(true);
    const firstLink = sidebar.querySelector('.toc a.active') || sidebar.querySelector('.toc a') || sidebar.querySelector('a');
    if (firstLink) firstLink.focus();
  }

  function closeDrawer(restoreFocus) {
    if (!sidebar || !menuButton || !backdrop) return;
    sidebar.classList.remove('open');
    backdrop.classList.remove('visible');
    body.classList.remove('drawer-open');
    menuButton.setAttribute('aria-expanded', 'false');
    setBackgroundInert(false);
    if (restoreFocus) menuButton.focus();
  }

  if (menuButton) {
    menuButton.addEventListener('click', function () {
      if (sidebar && sidebar.classList.contains('open')) closeDrawer(true);
      else openDrawer();
    });
  }
  if (backdrop) backdrop.addEventListener('click', function () { closeDrawer(true); });
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape' && sidebar && sidebar.classList.contains('open')) closeDrawer(true);
  });
  if (window.matchMedia) {
    window.matchMedia('(max-width: 860px)').addEventListener('change', function (event) {
      if (!event.matches && sidebar && sidebar.classList.contains('open')) closeDrawer(false);
    });
  }

  function buildToc() {
    if (!toc) return [];
    const targets = [];
    document.querySelectorAll('.report-part').forEach(function (part, partIndex) {
      const partHeading = part.querySelector(':scope > .part-intro > h2');
      if (partHeading) {
        if (!part.id) part.id = `part-${partIndex + 1}`;
        targets.push({ element: part, id: part.id, text: partHeading.textContent.trim(), level: 2 });
      }
      part.querySelectorAll(':scope > .chapter').forEach(function (chapter, chapterIndex) {
        const heading = chapter.querySelector(':scope > h2');
        if (!heading) return;
        if (!chapter.id) chapter.id = `part-${partIndex + 1}-chapter-${chapterIndex + 1}`;
        targets.push({ element: chapter, id: chapter.id, text: heading.textContent.trim(), level: 3 });
      });
    });

    const fragment = document.createDocumentFragment();
    targets.forEach(function (target) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${target.id}`;
      link.textContent = target.text;
      link.dataset.level = String(target.level);
      link.addEventListener('click', function () { closeDrawer(false); });
      li.appendChild(link);
      fragment.appendChild(li);
      target.link = link;
    });
    toc.replaceChildren(fragment);
    return targets;
  }

  const tocTargets = buildToc();
  // 目录高亮由 index.html 里的 hj-patch-js 统一计算（滚动时二分查找当前章节）。

  // 给每个小节标题一个稳定 id，便于分享链接和续读。
  document.querySelectorAll('.report-part > .chapter[id]').forEach(function (chapter) {
    let n = 0;
    chapter.querySelectorAll(':scope > h3').forEach(function (heading) {
      n += 1;
      if (!heading.id) heading.id = `${chapter.id}-s${n}`;
    });
  });

  // 不支持滚动驱动动画的浏览器：用滚动事件驱动进度条。
  const progress = document.querySelector('.reading-progress');
  if (progress && !(window.CSS && CSS.supports && CSS.supports('animation-timeline: scroll()'))) {
    let progressQueued = false;
    const updateProgress = function () {
      progressQueued = false;
      const range = root.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${range > 0 ? Math.min(1, window.scrollY / range) : 0})`;
    };
    window.addEventListener('scroll', function () {
      if (!progressQueued) { progressQueued = true; window.requestAnimationFrame(updateProgress); }
    }, { passive: true });
    updateProgress();
  }

  if (backToTop) {
    backToTop.addEventListener('click', function () { window.scrollTo({ top: 0, behavior: 'smooth' }); });
    if ('IntersectionObserver' in window && hero) {
      const heroObserver = new IntersectionObserver(function (entries) {
        const atTop = entries.some(function (entry) { return entry.isIntersecting; });
        backToTop.classList.toggle('visible', !atTop);
      }, { threshold: .08 });
      heroObserver.observe(hero);
    }
  }

  if (printButton) printButton.addEventListener('click', function () { window.print(); });

  document.querySelectorAll('a[href^="http"]').forEach(function (link) {
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  });

  function phraseText(element) {
    if (element.dataset.copy) return element.dataset.copy;
    const english = element.querySelector('[lang="en"]');
    return (english || element).textContent.trim();
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return;
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }

  function speakText(text) {
    if (!('speechSynthesis' in window)) return false;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = window.speechSynthesis.getVoices();
    utterance.voice = voices.find(function (voice) { return /^en-SG/i.test(voice.lang); })
      || voices.find(function (voice) { return /^en-GB/i.test(voice.lang); })
      || voices.find(function (voice) { return /^en/i.test(voice.lang); })
      || null;
    utterance.lang = utterance.voice ? utterance.voice.lang : 'en-GB';
    utterance.rate = .92;
    window.speechSynthesis.speak(utterance);
    return true;
  }

  function addPhraseTools(element) {
    if (element.dataset.toolsReady === 'true') return;
    element.dataset.toolsReady = 'true';
    const text = phraseText(element);
    if (!text) return;
    const actions = document.createElement('div');
    actions.className = 'phrase-actions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-button';
    copy.textContent = '复制英文';
    copy.addEventListener('click', async function () {
      try {
        await copyText(text);
        copy.textContent = '已复制';
        window.setTimeout(function () { copy.textContent = '复制英文'; }, 1400);
      } catch (error) {
        copy.textContent = '复制失败';
      }
    });
    actions.appendChild(copy);

    if ('speechSynthesis' in window) {
      const speak = document.createElement('button');
      speak.type = 'button';
      speak.className = 'speak-button';
      speak.textContent = '听节奏';
      speak.title = '浏览器合成语音，只作节奏参考';
      speak.addEventListener('click', function () { speakText(text); });
      actions.appendChild(speak);
    }
    element.appendChild(actions);
  }

  document.querySelectorAll('[data-tools], .phrase-row .copyable').forEach(addPhraseTools);

  const phraseSearch = document.getElementById('phraseSearch');
  const phraseCount = document.getElementById('phraseCount');
  const phraseRows = Array.from(document.querySelectorAll('.phrase-row'));

  function filterPhrases() {
    if (!phraseSearch) return;
    const query = phraseSearch.value.trim().toLocaleLowerCase();
    let visible = 0;
    phraseRows.forEach(function (row) {
      const haystack = `${row.dataset.tags || ''} ${row.textContent}`.toLocaleLowerCase();
      const match = !query || haystack.includes(query);
      row.hidden = !match;
      if (match) visible += 1;
    });
    if (phraseCount) phraseCount.textContent = `${visible} 条`;
  }

  if (phraseSearch) phraseSearch.addEventListener('input', filterPhrases);
  filterPhrases();
})();
