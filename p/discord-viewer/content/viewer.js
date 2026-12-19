/**
 * Discord Attachment Viewer & Enhancer - Content Script
 * Theme: shadcn/ui Dark (Zinc)
 */

(async function () {
  'use strict';

  // Prevent multiple injections
  if (window.__DAV_INITIALIZED__) return;
  window.__DAV_INITIALIZED__ = true;

  // Retrieve settings
  let settings = {
    enabled: true,
    theme: 'zinc-dark',
    showToolbar: true,
    renderMarkdownByDefault: true,
    autoBeautifyJson: true,
    showLineNumbers: true,
    wordWrap: true,
    fontSize: 13,
    imageBg: 'dark',
    videoSpeed: 1.0,
    videoLoop: false,
    htmlMode: 'direct',
    downloadNamingPattern: '{original}'
  };

  try {
    const data = await chrome.storage.local.get('settings');
    if (data && data.settings) {
      settings = { ...settings, ...data.settings };
    }
  } catch (e) {
    console.warn('[DAV] Could not read settings from storage:', e);
  }

  // If extension is disabled, exit
  if (!settings.enabled) return;

  // Parse URL & File metadata
  const currentUrl = window.DAV_URL || window.location.href;   // demo: the showcase passes the attachment URL in
  const urlObj = new URL(currentUrl);
  const pathname = urlObj.pathname;
  const rawFileName = decodeURIComponent(pathname.substring(pathname.lastIndexOf('/') + 1)) || 'attachment';
  const fileExt = (rawFileName.includes('.') ? rawFileName.split('.').pop() : '').toLowerCase();

  // If PDF, allow the browser's built-in PDF viewer to display the document natively
  if (fileExt === 'pdf') {
    return;
  }

  // Categorize
  const CODE_EXTS = ['js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'py', 'c', 'cpp', 'cc', 'cxx', 'h', 'hpp', 'cs', 'java', 'rs', 'go', 'php', 'rb', 'sh', 'bash', 'zsh', 'bat', 'cmd', 'ps1', 'lua', 'sql', 'css', 'scss', 'sass', 'less', 'vue', 'svelte', 'swift', 'kt', 'dart', 'r'];
  const DATA_EXTS = ['json', 'json5', 'jsonc', 'yaml', 'yml', 'xml', 'toml', 'ini', 'env', 'cfg', 'conf', 'log', 'csv', 'tsv', 'properties', 'graphql', 'dockerfile'];
  const DOC_EXTS = ['txt', 'text', 'md', 'markdown', 'rtf'];
  const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'svg', 'ico', 'bmp', 'tiff', 'tif'];
  const AUDIO_EXTS = ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac', 'opus', 'weba', 'wma'];
  const VIDEO_EXTS = ['mp4', 'webm', 'mov', 'mkv', 'ogv', 'avi', 'flv'];
  const HTML_EXTS = ['html', 'htm'];

  let fileCategory = 'other';
  let syntaxLang = 'plain';

  if (HTML_EXTS.includes(fileExt)) {
    fileCategory = 'html';
    syntaxLang = 'html';
  } else if (CODE_EXTS.includes(fileExt)) {
    fileCategory = 'code';
    syntaxLang = fileExt === 'js' ? 'javascript' : fileExt === 'ts' ? 'typescript' : fileExt === 'py' ? 'python' : fileExt;
  } else if (DATA_EXTS.includes(fileExt)) {
    fileCategory = 'data';
    syntaxLang = fileExt.startsWith('json') ? 'json' : fileExt.startsWith('y') ? 'yaml' : fileExt;
  } else if (fileExt === 'md' || fileExt === 'markdown') {
    fileCategory = 'markdown';
    syntaxLang = 'markdown';
  } else if (DOC_EXTS.includes(fileExt)) {
    fileCategory = 'docs';
    syntaxLang = 'plain';
  } else if (IMAGE_EXTS.includes(fileExt)) {
    fileCategory = 'image';
  } else if (AUDIO_EXTS.includes(fileExt)) {
    fileCategory = 'audio';
  } else if (VIDEO_EXTS.includes(fileExt)) {
    fileCategory = 'video';
  }

  // Wait for document ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initViewer);
  } else {
    initViewer();
  }

  async function initViewer() {
    // Don't override page styles for HTML files (they render live)
    if (fileCategory !== 'html') {
      document.documentElement.classList.add('dav-enhanced-page');
      document.body.classList.add('dav-enhanced-page');
    }

    // Extract raw content for text/code/markdown/json/html
    let rawTextContent = '';
    const preElement = document.querySelector('body > pre');
    if (preElement) {
      rawTextContent = preElement.textContent;
    } else if (fileCategory === 'code' || fileCategory === 'data' || fileCategory === 'markdown' || fileCategory === 'docs' || fileCategory === 'html') {
      try {
        const resp = await fetch(currentUrl);
        rawTextContent = await resp.text();
      } catch (err) {
        rawTextContent = document.documentElement ? document.documentElement.outerHTML : (document.body.innerText || '');
      }
    }

    // Build layout
    const mainContainer = document.createElement('div');
    mainContainer.id = 'dav-main-container';

    // Handle HTML Files (Preserve Live DOM and allow seamless toggle to Source)
    if (fileCategory === 'html') {
      const sourceContainer = document.createElement('div');
      sourceContainer.id = 'dav-source-container';
      sourceContainer.style.position = 'fixed';
      sourceContainer.style.inset = '0';
      sourceContainer.style.zIndex = '2147483640';
      sourceContainer.style.background = 'var(--dav-bg-primary, #09090b)';
      sourceContainer.style.overflow = 'auto';
      sourceContainer.style.padding = '76px 24px 40px';
      sourceContainer.style.boxSizing = 'border-box';
      sourceContainer.style.display = settings.htmlMode === 'source' ? 'flex' : 'none';
      sourceContainer.style.justifyContent = 'center';

      if (settings.htmlMode === 'source') {
        renderCodeViewer(sourceContainer, rawTextContent, 'html');
      }

      // Build Attachment Context Menu
      const menu = createContextMenu({
        fileName: rawFileName,
        fileExt: fileExt,
        category: fileCategory,
        rawContent: rawTextContent,
        sourceContainer: sourceContainer
      });

      document.body.appendChild(sourceContainer);
      document.body.appendChild(menu);

      setupGlobalShortcuts(rawTextContent);
      return;
    }

    // For all other file types (code, markdown, data, docs, media, binary)
    const menu = createContextMenu({
      fileName: rawFileName,
      fileExt: fileExt,
      category: fileCategory,
      rawContent: rawTextContent
    });

    document.body.innerHTML = '';
    document.body.appendChild(menu);
    document.body.appendChild(mainContainer);

    // Render content based on category
    switch (fileCategory) {
      case 'code':
      case 'data':
      case 'docs':
        renderCodeViewer(mainContainer, rawTextContent, syntaxLang);
        break;

      case 'markdown':
        if (settings.renderMarkdownByDefault) {
          renderMarkdownViewer(mainContainer, rawTextContent);
        } else {
          renderCodeViewer(mainContainer, rawTextContent, 'markdown');
        }
        break;

      case 'image':
        renderImageViewer(mainContainer);
        break;

      case 'audio':
      case 'video':
        renderMediaViewer(mainContainer, fileCategory);
        break;

      default:
        renderBinaryCard(mainContainer, rawFileName, fileExt);
        break;
    }

    setupGlobalShortcuts(rawTextContent);
  }

  // SVG Icon Map (Lucide)
  function getCategorySvg(category) {
    switch (category) {
      case 'code':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`;
      case 'data':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3"></path><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"></path></svg>`;
      case 'docs':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line></svg>`;
      case 'markdown':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"></path><path d="M7 15V9l3 3 3-3v6"></path><path d="M18 12l-3 3-3-3"></path></svg>`;
      case 'html':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`;
      case 'image':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>`;
      case 'audio':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle></svg>`;
      case 'video':
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect></svg>`;
      default:
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="21 8 21 21 3 21 3 8"></polyline><rect x="1" y="3" width="22" height="5"></rect><line x1="10" y1="12" x2="14" y2="12"></line></svg>`;
    }
  }

  // ==========================================
  // ATTACHMENT CONTEXT MENU (Right-Click)
  // ==========================================
  function createContextMenu(info) {
    // SVG icons (inline, no emoji)
    const ICONS = {
      download: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`,
      copy: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>`,
      settings: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>`,
      format: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="9" y1="20" x2="15" y2="20"></line><line x1="12" y1="4" x2="12" y2="20"></line></svg>`,
      eye: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
      code: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>`,
    };

    // Helper builders
    function createMenuItem(iconSvg, label, kbd, onClick) {
      const item = document.createElement('button');
      item.className = 'dav-menu-item';
      item.innerHTML = `
        <span class="dav-menu-item-icon">${iconSvg}</span>
        <span class="dav-menu-item-label">${label}</span>
        ${kbd ? `<span class="dav-menu-item-kbd">${kbd}</span>` : ''}
      `;
      item.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
      return item;
    }

    function createMenuSep() {
      const sep = document.createElement('div');
      sep.className = 'dav-menu-sep';
      return sep;
    }

    function createModeBtn(iconSvg, label, isActive) {
      const btn = document.createElement('button');
      btn.className = `dav-menu-mode-btn${isActive ? ' dav-mode-active' : ''}`;
      btn.innerHTML = `${iconSvg}<span>${label}</span>`;
      return btn;
    }

    function setModeActive(group, activeBtn) {
      group.querySelectorAll('.dav-menu-mode-btn').forEach(b => b.classList.remove('dav-mode-active'));
      activeBtn.classList.add('dav-mode-active');
    }

    // ==========================================
    // CONTEXT MENU DOM
    // ==========================================
    const menu = document.createElement('div');
    menu.id = 'dav-context-menu';

    // Header
    const header = document.createElement('div');
    header.className = 'dav-menu-header';
    header.innerHTML = `
      <div class="dav-menu-header-icon">${getCategorySvg(info.category)}</div>
      <div class="dav-menu-header-meta">
        <span class="dav-menu-header-name" title="${info.fileName}">${info.fileName}</span>
        <span class="dav-menu-header-sub">${info.fileExt ? '.' + info.fileExt.toUpperCase() : 'File'}</span>
      </div>
    `;
    menu.appendChild(header);
    menu.appendChild(createMenuSep());

    // Download
    menu.appendChild(createMenuItem(ICONS.download, 'Download', 'Ctrl+S', () => {
      triggerDownload(info.fileName);
      closeMenu();
    }));

    // Copy
    const copyLabel = info.rawContent ? 'Copy Content' : 'Copy Link';
    menu.appendChild(createMenuItem(ICONS.copy, copyLabel, null, () => {
      const text = info.rawContent || window.location.href;
      navigator.clipboard.writeText(text).then(() => {
        showToast(info.rawContent ? 'Content copied' : 'URL copied', 'success');
      });
      closeMenu();
    }));

    // Mode toggles (category-specific)
    if (info.category === 'markdown') {
      menu.appendChild(createMenuSep());
      const modeGroup = document.createElement('div');
      modeGroup.className = 'dav-menu-mode-group';
      const previewBtn = createModeBtn(ICONS.eye, 'Preview', settings.renderMarkdownByDefault);
      const rawBtn = createModeBtn(ICONS.code, 'Raw', !settings.renderMarkdownByDefault);

      previewBtn.addEventListener('click', () => {
        setModeActive(modeGroup, previewBtn);
        const container = document.getElementById('dav-main-container');
        if (container) { container.innerHTML = ''; renderMarkdownViewer(container, info.rawContent); }
        closeMenu();
      });
      rawBtn.addEventListener('click', () => {
        setModeActive(modeGroup, rawBtn);
        const container = document.getElementById('dav-main-container');
        if (container) { container.innerHTML = ''; renderCodeViewer(container, info.rawContent, 'markdown'); }
        closeMenu();
      });

      modeGroup.appendChild(previewBtn);
      modeGroup.appendChild(rawBtn);
      menu.appendChild(modeGroup);
    } else if (info.category === 'html') {
      menu.appendChild(createMenuSep());
      const modeGroup = document.createElement('div');
      modeGroup.className = 'dav-menu-mode-group';
      const isSourceDefault = settings.htmlMode === 'source';
      const liveBtn = createModeBtn(ICONS.eye, 'Live', !isSourceDefault);
      const sourceBtn = createModeBtn(ICONS.code, 'Source', isSourceDefault);

      liveBtn.addEventListener('click', () => {
        setModeActive(modeGroup, liveBtn);
        if (info.sourceContainer) info.sourceContainer.style.display = 'none';
        closeMenu();
      });
      sourceBtn.addEventListener('click', () => {
        setModeActive(modeGroup, sourceBtn);
        if (info.sourceContainer) {
          info.sourceContainer.style.display = 'flex';
          if (!info.sourceContainer.hasChildNodes()) {
            renderCodeViewer(info.sourceContainer, info.rawContent, 'html');
          }
        }
        closeMenu();
      });

      modeGroup.appendChild(liveBtn);
      modeGroup.appendChild(sourceBtn);
      menu.appendChild(modeGroup);
    } else if (info.category === 'data' && info.fileExt.startsWith('json')) {
      menu.appendChild(createMenuSep());
      menu.appendChild(createMenuItem(ICONS.format, 'Format JSON', null, () => {
        try {
          const parsed = JSON.parse(info.rawContent);
          const formatted = JSON.stringify(parsed, null, 2);
          const container = document.getElementById('dav-main-container');
          if (container) { container.innerHTML = ''; renderCodeViewer(container, formatted, 'json'); showToast('JSON formatted', 'success'); }
        } catch (e) { showToast('Invalid JSON syntax', 'error'); }
        closeMenu();
      }));
    }

    // Settings
    menu.appendChild(createMenuSep());
    menu.appendChild(createMenuItem(ICONS.settings, 'Settings', null, () => {
      chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }, (res) => {
        if (chrome.runtime.lastError || !res) {
          window.open(chrome.runtime.getURL('options/options.html'), '_blank');
        }
      });
      closeMenu();
    }));

    // ==========================================
    // MENU OPEN / CLOSE & POSITIONING
    // ==========================================
    let menuOpen = false;

    function positionMenuAtCursor(clientX, clientY) {
      menu.style.left = `${clientX}px`;
      menu.style.top = `${clientY}px`;
      menu.style.right = 'auto';
      menu.style.bottom = 'auto';
      menu.style.transformOrigin = 'top left';

      requestAnimationFrame(() => {
        const menuRect = menu.getBoundingClientRect();
        let left = clientX;
        let top = clientY;

        // Clamp horizontally
        if (left + menuRect.width > window.innerWidth - 10) {
          left = Math.max(10, window.innerWidth - menuRect.width - 10);
        }
        // Clamp vertically or flip upwards
        if (top + menuRect.height > window.innerHeight - 10) {
          top = Math.max(10, clientY - menuRect.height);
          menu.style.transformOrigin = 'bottom left';
        }

        menu.style.left = `${left}px`;
        menu.style.top = `${top}px`;
      });
    }

    function openMenuAt(clientX, clientY) {
      menuOpen = true;
      positionMenuAtCursor(clientX, clientY);
      menu.classList.add('dav-menu-visible');
    }

    function closeMenu() {
      menuOpen = false;
      menu.classList.remove('dav-menu-visible');
    }

    // Right-click anywhere on page to open context menu
    document.addEventListener('contextmenu', (e) => {
      // Allow default context menu inside inputs/textareas or our own context menu
      if (menu.contains(e.target)) return;
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) return;

      e.preventDefault();
      openMenuAt(e.clientX, e.clientY);
    });

    // Close on outside click
    document.addEventListener('mousedown', (e) => {
      if (menuOpen && !menu.contains(e.target)) {
        closeMenu();
      }
    });

    // Close on Esc
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) {
        e.preventDefault();
        closeMenu();
      }
    });

    return menu;
  }


  // CODE & TEXT VIEWER RENDERER
  // ==========================================
  function renderCodeViewer(container, text, lang) {
    container.innerHTML = '';

    const lines = text.split(/\r\n|\r|\n/);
    const lineCount = lines.length;
    const charCount = text.length;

    const wrapper = document.createElement('div');
    wrapper.className = 'dav-code-wrapper' + (settings.wordWrap ? ' dav-wrap-active' : '');

    // Header toolbar
    const header = document.createElement('div');
    header.className = 'dav-code-header';
    header.innerHTML = `
      <div style="display: flex; align-items: center; gap: 10px;">
        <span><strong>${lineCount.toLocaleString()}</strong> lines</span>
        <span>•</span>
        <span>${formatBytes(charCount)}</span>
        <span>•</span>
        <span style="text-transform: uppercase;">${lang}</span>
      </div>
      <div style="display: flex; align-items: center; gap: 6px;">
        <div class="dav-code-search-box">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          <input type="text" placeholder="Find..." id="dav-search-input">
        </div>
        <button class="dav-btn ${settings.wordWrap ? 'dav-btn-active' : ''}" id="dav-toggle-wrap" style="height: 26px; padding: 0 8px; font-size: 11.5px;">Wrap</button>
        <button class="dav-btn" id="dav-font-minus" style="height: 26px; width: 26px; padding: 0;">-</button>
        <button class="dav-btn" id="dav-font-plus" style="height: 26px; width: 26px; padding: 0;">+</button>
      </div>
    `;
    wrapper.appendChild(header);

    // Code body
    const body = document.createElement('div');
    body.className = 'dav-code-body';

    // Line Numbers
    if (settings.showLineNumbers) {
      const lineNums = document.createElement('div');
      lineNums.className = 'dav-line-numbers';
      lineNums.innerHTML = Array.from({ length: lineCount }, (_, i) => i + 1).join('<br>');
      body.appendChild(lineNums);
    }

    // Code content
    const codePre = document.createElement('pre');
    codePre.className = `dav-code-content language-${lang}`;
    const codeEl = document.createElement('code');
    codeEl.className = `language-${lang}`;

    // Highlight syntax
    if (window.Prism && Prism.languages[lang]) {
      try {
        codeEl.innerHTML = Prism.highlight(text, Prism.languages[lang], lang);
      } catch (e) {
        codeEl.textContent = text;
      }
    } else {
      codeEl.textContent = text;
    }

    codePre.appendChild(codeEl);
    body.appendChild(codePre);
    wrapper.appendChild(body);
    container.appendChild(wrapper);

    // Wrap toggle handler
    header.querySelector('#dav-toggle-wrap').addEventListener('click', (e) => {
      wrapper.classList.toggle('dav-wrap-active');
      e.target.classList.toggle('dav-btn-active');
    });

    // Font size handlers
    let currentFontSize = settings.fontSize || 13;
    header.querySelector('#dav-font-plus').addEventListener('click', () => {
      currentFontSize = Math.min(26, currentFontSize + 1);
      codePre.style.fontSize = `${currentFontSize}px`;
      const numCol = body.querySelector('.dav-line-numbers');
      if (numCol) numCol.style.fontSize = `${currentFontSize}px`;
    });
    header.querySelector('#dav-font-minus').addEventListener('click', () => {
      currentFontSize = Math.max(10, currentFontSize - 1);
      codePre.style.fontSize = `${currentFontSize}px`;
      const numCol = body.querySelector('.dav-line-numbers');
      if (numCol) numCol.style.fontSize = `${currentFontSize}px`;
    });

    // Search handler
    const searchInput = header.querySelector('#dav-search-input');
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const query = searchInput.value;
        if (query && window.find) {
          window.find(query, false, e.shiftKey, true, false, true, false);
        }
      }
    });
  }

  // ==========================================
  // MARKDOWN RENDERER
  // ==========================================
  function renderMarkdownViewer(container, markdownText) {
    container.innerHTML = '';
    const mdWrapper = document.createElement('div');
    mdWrapper.className = 'dav-markdown-body';
    mdWrapper.innerHTML = parseMarkdownToHtml(markdownText);

    if (window.Prism) {
      Prism.highlightAllUnder(mdWrapper);
    }

    container.appendChild(mdWrapper);
  }

  // Lightweight Markdown Parser
  function parseMarkdownToHtml(md) {
    if (!md) return '';
    let html = md
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, function (match, lang, code) {
        return `<pre><code class="language-${lang || 'plain'}">${code}</code></pre>`;
      })
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      .replace(/^\> (.*$)/gim, '<blockquote>$1</blockquote>')
      .replace(/\*\*\*(.*?)\*\*\*/g, '<strong><em>$1</em></strong>')
      .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.*?)\*/g, '<em>$1</em>')
      .replace(/!\[([^\]]*)\]\(([^)]+)\)/g, '<img src="$2" alt="$1" style="max-width: 100%; border-radius: 6px;">')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color: #f4f4f5; text-decoration: underline;">$1</a>')
      .replace(/^\s*[-*+]\s+(.*$)/gim, '<li>$1</li>')
      .replace(/\n\n/g, '<br><br>');

    return html;
  }

  // ==========================================
  // SAFE SANDBOXED HTML RENDERER
  // ==========================================
  function renderSandboxedHtml(container, htmlContent) {
    container.innerHTML = '';
    const wrap = document.createElement('div');
    wrap.className = 'dav-html-sandbox-wrap';

    const banner = document.createElement('div');
    banner.className = 'dav-sandbox-banner';
    banner.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px;">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
        <span>Protected Sandbox: Scripts are sandboxed for security.</span>
      </div>
      <button class="dav-btn" id="dav-toggle-allow-js" style="height: 24px; padding: 0 8px; font-size: 11px;">Allow Scripts</button>
    `;
    wrap.appendChild(banner);

    const iframe = document.createElement('iframe');
    iframe.className = 'dav-sandbox-iframe';
    iframe.setAttribute('sandbox', 'allow-same-origin');
    iframe.srcdoc = htmlContent;
    wrap.appendChild(iframe);

    banner.querySelector('#dav-toggle-allow-js').addEventListener('click', (e) => {
      const allowed = iframe.getAttribute('sandbox').includes('allow-scripts');
      if (allowed) {
        iframe.setAttribute('sandbox', 'allow-same-origin');
        e.target.textContent = 'Allow Scripts';
        showToast('Scripts disabled in sandbox', 'info');
      } else {
        iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
        iframe.srcdoc = htmlContent;
        e.target.textContent = 'Block Scripts';
        showToast('Scripts enabled in sandbox', 'info');
      }
    });

    container.appendChild(wrap);
  }

  // ==========================================
  // IMAGE VIEWER RENDERER
  // ==========================================
  function renderImageViewer(container) {
    container.innerHTML = '';

    const stage = document.createElement('div');
    stage.className = `dav-image-stage dav-bg-${settings.imageBg || 'dark'}`;

    const img = document.createElement('img');
    img.src = currentUrl;
    img.className = 'dav-image-canvas';

    let zoom = 1;
    let rotation = 0;
    let isDragging = false;
    let startX = 0, startY = 0, posX = 0, posY = 0;

    function updateTransform() {
      img.style.transform = `translate(${posX}px, ${posY}px) scale(${zoom}) rotate(${rotation}deg)`;
    }

    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.15 : 0.15;
      zoom = Math.max(0.1, Math.min(10, zoom + delta));
      updateTransform();
    }, { passive: false });

    img.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isDragging = true;
      startX = e.clientX - posX;
      startY = e.clientY - posY;
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      posX = e.clientX - startX;
      posY = e.clientY - startY;
      updateTransform();
    });

    window.addEventListener('mouseup', () => {
      isDragging = false;
    });

    img.addEventListener('dblclick', () => {
      zoom = 1;
      posX = 0;
      posY = 0;
      rotation = 0;
      updateTransform();
    });

    stage.appendChild(img);
    container.appendChild(stage);
  }

  // ==========================================
  // MEDIA (AUDIO / VIDEO) RENDERER
  // ==========================================
  function renderMediaViewer(container, type) {
    container.innerHTML = '';

    const card = document.createElement('div');
    card.className = 'dav-media-card';

    let mediaEl;
    if (type === 'video') {
      mediaEl = document.createElement('video');
      mediaEl.controls = true;
      mediaEl.autoplay = settings.autoPlayMedia || false;
      mediaEl.className = 'dav-media-player';
      mediaEl.src = currentUrl;
      card.appendChild(mediaEl);
    } else {
      mediaEl = document.createElement('audio');
      mediaEl.controls = true;
      mediaEl.autoplay = settings.autoPlayMedia || false;
      mediaEl.style.width = '100%';
      mediaEl.src = currentUrl;
      card.appendChild(mediaEl);
    }

    // Controls
    const extraControls = document.createElement('div');
    extraControls.className = 'dav-media-controls-extra';

    const speedLabel = document.createElement('span');
    speedLabel.style.fontSize = '12px';
    speedLabel.style.color = 'var(--dav-text-muted)';
    speedLabel.textContent = 'Speed:';
    extraControls.appendChild(speedLabel);

    const speeds = [0.5, 0.75, 1.0, 1.25, 1.5, 2.0];
    speeds.forEach(spd => {
      const btn = document.createElement('button');
      btn.className = `dav-btn ${spd === 1.0 ? 'dav-btn-active' : ''}`;
      btn.style.height = '24px';
      btn.style.padding = '0 8px';
      btn.style.fontSize = '11px';
      btn.textContent = `${spd}x`;
      btn.addEventListener('click', () => {
        mediaEl.playbackRate = spd;
        extraControls.querySelectorAll('.dav-btn').forEach(b => b.classList.remove('dav-btn-active'));
        btn.classList.add('dav-btn-active');
        showToast(`Speed ${spd}x`, 'info');
      });
      extraControls.appendChild(btn);
    });

    const loopBtn = document.createElement('button');
    loopBtn.className = 'dav-btn';
    loopBtn.style.height = '24px';
    loopBtn.style.padding = '0 8px';
    loopBtn.style.fontSize = '11px';
    loopBtn.innerHTML = `
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="17 1 21 5 17 9"></polyline><path d="M3 11V9a4 4 0 0 1 4-4h14"></path><polyline points="7 23 3 19 7 15"></polyline><path d="M21 13v2a4 4 0 0 1-4 4H3"></path></svg>
      <span>Loop</span>
    `;
    loopBtn.addEventListener('click', () => {
      mediaEl.loop = !mediaEl.loop;
      loopBtn.classList.toggle('dav-btn-active', mediaEl.loop);
      showToast(`Loop: ${mediaEl.loop ? 'ON' : 'OFF'}`, 'info');
    });
    extraControls.appendChild(loopBtn);

    if (type === 'video') {
      const pipBtn = document.createElement('button');
      pipBtn.className = 'dav-btn';
      pipBtn.style.height = '24px';
      pipBtn.style.padding = '0 8px';
      pipBtn.style.fontSize = '11px';
      pipBtn.innerHTML = `
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"></rect><rect x="12" y="10" width="8" height="8" rx="1"></rect></svg>
        <span>PiP</span>
      `;
      pipBtn.addEventListener('click', async () => {
        if (document.pictureInPictureElement) {
          await document.exitPictureInPicture();
        } else if (mediaEl.requestPictureInPicture) {
          await mediaEl.requestPictureInPicture();
        }
      });
      extraControls.appendChild(pipBtn);

      const snapBtn = document.createElement('button');
      snapBtn.className = 'dav-btn';
      snapBtn.style.height = '24px';
      snapBtn.style.padding = '0 8px';
      snapBtn.style.fontSize = '11px';
      snapBtn.innerHTML = `
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
        <span>Snapshot</span>
      `;
      snapBtn.setAttribute('data-dav-tooltip', 'Capture frame');
      snapBtn.addEventListener('click', () => {
        try {
          const cvs = document.createElement('canvas');
          cvs.width = mediaEl.videoWidth;
          cvs.height = mediaEl.videoHeight;
          const ctx = cvs.getContext('2d');
          ctx.drawImage(mediaEl, 0, 0, cvs.width, cvs.height);
          const dataUrl = cvs.toDataURL('image/png');
          const a = document.createElement('a');
          a.href = dataUrl;
          a.download = `snapshot_${rawFileName}_${Math.floor(mediaEl.currentTime)}s.png`;
          a.click();
          showToast('Frame captured', 'success');
        } catch (e) {
          showToast('Could not capture frame', 'error');
        }
      });
      extraControls.appendChild(snapBtn);
    }

    card.appendChild(extraControls);
    container.appendChild(card);
  }

  // ==========================================
  // BINARY / GENERIC CARD
  // ==========================================
  function renderBinaryCard(container, fileName, ext) {
    container.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'dav-binary-card';
    card.innerHTML = `
      <div class="dav-binary-icon">
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="21 8 21 21 3 21 3 8"></polyline>
          <rect x="1" y="3" width="22" height="5"></rect>
          <line x1="10" y1="12" x2="14" y2="12"></line>
        </svg>
      </div>
      <h2 style="margin: 0; color: var(--dav-text-heading); font-size: 16px; font-weight: 600;">${fileName}</h2>
      <p style="margin: 0; color: var(--dav-text-muted); font-size: 12.5px;">Binary File (.${ext.toUpperCase() || 'FILE'})</p>
      <button class="dav-btn dav-btn-primary" id="dav-binary-dl" style="padding: 0 18px; height: 34px; font-size: 13px; margin-top: 8px;">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
        <span>Download File</span>
      </button>
    `;
    card.querySelector('#dav-binary-dl').addEventListener('click', () => triggerDownload(fileName));
    container.appendChild(card);
  }

  // ==========================================
  // DOWNLOAD TRIGGER HELPER
  // ==========================================
  function triggerDownload(fileName) {
    showToast('Download started', 'info');
    chrome.runtime.sendMessage({
      type: 'DOWNLOAD_FILE',
      url: window.location.href,
      filename: fileName
    }, (res) => {
      if (chrome.runtime.lastError) {
        const a = document.createElement('a');
        a.href = window.location.href;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }
    });
  }

  // ==========================================
  // TOAST NOTIFICATIONS
  // ==========================================
  function showToast(msg, type = 'info') {
    let toast = document.querySelector('.dav-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'dav-toast';
      document.body.appendChild(toast);
    }

    const iconSvg = type === 'success'
      ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--dav-green)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"></polyline></svg>`
      : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="var(--dav-text-muted)" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>`;

    toast.className = `dav-toast dav-toast-visible`;
    toast.innerHTML = `<span class="dav-toast-icon">${iconSvg}</span><span>${msg}</span>`;

    setTimeout(() => {
      toast.classList.remove('dav-toast-visible');
    }, 2400);
  }

  // ==========================================
  // GLOBAL SHORTCUTS
  // ==========================================
  function setupGlobalShortcuts(rawContent) {
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        triggerDownload(rawFileName);
      }
      if (e.altKey && e.key.toLowerCase() === 'w') {
        const wrapBtn = document.getElementById('dav-toggle-wrap');
        if (wrapBtn) wrapBtn.click();
      }
      if (e.key === 'Escape') {
        const dock = document.getElementById('dav-floating-dock');
        if (dock) dock.classList.toggle('dav-dock-collapsed');
      }
    });
  }

  function formatBytes(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }
})();
