(() => {
  const STORAGE_KEY = 'wrapped_editor_state_v2';
  const PRESETS_KEY = 'wrapped_editor_presets_v1';

  const BACKGROUNDS = {
    classic: {
      story: 'assets/plate_story.png',
      square: 'assets/plate_square.png',
      baseHue: 140,
    },
    reverb: {
      story: 'assets/backgrounds/reverb_story.jpg',
      square: 'assets/backgrounds/reverb_square.jpg',
      baseHue: 15,
    },
    beat: {
      story: 'assets/backgrounds/beat_story.jpg',
      square: 'assets/backgrounds/beat_square.jpg',
      baseHue: 195,
    },
    bass: {
      story: 'assets/backgrounds/bass_story.jpg',
      square: 'assets/backgrounds/bass_square.jpg',
      baseHue: 255,
    },
    echo: {
      story: 'assets/backgrounds/echo_story.jpg',
      square: 'assets/backgrounds/echo_square.jpg',
      baseHue: 145,
    },
  };

  const DEFAULT_STATE = {
    format: 'story',
    background: 'classic',
    autoMatchCover: true,
    coverTint: '#FCA19E',
    textColor: '#FCA19E',
    textSize: 100,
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

  const BUILTIN_PRESETS = {
    'builtin:original': {
      name: 'Original 2026',
      data: { ...structuredClone(DEFAULT_STATE), autoMatchCover: false },
    },
    'builtin:midnight-rnb': {
      name: 'Midnight R&B (Bass)',
      data: {
        ...structuredClone(DEFAULT_STATE),
        background: 'bass',
        autoMatchCover: false,
        textColor: '#C9A8FF',
        hueShift: 0,
        saturation: 115,
        artists: ['Frank Ocean', 'SZA', 'The Weeknd', 'Brent Faiyaz', 'Daniel Caesar'],
        songs: ['Nights', 'Snooze', 'After Hours', 'Gravity', 'Best Part'],
        minutes: '42,810',
        genre: 'Alt R&B',
      },
    },
    'builtin:neon-hyper': {
      name: 'Neon Electronic (Reverb)',
      data: {
        ...structuredClone(DEFAULT_STATE),
        background: 'reverb',
        autoMatchCover: false,
        textColor: '#1ED760',
        hueShift: 80,
        saturation: 135,
        artists: ['Fred again..', 'Charli xcx', 'Disclosure', 'Jamie xx', 'Bicep'],
        songs: ['Delilah', '360', 'Latch', 'Loud Places', 'Glue'],
        minutes: '58,240',
        genre: 'UK Electronic',
      },
    },
    'builtin:indie-gold': {
      name: 'Indie Gold (Echo)',
      data: {
        ...structuredClone(DEFAULT_STATE),
        background: 'echo',
        autoMatchCover: false,
        textColor: '#F7FF58',
        hueShift: 290,
        saturation: 110,
        artists: ['Tame Impala', 'Arctic Monkeys', 'Mac DeMarco', 'Men I Trust', 'Beach House'],
        songs: ['Let It Happen', '505', 'Chamber Of Reflection', 'Show Me How', 'Space Song'],
        minutes: '31,904',
        genre: 'Indie Psych',
      },
    },
  };

  let state = structuredClone(DEFAULT_STATE);
  let customPresets = {};
  let activePresetId = 'builtin:original';

  // DOM refs
  const $ = (id) => document.getElementById(id);
  const card = $('wrapped-card');
  const plate = $('card-plate');
  const coverImg = $('card-cover-img');
  const previewPane = $('preview-pane');
  const stageOuter = $('stage-outer');
  const stageScaler = $('stage-scaler');
  const toastEl = $('toast');
  const presetSelect = $('preset-select');
  const deletePresetBtn = $('btn-delete-preset');
  const presetModal = $('preset-modal');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2400);
  }

  function mergeWithDefaults(obj) {
    return {
      ...structuredClone(DEFAULT_STATE),
      ...obj,
      headings: { ...DEFAULT_STATE.headings, ...(obj?.headings || {}) },
      artists: Array.isArray(obj?.artists) && obj.artists.length === 5
        ? obj.artists.map(String)
        : [...DEFAULT_STATE.artists],
      songs: Array.isArray(obj?.songs) && obj.songs.length === 5
        ? obj.songs.map(String)
        : [...DEFAULT_STATE.songs],
    };
  }

  // Base64URL helpers for compact share links & preset codes
  function encodePresetCode(obj) {
    const shareable = { ...obj };
    // Keep share URLs compact by excluding huge base64 data URLs
    if (typeof shareable.coverSrc === 'string' && shareable.coverSrc.startsWith('data:')) {
      shareable.coverSrc = DEFAULT_STATE.coverSrc;
    }
    const json = JSON.stringify(shareable);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return 'WE1_' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function decodePresetInput(rawInput) {
    const trimmed = rawInput.trim();
    if (!trimmed) throw new Error('Empty input');

    // 1. Full share URL containing #preset=...
    const hashMatch = trimmed.match(/#preset=([A-Za-z0-9_\-]+)/);
    const token = hashMatch ? hashMatch[1] : trimmed;

    // 2. Compact WE1_ base64url preset code
    if (token.startsWith('WE1_')) {
      const b64 = token.slice(4).replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
      const bin = atob(b64 + pad);
      const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const json = new TextDecoder().decode(bytes);
      return mergeWithDefaults(JSON.parse(json));
    }

    // 3. Raw JSON object
    return mergeWithDefaults(JSON.parse(trimmed));
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      const lite = { ...state, coverSrc: DEFAULT_STATE.coverSrc };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lite)); } catch {}
    }
  }

  function loadCustomPresets() {
    try {
      const raw = localStorage.getItem(PRESETS_KEY);
      if (raw) customPresets = JSON.parse(raw) || {};
    } catch {
      customPresets = {};
    }
  }

  function saveCustomPresets() {
    try {
      localStorage.setItem(PRESETS_KEY, JSON.stringify(customPresets));
    } catch {
      showToast('Storage full — delete an old preset');
    }
  }

  function renderPresetSelect() {
    presetSelect.innerHTML = '';

    const builtinGroup = document.createElement('optgroup');
    builtinGroup.label = 'Built-in Presets';
    Object.entries(BUILTIN_PRESETS).forEach(([id, p]) => {
      const opt = document.createElement('option');
      opt.value = id;
      opt.textContent = p.name;
      builtinGroup.appendChild(opt);
    });
    presetSelect.appendChild(builtinGroup);

    const customEntries = Object.entries(customPresets);
    if (customEntries.length > 0) {
      const customGroup = document.createElement('optgroup');
      customGroup.label = 'Your Saved Presets';
      customEntries.forEach(([id, p]) => {
        const opt = document.createElement('option');
        opt.value = id;
        opt.textContent = p.name;
        customGroup.appendChild(opt);
      });
      presetSelect.appendChild(customGroup);
    }

    if (activePresetId && presetSelect.querySelector(`option[value="${CSS.escape(activePresetId)}"]`)) {
      presetSelect.value = activePresetId;
    }
    deletePresetBtn.hidden = !activePresetId.startsWith('custom:');
  }

  function loadInitialState() {
    loadCustomPresets();

    // Check URL hash for shared preset (#preset=WE1_...)
    if (location.hash && location.hash.startsWith('#preset=')) {
      try {
        state = decodePresetInput(location.hash);
        saveState();
        history.replaceState(null, '', location.pathname + location.search);
        setTimeout(() => showToast('Loaded shared preset!'), 250);
        return;
      } catch {
        // Fall through to localStorage
      }
    }

    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        state = mergeWithDefaults(JSON.parse(raw));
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

  function buildRankedLists() {
    const build = (key, cardListId, inputsId) => {
      const ol = $(cardListId);
      const wrap = $(inputsId);
      ol.innerHTML = '';
      wrap.innerHTML = '';

      state[key].forEach((val, idx) => {
        const li = document.createElement('li');
        const rank = document.createElement('span');
        rank.className = 'rank';
        rank.textContent = String(idx + 1);

        const text = document.createElement('span');
        text.className = 'item-text';
        text.contentEditable = 'true';
        text.spellcheck = false;
        text.textContent = val;
        preventEnter(text);

        const row = document.createElement('div');
        row.className = 'ranked-input';
        const num = document.createElement('span');
        num.textContent = String(idx + 1);
        const input = document.createElement('input');
        input.type = 'text';
        input.value = val;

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

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
        case g: h = ((b - r) / d + 2) / 6; break;
        case b: h = ((r - g) / d + 4) / 6; break;
      }
    }
    return [h * 360, s * 100, l * 100];
  }

  function hslToHex(h, s, l) {
    h = ((h % 360) + 360) % 360;
    s /= 100; l /= 100;
    const c = (1 - Math.abs(2 * l - 1)) * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = l - c / 2;
    let r = 0, g = 0, b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }

  function extractCoverPalette(imgEl) {
    const canvas = document.createElement('canvas');
    const size = 64;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(imgEl, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);

    // Build weighted hue histogram (36 bins of 10deg) favoring vibrant mid-tones
    const bins = new Float32Array(36);
    const satSum = new Float32Array(36);
    let totalWeight = 0;

    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
      if (l < 12 || l > 92) continue;
      const lumWeight = 1 - Math.abs(l - 52) / 52;
      const w = Math.pow(s / 100, 1.5) * Math.max(0.1, lumWeight);
      if (w < 0.02) continue;
      const bIdx = Math.floor(h / 10) % 36;
      bins[bIdx] += w;
      satSum[bIdx] += s * w;
      totalWeight += w;
    }

    if (totalWeight < 1) {
      // Monochrome/greyscale cover: crisp silver-white text
      return { hue: 0, sat: 0, textHex: '#EFEFEF', tintHex: '#888888', mono: true };
    }

    let bestBin = 0;
    for (let i = 1; i < 36; i++) {
      if (bins[i] > bins[bestBin]) bestBin = i;
    }
    const domHue = bestBin * 10 + 5;
    const avgSat = satSum[bestBin] / Math.max(0.001, bins[bestBin]);

    // Legible, vivid Spotify-Wrapped-style accent colour on dark #1F1F1F
    const textSat = Math.min(94, Math.max(70, avgSat * 1.15));
    const textLight = domHue > 42 && domHue < 185 ? 74 : 80;
    const textHex = hslToHex(domHue, textSat, textLight);
    const tintHex = hslToHex(domHue, Math.min(95, Math.max(65, avgSat)), 54);
    return { hue: domHue, sat: avgSat, textHex, tintHex, mono: false };
  }

  function syncColorsFromCover(notify = false) {
    if (!state.autoMatchCover) return;
    if (!coverImg.complete || !coverImg.naturalWidth) return;
    try {
      const pal = extractCoverPalette(coverImg);
      const bgInfo = BACKGROUNDS[state.background] || BACKGROUNDS.classic;
      state.textColor = pal.textHex;
      state.coverTint = pal.tintHex;
      if (pal.mono) {
        state.hueShift = 0;
        state.saturation = 15;
      } else {
        state.hueShift = Math.round(((pal.hue - bgInfo.baseHue) % 360 + 360) % 360);
        state.saturation = 110;
      }
      saveState();
      applyStateToUI();
      if (notify) showToast(`Matched colours to cover (${pal.textHex})`);
    } catch {
      // Cross-origin fallback: ignore silently
    }
  }

  function applyStateToUI() {
    const isSquare = state.format === 'square';
    const bgKey = BACKGROUNDS[state.background] ? state.background : 'classic';
    const bgInfo = BACKGROUNDS[bgKey];

    card.classList.toggle('square', isSquare);
    plate.src = isSquare ? bgInfo.square : bgInfo.story;

    $('fmt-story').classList.toggle('active', !isSquare);
    $('fmt-square').classList.toggle('active', isSquare);
    $('stats-section').style.display = isSquare ? 'none' : '';
    $('btn-export').textContent = isSquare
      ? 'Download PNG (1080×1080)'
      : 'Download PNG (1080×1920)';

    // Background picker & Auto-Match toggle
    $('chk-automatch').checked = Boolean(state.autoMatchCover);
    document.querySelectorAll('.bg-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.bg === bgKey);
    });

    // Typography & Colours
    const textSize = Number(state.textSize) || 100;
    document.documentElement.style.setProperty('--text-scale', String(textSize / 100));
    document.documentElement.style.setProperty('--card-text', state.textColor);
    document.documentElement.style.setProperty('--swirl-hue', `${state.hueShift}deg`);
    document.documentElement.style.setProperty('--swirl-sat', `${state.saturation}%`);
    document.documentElement.style.setProperty('--cover-tint', state.coverTint || state.textColor);
    document.documentElement.style.setProperty('--cover-tint-opacity', state.autoMatchCover ? '0.46' : '0');

    $('in-textsize').value = textSize;
    $('val-textsize').textContent = `${textSize}%`;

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
    coverImg.style.objectPosition = `${state.coverPosX}% ${state.coverPosY}%`;
    coverImg.style.transform = `scale(${state.coverZoom / 100})`;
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
    renderPresetSelect();
    fitStage();
  }

  async function copyText(text, okMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(okMsg);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(okMsg);
    }
  }

  function wireEvents() {
    // Format toggle
    [$('fmt-story'), $('fmt-square')].forEach((btn) => {
      btn.addEventListener('click', () => {
        state.format = btn.dataset.format;
        saveState();
        applyStateToUI();
      });
    });

    // Presets dropdown
    presetSelect.addEventListener('change', () => {
      const id = presetSelect.value;
      activePresetId = id;
      const preset = BUILTIN_PRESETS[id] || customPresets[id];
      if (preset) {
        state = mergeWithDefaults(preset.data);
        saveState();
        applyStateToUI();
        showToast(`Loaded "${preset.name}"`);
      }
    });

    // Save custom preset
    $('btn-save-preset').addEventListener('click', () => {
      const nameInput = $('in-preset-name');
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.focus();
        showToast('Enter a preset name first');
        return;
      }
      const id = `custom:${Date.now()}`;
      const dataToSave = structuredClone(state);
      // Avoid blowing up localStorage quota with huge raw base64 covers
      if (typeof dataToSave.coverSrc === 'string' && dataToSave.coverSrc.length > 300000) {
        dataToSave.coverSrc = DEFAULT_STATE.coverSrc;
      }
      customPresets[id] = { name, data: dataToSave };
      activePresetId = id;
      saveCustomPresets();
      nameInput.value = '';
      renderPresetSelect();
      showToast(`Saved preset "${name}"`);
    });

    // Delete custom preset
    deletePresetBtn.addEventListener('click', () => {
      if (!activePresetId.startsWith('custom:')) return;
      const name = customPresets[activePresetId]?.name || 'preset';
      delete customPresets[activePresetId];
      activePresetId = 'builtin:original';
      saveCustomPresets();
      renderPresetSelect();
      showToast(`Deleted "${name}"`);
    });

    // Copy shareable URL
    $('btn-copy-link').addEventListener('click', () => {
      const code = encodePresetCode(state);
      const url = `${location.origin}${location.pathname}#preset=${code}`;
      copyText(url, 'Share link copied to clipboard!');
    });

    // Copy preset code
    $('btn-copy-code').addEventListener('click', () => {
      const code = encodePresetCode(state);
      copyText(code, 'Preset code copied!');
    });

    // Paste preset modal
    $('btn-import-code').addEventListener('click', () => {
      $('in-preset-code').value = '';
      presetModal.showModal();
      $('in-preset-code').focus();
    });
    const closeModal = () => presetModal.close();
    $('btn-close-modal').addEventListener('click', closeModal);
    $('btn-cancel-modal').addEventListener('click', closeModal);
    $('btn-apply-code').addEventListener('click', () => {
      try {
        state = decodePresetInput($('in-preset-code').value);
        saveState();
        applyStateToUI();
        presetModal.close();
        showToast('Preset imported!');
      } catch {
        showToast('Invalid preset code, link, or JSON');
      }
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
        coverImg.onload = () => {
          if (state.autoMatchCover) syncColorsFromCover(true);
          else showToast('Cover image updated');
          coverImg.onload = null;
        };
        applyStateToUI();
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
      coverImg.onload = () => {
        if (state.autoMatchCover) syncColorsFromCover(false);
        coverImg.onload = null;
      };
      applyStateToUI();
      showToast('Restored original cover');
    });

    // Background style picker
    document.querySelectorAll('.bg-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.background = btn.dataset.bg;
        if (state.autoMatchCover) {
          syncColorsFromCover(false);
        } else {
          saveState();
          applyStateToUI();
        }
      });
    });

    // Auto-Match Cover toggle
    $('chk-automatch').addEventListener('change', (e) => {
      state.autoMatchCover = e.target.checked;
      if (state.autoMatchCover) {
        syncColorsFromCover(true);
      } else {
        document.documentElement.style.setProperty('--cover-tint-opacity', '0');
        saveState();
        showToast('Manual colour mode');
      }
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

    // Text size slider
    $('in-textsize').addEventListener('input', (e) => {
      state.textSize = Number(e.target.value);
      $('val-textsize').textContent = `${state.textSize}%`;
      document.documentElement.style.setProperty('--text-scale', String(state.textSize / 100));
      saveState();
    });

    // Colours (manual change disables autoMatchCover so user overrides stick)
    const setTextColor = (hex) => {
      state.autoMatchCover = false;
      $('chk-automatch').checked = false;
      document.documentElement.style.setProperty('--cover-tint-opacity', '0');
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
      state.autoMatchCover = false;
      $('chk-automatch').checked = false;
      document.documentElement.style.setProperty('--cover-tint-opacity', '0');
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
        a.download = `wrappededitor-${state.format}.png`;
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

    // JSON File Export / Import / Reset
    $('btn-save-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wrappededitor-preset.json';
      a.click();
      URL.revokeObjectURL(url);
      showToast('Exported preset file');
    });

    $('btn-load-json').addEventListener('click', () => $('json-file').click());
    $('json-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          state = decodePresetInput(ev.target.result);
          saveState();
          applyStateToUI();
          showToast('Imported preset file');
        } catch {
          showToast('Invalid preset JSON file');
        }
      };
      reader.readAsText(file);
    });

    $('btn-reset-all').addEventListener('click', () => {
      state = structuredClone(DEFAULT_STATE);
      activePresetId = 'builtin:original';
      localStorage.removeItem(STORAGE_KEY);
      applyStateToUI();
      showToast('Reset to default');
    });

    window.addEventListener('resize', fitStage);
  }

  loadInitialState();
  applyStateToUI();
  wireEvents();
})();
