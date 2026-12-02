(() => {
  const STORAGE_KEY = 'wrapped_editor_state_v1';

  const DEFAULT_STATE = {
    format: 'story',
    textColor: '#FCA19E',
    hueShift: 0,
    saturation: 100,
    coverSrc: 'assets/default_cover.jpg',
    coverZoom: 100,
    coverPosX: 50,
    coverPosY: 50,
    headings: {
      artists: 'Top Artists',
      songs: 'Top Songs',
      minutes: 'Minutes Listened',
      genre: 'Top Genre',
    },
    artists: [
      'Travis Scott',
      'Crystal Castles',
      'Aphex Twin',
      'Huncho Jack',
      'Daft Punk',
    ],
    songs: [
      'ASTROTHUNDER',
      'Cookie Jar',
      'Do Ya Like X Resonance',
      'One More Time',
      'Crimewave',
    ],
    minutes: '16,472',
    genre: 'Pop Rap',
    footerUrl: 'SPOTIFY.COM/WRAPPED',
  };

  let state = structuredClone(DEFAULT_STATE);

  // DOM refs
  const $ = (id) => document.getElementById(id);
  const card = $('wrapped-card');
  const plate = $('card-plate');
  const coverImg = $('card-cover-img');
  const compareOverlay = $('compare-overlay');
  const previewPane = $('preview-pane');
  const stageOuter = $('stage-outer');
  const stageScaler = $('stage-scaler');
  const toastEl = $('toast');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // If cover data URL is huge, save state without custom coverSrc
      const lite = { ...state, coverSrc: DEFAULT_STATE.coverSrc };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lite)); } catch {}
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = {
          ...structuredClone(DEFAULT_STATE),
          ...parsed,
          headings: { ...DEFAULT_STATE.headings, ...(parsed.headings || {}) },
        };
      }
    } catch {}
  }

  function preventEnter(el) {
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        el.blur();
      }
    });
  }

  // Build ranked list DOM (both card + sidebar)
  function buildRankedLists() {
    const build = (key, cardListId, inputsId) => {
      const ol = $(cardListId);
      const wrap = $(inputsId);
      ol.innerHTML = '';
      wrap.innerHTML = '';

      state[key].forEach((val, idx) => {
        // Card list item
        const li = document.createElement('li');
        const rank = document.createElement('span');
        rank.className = 'rank';
        rank.textContent = String(idx + 1);

        const text = document.createElement('span');
        text.className = 'item-text';
        text.contentEditable = 'true';
        text.spellcheck = false;
        text.textContent = val;
        text.dataset.key = key;
        text.dataset.idx = String(idx);
        preventEnter(text);

        // Sidebar input
        const row = document.createElement('div');
        row.className = 'ranked-input';
        const num = document.createElement('span');
        num.textContent = String(idx + 1);
        const input = document.createElement('input');
        input.type = 'text';
        input.value = val;
        input.dataset.key = key;
        input.dataset.idx = String(idx);

        // Two-way sync
        text.addEventListener('input', () => {
          state[key][idx] = text.textContent;
          input.value = text.textContent;
          saveState();
        });
        input.addEventListener('input', () => {
          state[key][idx] = input.value;
          text.textContent = input.value;
          saveState();
        });

        li.append(rank, text);
        ol.append(li);
        row.append(num, input);
        wrap.append(row);
      });
    };

    build('artists', 'el-artists-list', 'artists-inputs');
    build('songs', 'el-songs-list', 'songs-inputs');
  }

  function fitStage() {
    const isSquare = state.format === 'square';
    const cardW = 1080;
    const cardH = isSquare ? 1080 : 1920;

    const rect = previewPane.getBoundingClientRect();
    const availW = Math.max(260, rect.width - 48);
    const availH = Math.max(260, rect.height - 84);
    const scale = Math.min(availW / cardW, availH / cardH, 1);

    stageOuter.style.width = `${Math.round(cardW * scale)}px`;
    stageOuter.style.height = `${Math.round(cardH * scale)}px`;
    stageScaler.style.width = `${cardW}px`;
    stageScaler.style.height = `${cardH}px`;
    stageScaler.style.transform = `scale(${scale})`;
  }

  function applyStateToUI() {
    const isSquare = state.format === 'square';
    card.classList.toggle('square', isSquare);
    plate.src = isSquare ? 'assets/plate_square.png' : 'assets/plate_story.png';
    compareOverlay.src = isSquare ? 'source/card_square.jpg' : 'source/card_story.jpg';

    $('fmt-story').classList.toggle('active', !isSquare);
    $('fmt-square').classList.toggle('active', isSquare);
    $('stats-section').style.display = isSquare ? 'none' : '';
    $('btn-export').textContent = isSquare
      ? 'Download PNG (1080×1080)'
      : 'Download PNG (1080×1920)';

    // Colours & swirl filters
    document.documentElement.style.setProperty('--card-text', state.textColor);
    document.documentElement.style.setProperty('--swirl-hue', `${state.hueShift}deg`);
    document.documentElement.style.setProperty('--swirl-sat', `${state.saturation}%`);

    $('in-color').value = state.textColor;
    $('val-color').textContent = state.textColor.toUpperCase();
    document.querySelectorAll('.swatch').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.color.toUpperCase() === state.textColor.toUpperCase());
    });

    $('in-hue').value = state.hueShift;
    $('val-hue').textContent = `${state.hueShift}°`;
    $('in-sat').value = state.saturation;
    $('val-sat').textContent = `${state.saturation}%`;

    // Cover image & transform
    if (coverImg.getAttribute('src') !== state.coverSrc) {
      coverImg.src = state.coverSrc;
    }
    const z = state.coverZoom / 100;
    coverImg.style.objectPosition = `${state.coverPosX}% ${state.coverPosY}%`;
    coverImg.style.transform = `scale(${z})`;
    $('in-zoom').value = state.coverZoom;
    $('val-zoom').textContent = `${state.coverZoom}%`;
    $('in-posx').value = state.coverPosX;
    $('val-posx').textContent = `${state.coverPosX}%`;
    $('in-posy').value = state.coverPosY;
    $('val-posy').textContent = `${state.coverPosY}%`;

    // Headings & stats
    $('el-heading-artists').textContent = state.headings.artists;
    $('el-heading-songs').textContent = state.headings.songs;
    $('el-heading-minutes').textContent = state.headings.minutes;
    $('el-heading-genre').textContent = state.headings.genre;

    $('el-minutes').textContent = state.minutes;
    $('in-minutes').value = state.minutes;
    $('el-genre').textContent = state.genre;
    $('in-genre').value = state.genre;
    $('el-footer-url').textContent = state.footerUrl;
    $('in-footer').value = state.footerUrl;

    buildRankedLists();
    fitStage();
  }

  function wireEvents() {
    // Format buttons
    [$('fmt-story'), $('fmt-square')].forEach((btn) => {
      btn.addEventListener('click', () => {
        state.format = btn.dataset.format;
        saveState();
        applyStateToUI();
      });
    });

    // Inline headings
    [
      ['el-heading-artists', 'artists'],
      ['el-heading-songs', 'songs'],
      ['el-heading-minutes', 'minutes'],
      ['el-heading-genre', 'genre'],
    ].forEach(([id, key]) => {
      const el = $(id);
      preventEnter(el);
      el.addEventListener('input', () => {
        state.headings[key] = el.textContent;
        saveState();
      });
    });

    // Stats & Footer two-way bindings
    [
      ['el-minutes', 'in-minutes', 'minutes'],
      ['el-genre', 'in-genre', 'genre'],
      ['el-footer-url', 'in-footer', 'footerUrl'],
    ].forEach(([elId, inId, key]) => {
      const el = $(elId);
      const inp = $(inId);
      preventEnter(el);
      el.addEventListener('input', () => {
        state[key] = el.textContent;
        inp.value = el.textContent;
        saveState();
      });
      inp.addEventListener('input', () => {
        state[key] = inp.value;
        el.textContent = inp.value;
        saveState();
      });
    });

    // Cover image upload / drag-and-drop
    const dz = $('dropzone');
    const fileInput = $('cover-file');

    const handleImageFile = (file) => {
      if (!file || !file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = (e) => {
        state.coverSrc = e.target.result;
        state.coverZoom = 100;
        state.coverPosX = 50;
        state.coverPosY = 50;
        saveState();
        applyStateToUI();
        showToast('Cover image updated');
      };
      reader.readAsDataURL(file);
    };

    dz.addEventListener('click', () => fileInput.click());
    dz.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', (e) => handleImageFile(e.target.files[0]));

    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('dragover');
      handleImageFile(e.dataTransfer.files[0]);
    });

    $('btn-reset-cover').addEventListener('click', () => {
      state.coverSrc = DEFAULT_STATE.coverSrc;
      state.coverZoom = 100;
      state.coverPosX = 50;
      state.coverPosY = 50;
      saveState();
      applyStateToUI();
      showToast('Restored original cover');
    });

    // Cover sliders
    $('in-zoom').addEventListener('input', (e) => {
      state.coverZoom = Number(e.target.value);
      $('val-zoom').textContent = `${state.coverZoom}%`;
      coverImg.style.transform = `scale(${state.coverZoom / 100})`;
      saveState();
    });
    $('in-posx').addEventListener('input', (e) => {
      state.coverPosX = Number(e.target.value);
      $('val-posx').textContent = `${state.coverPosX}%`;
      coverImg.style.objectPosition = `${state.coverPosX}% ${state.coverPosY}%`;
      saveState();
    });
    $('in-posy').addEventListener('input', (e) => {
      state.coverPosY = Number(e.target.value);
      $('val-posy').textContent = `${state.coverPosY}%`;
      coverImg.style.objectPosition = `${state.coverPosX}% ${state.coverPosY}%`;
      saveState();
    });

    // Colours
    const setTextColor = (hex) => {
      state.textColor = hex;
      document.documentElement.style.setProperty('--card-text', hex);
      $('in-color').value = hex;
      $('val-color').textContent = hex.toUpperCase();
      document.querySelectorAll('.swatch').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.color.toUpperCase() === hex.toUpperCase());
      });
      saveState();
    };

    document.querySelectorAll('.swatch').forEach((btn) => {
      btn.addEventListener('click', () => setTextColor(btn.dataset.color));
    });
    $('in-color').addEventListener('input', (e) => setTextColor(e.target.value));

    $('in-hue').addEventListener('input', (e) => {
      state.hueShift = Number(e.target.value);
      $('val-hue').textContent = `${state.hueShift}°`;
      document.documentElement.style.setProperty('--swirl-hue', `${state.hueShift}deg`);
      saveState();
    });
    $('in-sat').addEventListener('input', (e) => {
      state.saturation = Number(e.target.value);
      $('val-sat').textContent = `${state.saturation}%`;
      document.documentElement.style.setProperty('--swirl-sat', `${state.saturation}%`);
      saveState();
    });

    // Compare overlay
    const updateCompare = () => {
      const on = $('chk-compare').checked;
      const op = Number($('in-compare-opacity').value) / 100;
      compareOverlay.style.opacity = on ? String(op) : '0';
    };
    $('chk-compare').addEventListener('change', updateCompare);
    $('in-compare-opacity').addEventListener('input', () => {
      if (!$('chk-compare').checked) $('chk-compare').checked = true;
      updateCompare();
    });

    // Export PNG
    $('btn-export').addEventListener('click', async () => {
      const btn = $('btn-export');
      const prevLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Rendering PNG…';
      try {
        await document.fonts.ready;
        card.classList.add('exporting');
        if (document.activeElement && document.activeElement.blur) {
          document.activeElement.blur();
        }
        const isSquare = state.format === 'square';
        const dataUrl = await window.htmlToImage.toPng(card, {
          width: 1080,
          height: isSquare ? 1080 : 1920,
          pixelRatio: 1,
          cacheBust: false,
        });
        const a = document.createElement('a');
        a.download = `spotify-wrapped-2026-${state.format}.png`;
        a.href = dataUrl;
        a.click();
        showToast(`Exported ${isSquare ? '1080×1080' : '1080×1920'} PNG`);
      } catch (err) {
        console.error(err);
        showToast('Export failed — check console');
      } finally {
        card.classList.remove('exporting');
        btn.disabled = false;
        btn.textContent = prevLabel;
      }
    });

    // JSON Export / Import / Reset
    $('btn-save-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wrapped-2026-data.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Saved JSON');
    });

    $('btn-load-json').addEventListener('click', () => $('json-file').click());
    $('json-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          state = {
            ...structuredClone(DEFAULT_STATE),
            ...parsed,
            headings: { ...DEFAULT_STATE.headings, ...(parsed.headings || {}) },
          };
          saveState();
          applyStateToUI();
          showToast('Loaded JSON');
        } catch {
          showToast('Invalid JSON file');
        }
      };
      reader.readAsText(file);
    });

    $('btn-reset-all').addEventListener('click', () => {
      state = structuredClone(DEFAULT_STATE);
      localStorage.removeItem(STORAGE_KEY);
      applyStateToUI();
      showToast('Reset to original Wrapped');
    });

    window.addEventListener('resize', fitStage);
  }

  loadState();
  applyStateToUI();
  wireEvents();
})();
