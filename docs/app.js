/* Owlio — Interactive Showcase & Live Release Hydration (Shubz World Unified Suite) */
(function () {
  'use strict';

  var REPO = 'theshubzworld/OwliO';
  var THEME_STORAGE_KEY = 'owlio-site-theme';
  var FALLBACK_VERSION = 'v1.0.32';

  var THEMES = [
    { id: 'paper', name: 'Warm Paper', badge: 'Light · Warm Paper', dot: '#fbf8f3' },
    { id: 'matcha', name: 'Matcha Cream', badge: 'Light · Matcha Cream', dot: '#dcecd5' },
    { id: 'dark', name: 'Carbon Dark', badge: 'Dark · Carbon Dark', dot: '#14161f' },
    { id: 'espresso', name: 'Midnight Espresso', badge: 'Dark · Midnight Espresso', dot: '#3b2618' },
  ];

  var VOICE_MODES = {
    en: {
      title: 'Owlio · Floating Overlay · Slack',
      badgeLeft: 'Trigger · Hold F8',
      badgeRight: 'Local Whisper · Offline',
      engine: 'Local Whisper active · CPU / CUDA',
      lang: 'English',
      targetApp: 'typing into: Slack',
      text: 'Hey team, the new release notes are ready. Transcription is fast, even fully offline.',
      descTitle: 'On-Device Whisper · English',
      descSub: 'Speaks directly into Slack, Word, Notion, VS Code or any text field.',
      descEst: '0 cloud calls',
      dockStatus: 'Hold F8 · Release to Insert',
    },
    hi: {
      title: 'Owlio · Floating Overlay · Notion',
      badgeLeft: 'Trigger · Hold F8',
      badgeRight: 'Bodhan Flex · 27 Indic',
      engine: 'Bodhan Flex active · Native Script',
      lang: 'हिन्दी (Devanagari)',
      targetApp: 'typing into: Notion',
      text: 'कल शाम की मीटिंग का सारांश और अगले हफ्ते का प्लान भेज दिया है।',
      descTitle: 'Bodhan Flex · 27 Regional Indic Languages',
      descSub: 'Preserves native Devanagari, Tamil, Telugu, Bengali, Marathi, Bhojpuri & more.',
      descEst: 'Native script',
      dockStatus: '27 Indic · Original Script',
    },
    hinglish: {
      title: 'Owlio · Floating Overlay · WhatsApp Web',
      badgeLeft: 'Trigger · Hold F8',
      badgeRight: 'Hinglish · Romanizer',
      engine: 'Whisper + Gemini Romanizer',
      lang: 'Hinglish (Roman)',
      targetApp: 'typing into: WhatsApp Web',
      text: 'Please share the deck, mujhe kal subah tak review karke final sign-off dena hai.',
      descTitle: 'Natural Code-Mixing · Hinglish',
      descSub: 'Mix Hindi and English in one sentence — keep Devanagari or convert to Roman.',
      descEst: 'Aa / अ mode',
      dockStatus: 'Hindi + English · Seamless',
    },
    dev: {
      title: 'Owlio · Floating Overlay · VS Code',
      badgeLeft: 'Trigger · Hold F8',
      badgeRight: 'Parakeet TDT · Technical',
      engine: 'Parakeet TDT (Bark 3.0 Pro) · CUDA',
      lang: 'Technical English',
      targetApp: 'typing into: VS Code PR Comment',
      text: 'Guard the IPC timeout in speech-runtime.json and fall back to Basic punctuation if offline.',
      descTitle: 'Technical Style & Custom Word Book',
      descSub: 'Preserves casing, filenames, custom vocabulary & learned spelling corrections.',
      descEst: 'Word Book ✓',
      dockStatus: 'Technical · Editor Safe',
    },
  };

  var SCRIPT_SHOWCASE = {
    hinglish: {
      name: 'Hindi → Roman Hinglish',
      pill: 'Pipeline · Gemini Converter',
      inputLabel: 'You speak (Hindi / Mixed)',
      inputMeta: 'Local Whisper / Bodhan Flex',
      inputText: 'कल शाम की मीटिंग का सारांश भेज दिया है, प्लीज़ चेक कर लेना।',
      outputLabel: 'Owlio writes (Roman Hinglish)',
      outputMeta: 'Clean Latin script',
      outputText: 'Kal shaam ki meeting ka saaransh bhej diya hai, please check kar lena.',
      caption: 'Speak naturally in Hindi + English and drop clean Roman Hinglish into chats & emails.',
      status: 'Hinglish Ready ✓',
    },
    indic: {
      name: '27 Indic Languages',
      pill: 'Engine · Bodhan Flex (Local)',
      inputLabel: 'Supported regional Indic languages & dialects',
      inputMeta: 'Original script preserved',
      inputText: 'हिन्दी · मराठी · বাংলা · தமிழ் · తెలుగు · ગુજરાતી · ಕನ್ನಡ · മലയാളം · ਪੰਜਾਬੀ · Bhojpuri · Odia · Maithili · Konkani · Haryanvi · Chhattisgarhi',
      outputLabel: 'Local inference (CUDA BF16 / CPU FP32)',
      outputMeta: 'No internet after download',
      outputText: 'Long recordings automatically split at natural pauses into 30-second chunks on your own PC.',
      caption: 'Full local checkpoint runs offline with Bodhan Flex — zero audio leaves your machine.',
      status: '27 Indic ✓',
    },
    global: {
      name: '100+ Global Languages',
      pill: 'Engine · Faster-Whisper',
      inputLabel: 'Automatic language detection',
      inputMeta: 'tiny · base · small · medium · turbo · large-v3',
      inputText: 'English · Español · Français · Deutsch · 日本語 · 中文 · العربية · Русский · Português · Italiano · 한국어 · Nederlands · Polski · Türkçe · Tiếng Việt',
      outputLabel: 'Custom Hugging Face Models',
      outputMeta: 'Safe safetensors only',
      outputText: 'Paste any compatible Faster-Whisper or Transformers safetensors URL (like Trelis Hinglish) under Advanced Models.',
      caption: 'Switch between lightweight CPU models and NVIDIA CUDA 12.8 acceleration anytime.',
      status: '100+ Languages ✓',
    },
    rewrite: {
      name: 'Selection Voice Rewrite',
      pill: 'Writing AI · Gemini / Ollama',
      inputLabel: 'Highlighted text + spoken instruction',
      inputMeta: 'Select text → Hold F8 → Speak command',
      inputText: 'Selected: "send me the file asap need it today"  →  You say: "Make this polite for a client email."',
      outputLabel: 'Owlio replaces selection in place',
      outputMeta: 'Original kept safe if canceled',
      outputText: 'Could you please share the file when you have a moment? I would appreciate reviewing it today.',
      caption: 'Run voice rewrites & 2-hour meeting summaries with Gemini, OpenAI, or 100% local Ollama.',
      status: 'In-Place Rewrite ✓',
    },
  };

  var SHORTCUT_TABS = {
    dictation: [
      { action: 'Push-to-Talk Dictation', sub: 'Hold, speak naturally, and release to insert into active field', keys: ['Hold', 'F8'] },
      { action: 'Toggle Dictation Mode', sub: 'Press once to start recording, press again to stop & paste', keys: ['Tap', 'F8'] },
      { action: 'Custom Global Hotkey', sub: 'Record any combo (e.g. Ctrl+Win or Ctrl+Shift+Space) in Settings', keys: ['Record', 'Any'] },
      { action: 'Selection Voice Rewrite', sub: 'Highlight text in any app, hold hotkey & speak rewrite instructions', keys: ['Select', '+', 'F8'] },
      { action: 'Cancel Shortcut Capture / Test', sub: 'Exit hotkey recorder or cancel active shortcut test cleanly', keys: ['Esc'] },
      { action: 'Floating Bar Click-to-Talk', sub: 'Start/stop without stealing focus from your destination window', keys: ['Hover', 'Bar'] },
      { action: 'Clipboard Recovery Paste', sub: 'If an elevated app blocks insertion, recognized text stays ready', keys: ['Ctrl', 'V'] },
      { action: 'Meeting Notetaker (Up to 2 Hours)', sub: 'Streams resilient 60s chunks with two-pane transcript & summary', keys: ['Bar', 'Meeting'] },
    ],
    models: [
      { action: 'Whisper tiny / base / small', sub: 'Fast lightweight CPU models via Faster-Whisper (CTranslate2)', keys: ['CPU', 'Fast'] },
      { action: 'Whisper turbo / large-v3', sub: 'High-accuracy multilingual models across 100+ world languages', keys: ['CUDA', '12.8'] },
      { action: 'Bodhan Flex (Indic)', sub: '27 regional Indian languages & dialects in native script locally', keys: ['27', 'Indic'] },
      { action: 'Parakeet TDT (Bark 3.0 Pro)', sub: 'High-speed local English speech recognition engine', keys: ['Local', 'Pro'] },
      { action: 'Custom Hugging Face URL', sub: 'Download pinned Faster-Whisper / safetensors checkpoints safely', keys: ['HF', 'URL'] },
      { action: 'Groq Cloud / OpenAI Speech', sub: 'Optional zero-disk cloud STT using your own encrypted API key', keys: ['Opt', 'Cloud'] },
    ],
    privacy: [
      { action: 'Guest Mode (Default)', sub: 'Every local feature with zero account and zero telemetry reporting', keys: ['0', 'Account'] },
      { action: 'Basic Punctuation (Offline)', sub: '100% offline punctuation & spacing with Technical / Code casing', keys: ['Offline', 'Mode'] },
      { action: 'Local Ollama Writing AI', sub: 'Run voice rewrites & 2-hour meeting summaries completely locally', keys: ['Local', 'LLM'] },
      { action: 'Gemini Cleanup & Romanizer', sub: 'Optional AI formatting, learned spellings & Hindi → Hinglish', keys: ['Gemini', 'Opt'] },
      { action: 'Windows DPAPI Vault', sub: 'API keys encrypted with Windows DPAPI inside %APPDATA%\\Owlio', keys: ['DPAPI', 'Local'] },
      { action: 'Custom Storage & Model Cache', sub: 'Move Owlio-environments, models & downloads to any drive', keys: ['Drive', 'Pick'] },
    ],
  };

  function $(id) {
    return document.getElementById(id);
  }

  /* ---- 1. 4-Theme Site Switcher (Light & Dark) ---- */
  function setTheme(themeId) {
    var valid = THEMES.some(function (t) { return t.id === themeId; });
    var chosen = valid ? themeId : 'paper';
    document.documentElement.setAttribute('data-theme', chosen);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, chosen);
    } catch (_) {}

    document.querySelectorAll('[data-set-theme]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-set-theme') === chosen);
    });
    document.querySelectorAll('.swatch-btn').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-swatch-theme') === chosen);
    });

    var tObj = THEMES.find(function (t) { return t.id === chosen; }) || THEMES[0];
    var badge = $('showcase-theme-badge');
    if (badge) badge.textContent = 'Site · ' + tObj.name;
  }

  function initThemes() {
    var saved = 'paper';
    try {
      var stored = localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'light') saved = 'paper';
      else if (stored) saved = stored;
    } catch (_) {}

    document.querySelectorAll('[data-set-theme]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setTheme(btn.getAttribute('data-set-theme'));
      });
    });

    var grid = $('theme-grid');
    if (grid) {
      grid.innerHTML = THEMES.map(function (t) {
        return (
          '<button type="button" class="swatch-btn" data-swatch-theme="' + t.id + '">' +
          '<span class="swatch-dot" style="background:' + t.dot + '"></span>' +
          '<span>' + t.name + '</span>' +
          '</button>'
        );
      }).join('');
      grid.querySelectorAll('.swatch-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          setTheme(btn.getAttribute('data-swatch-theme'));
        });
      });
    }

    setTheme(saved);
  }

  /* ---- 2. Interactive Hero Owlio Voice Studio Monitor ---- */
  function splitGraphemes(str) {
    if (window.Intl && Intl.Segmenter) {
      return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(str), function (s) {
        return s.segment;
      });
    }
    return Array.from(str);
  }

  var currentModeKey = 'en';
  var modeOrder = ['en', 'hi', 'hinglish', 'dev'];
  var typingRunId = 0;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function applyVoiceModeMeta(modeKey) {
    var m = VOICE_MODES[modeKey] || VOICE_MODES.en;
    currentModeKey = modeKey;

    if ($('monitor-title')) $('monitor-title').textContent = m.title;
    if ($('wipe-badge-left')) $('wipe-badge-left').textContent = m.badgeLeft;
    if ($('wipe-badge-right')) $('wipe-badge-right').textContent = m.badgeRight;
    if ($('pill-engine')) $('pill-engine').textContent = m.engine;
    if ($('demo-lang')) $('demo-lang').textContent = m.lang;
    if ($('demo-app')) $('demo-app').textContent = m.targetApp;
    if ($('voice-desc-title')) $('voice-desc-title').textContent = m.descTitle;
    if ($('voice-desc-sub')) $('voice-desc-sub').textContent = m.descSub;
    if ($('voice-desc-est')) $('voice-desc-est').textContent = m.descEst;
    if ($('dock-status')) $('dock-status').textContent = m.dockStatus;

    document.querySelectorAll('.dock-tab').forEach(function (tab) {
      tab.classList.toggle('active', tab.getAttribute('data-mode') === modeKey);
    });
  }

  function playVoiceMode(modeKey, autoAdvance) {
    var m = VOICE_MODES[modeKey] || VOICE_MODES.en;
    applyVoiceModeMeta(modeKey);
    var textEl = $('demo-text');
    if (!textEl) return;

    typingRunId++;
    var myRun = typingRunId;

    if (reduceMotion) {
      textEl.textContent = m.text;
      return;
    }

    var chars = splitGraphemes(m.text);
    textEl.textContent = '';
    var idx = 0;

    function step() {
      if (myRun !== typingRunId) return;
      if (idx < chars.length) {
        textEl.textContent += chars[idx++];
        setTimeout(step, 26 + Math.random() * 22);
      } else if (autoAdvance) {
        setTimeout(function () {
          if (myRun !== typingRunId) return;
          var nextIdx = (modeOrder.indexOf(modeKey) + 1) % modeOrder.length;
          playVoiceMode(modeOrder[nextIdx], true);
        }, 3200);
      }
    }

    setTimeout(step, 160);
  }

  function initHeroMonitor() {
    document.querySelectorAll('.dock-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var mode = tab.getAttribute('data-mode');
        playVoiceMode(mode, false);
      });
    });

    playVoiceMode('en', true);
  }

  /* ---- 3. Interactive Language & Script Showcase ---- */
  function selectScriptDemo(key) {
    var d = SCRIPT_SHOWCASE[key] || SCRIPT_SHOWCASE.hinglish;
    document.querySelectorAll('[data-script-key]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-script-key') === key);
    });

    if ($('showcase-mode-badge')) $('showcase-mode-badge').textContent = d.pill;
    if ($('script-input-label')) $('script-input-label').textContent = d.inputLabel;
    if ($('script-input-meta')) $('script-input-meta').textContent = d.inputMeta;
    if ($('script-input-text')) $('script-input-text').textContent = d.inputText;
    if ($('script-output-label')) $('script-output-label').textContent = d.outputLabel;
    if ($('script-output-meta')) $('script-output-meta').textContent = d.outputMeta;
    if ($('script-output-text')) $('script-output-text').textContent = d.outputText;
    if ($('showcase-caption-text')) $('showcase-caption-text').textContent = d.caption;
    if ($('showcase-status-badge')) $('showcase-status-badge').textContent = d.status;
  }

  function initShowcase() {
    var pills = $('script-pills');
    if (pills) {
      var keys = Object.keys(SCRIPT_SHOWCASE);
      pills.innerHTML = keys
        .map(function (k) {
          return '<button type="button" class="cap-pill-btn" data-script-key="' + k + '">' + SCRIPT_SHOWCASE[k].name + '</button>';
        })
        .join('');
      pills.querySelectorAll('[data-script-key]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          selectScriptDemo(btn.getAttribute('data-script-key'));
        });
      });
    }
    selectScriptDemo('hinglish');
  }

  /* ---- 4. Tabbed Shortcuts & Models ---- */
  function renderShortcuts(tabKey) {
    var list = $('shortcut-list');
    if (!list) return;
    var items = SHORTCUT_TABS[tabKey] || SHORTCUT_TABS.dictation;
    list.innerHTML = items
      .map(function (item) {
        var keysHtml = item.keys
          .map(function (k) {
            return '<kbd class="key">' + k + '</kbd>';
          })
          .join('');
        return (
          '<div class="shortcut-row">' +
          '<div>' +
          '<div class="shortcut-action">' + item.action + '</div>' +
          '<div class="shortcut-sub">' + item.sub + '</div>' +
          '</div>' +
          '<div class="kbd-group">' + keysHtml + '</div>' +
          '</div>'
        );
      })
      .join('');
  }

  function initShortcuts() {
    document.querySelectorAll('.shortcut-tab').forEach(function (tab) {
      tab.addEventListener('click', function () {
        var key = tab.getAttribute('data-tab');
        document.querySelectorAll('.shortcut-tab').forEach(function (t) {
          t.classList.toggle('active', t === tab);
        });
        renderShortcuts(key);
      });
    });
    renderShortcuts('dictation');
  }

  /* ---- 5. Live GitHub Release & Stars Hydration ---- */
  function hydrateGitHub() {
    fetch('https://api.github.com/repos/' + REPO + '/releases/latest')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (rel) {
        if (!rel || !rel.tag_name) return;
        var ver = rel.tag_name.charAt(0).toLowerCase() === 'v' ? rel.tag_name : 'v' + rel.tag_name;
        var cur = FALLBACK_VERSION.replace(/^v/i, '');
        if (/^v\d+\.\d+\.\d+$/i.test(ver) && ver.replace(/^v/i, '').localeCompare(cur, undefined, { numeric: true }) >= 0) {
          document.querySelectorAll('[data-latest-version]').forEach(function (el) {
            el.textContent = ver;
          });
        }

        if (rel.published_at && $('latest-date')) {
          var d = new Date(rel.published_at);
          if (!isNaN(d.getTime())) {
            $('latest-date').textContent = 'Released ' + d.toLocaleDateString(undefined, {
              year: 'numeric',
              month: 'short',
              day: 'numeric',
            });
          }
        }

        var assets = Array.isArray(rel.assets) ? rel.assets : [];
        var exe = assets.find(function (a) {
          return a && /\.exe$/i.test(a.name || '') && a.browser_download_url;
        });
        if (exe) {
          document.querySelectorAll('[data-download-exe]').forEach(function (a) {
            a.setAttribute('href', exe.browser_download_url);
          });
          if (exe.size && $('latest-size')) {
            $('latest-size').textContent = (exe.size / (1024 * 1024)).toFixed(1) + ' MB';
          }
        }
      })
      .catch(function () {});

    fetch('https://api.github.com/repos/' + REPO)
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (repo) {
        if (repo && typeof repo.stargazers_count === 'number' && $('repo-stars')) {
          $('repo-stars').textContent = '★ ' + repo.stargazers_count.toLocaleString();
        }
      })
      .catch(function () {});
  }

  document.addEventListener('DOMContentLoaded', function () {
    initThemes();
    initHeroMonitor();
    initShowcase();
    initShortcuts();
    hydrateGitHub();
  });
})();
