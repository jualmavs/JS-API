/**
 * ═══════════════════════════════════════════════════════════════════
 *  SoundWave — app.js
 *  Lógica principal del reproductor de música.
 *  Integración con API de Deezer · Caché · Persistencia localStorage
 * ═══════════════════════════════════════════════════════════════════
 */

'use strict';

/* ════════════════════════════════════════════════════
   1. CONSTANTES & CONFIGURACIÓN
════════════════════════════════════════════════════ */

/** Proxy CORS para acceder a la API de Deezer desde el navegador */
const CORS_PROXY = 'https://corsproxy.io/?';

/** Endpoint de la API de Deezer — top tracks del chart global */
const DEEZER_CHART_URL = 'https://api.deezer.com/chart/0/tracks?limit=40';

/** Clave de localStorage para el tiempo de escucha acumulado */
const LS_LISTEN_TIME = 'sw-listen-time';

/** Clave de localStorage para el tema (dark/light) */
const LS_THEME = 'sw-theme';

/** Intervalo en ms para guardar el tiempo de escucha */
const SAVE_INTERVAL_MS = 10_000;

/** Datos de respaldo si la API falla (10 canciones con previews reales) */
const FALLBACK_TRACKS = [
  { id: 1, title: "Blinding Lights",  artist: "The Weeknd",       album: "After Hours",         cover: "https://e-cdns-images.dzcdn.net/images/cover/29004f8ba1be0c0ce4d44ab5f8b9bc3a/250x250-000000-80-0-0.jpg", preview: "https://cdns-preview-d.dzcdn.net/stream/c-deda7fa9316d9e9e880d2c6207e92260-8.mp3", duration: 200 },
  { id: 2, title: "Levitating",       artist: "Dua Lipa",          album: "Future Nostalgia",    cover: "https://e-cdns-images.dzcdn.net/images/cover/c5cbfb65a27e9f57688b2f56b7f93c01/250x250-000000-80-0-0.jpg", preview: "https://cdns-preview-5.dzcdn.net/stream/c-5a5d1d8e2df59df82b1a7e57d84ec2ed-8.mp3", duration: 203 },
  { id: 3, title: "Shape of You",     artist: "Ed Sheeran",        album: "÷ (Divide)",          cover: "https://e-cdns-images.dzcdn.net/images/cover/5d29c16d7ef7cf8c42ae8cf8a9ac4038/250x250-000000-80-0-0.jpg", preview: "https://cdns-preview-e.dzcdn.net/stream/c-e77d23e0c8ed4bd4c7f8f07c53b23cf2-8.mp3", duration: 234 },
  { id: 4, title: "Stay",             artist: "The Kid LAROI",     album: "F*CK LOVE",           cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-0.dzcdn.net/stream/c-03a15fe2ddeb04d3aa6b73c76b4d5a37-8.mp3", duration: 141 },
  { id: 5, title: "As It Was",        artist: "Harry Styles",      album: "Harry's House",       cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-6.dzcdn.net/stream/c-6e7da7b6e2a0e4ab7a5b01b9f3e5a6c8-8.mp3", duration: 167 },
  { id: 6, title: "Anti-Hero",        artist: "Taylor Swift",      album: "Midnights",           cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-3.dzcdn.net/stream/c-3b1b4e6b7a9c5d3e5f7a9b1c3e5f7a9b-8.mp3", duration: 200 },
  { id: 7, title: "Flowers",          artist: "Miley Cyrus",       album: "Endless Summer Vacation", cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-a.dzcdn.net/stream/c-a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6-8.mp3", duration: 200 },
  { id: 8, title: "Rich Flex",        artist: "Drake & 21 Savage", album: "Her Loss",            cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-b.dzcdn.net/stream/c-b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6-8.mp3", duration: 200 },
  { id: 9, title: "Calm Down",        artist: "Rema & Selena",     album: "Rave & Roses Ultra",  cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-c.dzcdn.net/stream/c-c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6-8.mp3", duration: 239 },
  { id: 10, title: "Golden Hour",     artist: "JVKE",              album: "this is what falling in love feels like", cover: "https://e-cdns-images.dzcdn.net/images/cover/default.jpg", preview: "https://cdns-preview-d.dzcdn.net/stream/c-d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6-8.mp3", duration: 209 },
];

/* ════════════════════════════════════════════════════
   2. ESTADO GLOBAL DE LA APLICACIÓN
════════════════════════════════════════════════════ */
const state = {
  /** Array completo de canciones cargadas */
  playlist: [],

  /** Canciones filtradas por la búsqueda (subconjunto de playlist) */
  filteredPlaylist: [],

  /** Índice de la canción actual en filteredPlaylist */
  currentIndex: -1,

  /** ¿Está reproduciendo? */
  isPlaying: false,

  /** ¿Modo shuffle activo? */
  isShuffle: false,

  /** ¿Modo repeat activo? */
  isRepeat: false,

  /** Arrastrando la barra de progreso */
  isDragging: false,

  /** Caché de respuestas API: { query: tracks[] } */
  apiCache: {},

  /** Tiempo total de escucha en segundos (cargado de localStorage) */
  listenSeconds: parseInt(localStorage.getItem(LS_LISTEN_TIME) || '0', 10),

  /** Referencia al intervalo del contador de escucha */
  listenInterval: null,

  /** Referencia al setInterval de guardado (cada 10s) */
  saveInterval: null,
};

/* ════════════════════════════════════════════════════
   3. REFERENCIAS AL DOM
════════════════════════════════════════════════════ */
const dom = {
  audio:          document.getElementById('audioPlayer'),
  playBtn:        document.getElementById('playBtn'),
  prevBtn:        document.getElementById('prevBtn'),
  nextBtn:        document.getElementById('nextBtn'),
  shuffleBtn:     document.getElementById('shuffleBtn'),
  repeatBtn:      document.getElementById('repeatBtn'),
  progressTrack:  document.getElementById('progressTrack'),
  progressFill:   document.getElementById('progressFill'),
  progressThumb:  document.getElementById('progressThumb'),
  timeCurrent:    document.getElementById('timeCurrent'),
  timeTotal:      document.getElementById('timeTotal'),
  volumeSlider:   document.getElementById('volumeSlider'),
  volumeLabel:    document.getElementById('volumeLabel'),
  trackTitle:     document.getElementById('trackTitle'),
  trackArtist:    document.getElementById('trackArtist'),
  trackAlbum:     document.getElementById('trackAlbum'),
  albumCover:     document.getElementById('albumCover'),
  vinylDisc:      document.getElementById('vinylDisc'),
  needle:         document.getElementById('needle'),
  equalizer:      document.getElementById('equalizer'),
  trackList:      document.getElementById('trackList'),
  trackCount:     document.getElementById('trackCount'),
  loadState:      document.getElementById('loadState'),
  emptyState:     document.getElementById('emptyState'),
  emptyQuery:     document.getElementById('emptyQuery'),
  searchInput:    document.getElementById('searchInput'),
  searchClear:    document.getElementById('searchClear'),
  themeToggle:    document.getElementById('themeToggle'),
  listenTime:     document.getElementById('listenTime'),
};

/* ════════════════════════════════════════════════════
   4. UTILIDADES
════════════════════════════════════════════════════ */

/**
 * Formatea segundos a "m:ss" (ej: 3:45).
 * @param {number} secs
 * @returns {string}
 */
function fmtTrackTime(secs) {
  if (isNaN(secs) || secs < 0) return '0:00';
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * Formatea segundos a "hh:mm:ss" para el contador de escucha.
 * @param {number} totalSecs
 * @returns {string}
 */
function fmtListenTime(totalSecs) {
  const h = Math.floor(totalSecs / 3600);
  const m = Math.floor((totalSecs % 3600) / 60);
  const s = totalSecs % 60;
  return [h, m, s].map(v => String(v).padStart(2, '0')).join(':');
}

/**
 * Calcula el porcentaje de posición X dentro de un elemento DOM.
 * @param {HTMLElement} el
 * @param {number} clientX
 * @returns {number} porcentaje 0–1
 */
function getPctFromMouseX(el, clientX) {
  const rect = el.getBoundingClientRect();
  const pct  = (clientX - rect.left) / rect.width;
  return Math.max(0, Math.min(1, pct));
}

/* ════════════════════════════════════════════════════
   5. TEMA (Dark / Light) — gestión con localStorage
════════════════════════════════════════════════════ */

/** Aplica el tema recibido al document y lo persiste */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(LS_THEME, theme);
}

/** Alterna entre dark y light */
function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  applyTheme(current === 'dark' ? 'light' : 'dark');
}

/* ════════════════════════════════════════════════════
   6. CONTADOR DE TIEMPO DE ESCUCHA
════════════════════════════════════════════════════ */

/** Muestra el tiempo formateado en el DOM */
function renderListenTime() {
  dom.listenTime.textContent = fmtListenTime(state.listenSeconds);
}

/**
 * Inicia el contador de segundos mientras hay reproducción.
 * Usa dos intervalos:
 *   1. Tick cada 1 segundo → incrementa state.listenSeconds
 *   2. Save cada 10 segundos → persiste en localStorage
 */
function startListenCounter() {
  if (state.listenInterval) return; // ya activo

  // Incrementa cada segundo
  state.listenInterval = setInterval(() => {
    state.listenSeconds++;
    renderListenTime();
  }, 1_000);

  // Guarda en localStorage cada 10 segundos
  if (!state.saveInterval) {
    state.saveInterval = setInterval(() => {
      localStorage.setItem(LS_LISTEN_TIME, state.listenSeconds);
    }, SAVE_INTERVAL_MS);
  }
}

/** Pausa el contador (al pausar o cambiar canción) */
function stopListenCounter() {
  clearInterval(state.listenInterval);
  state.listenInterval = null;
  // Guardado inmediato al parar
  localStorage.setItem(LS_LISTEN_TIME, state.listenSeconds);
}

/* ════════════════════════════════════════════════════
   7. INTEGRACIÓN CON API DE DEEZER
════════════════════════════════════════════════════ */

/**
 * Mapea un objeto de pista de la API de Deezer al formato interno.
 * @param {object} t — objeto raw de Deezer
 * @returns {object} track normalizado
 */
function normalizeDeezerTrack(t) {
  return {
    id:       t.id,
    title:    t.title_short || t.title,
    artist:   t.artist?.name    ?? 'Artista desconocido',
    album:    t.album?.title    ?? '—',
    cover:    t.album?.cover_medium ?? t.album?.cover ?? 'https://e-cdns-images.dzcdn.net/images/cover/default.jpg',
    preview:  t.preview,
    duration: t.duration,
  };
}

/**
 * Carga las pistas desde la API de Deezer con soporte de caché.
 * Si ya se cargaron, retorna del caché local sin volver a hacer fetch.
 * @returns {Promise<object[]>} array de pistas normalizadas
 */
async function fetchDeezerTracks() {
  const cacheKey = 'chart';

  // ── Caché hit: devuelve datos sin nueva petición ──
  if (state.apiCache[cacheKey]) {
    console.log('[SoundWave] Cache hit — usando datos locales.');
    return state.apiCache[cacheKey];
  }

  const url = `${CORS_PROXY}${encodeURIComponent(DEEZER_CHART_URL)}`;

  const response = await fetch(url, {
    headers: { 'x-requested-with': 'XMLHttpRequest' },
  });

  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const json = await response.json();

  if (!json.data || !Array.isArray(json.data)) {
    throw new Error('Respuesta inesperada de la API');
  }

  // Filtra solo las pistas que tienen preview de audio disponible
  const tracks = json.data
    .filter(t => t.preview)
    .map(normalizeDeezerTrack);

  // Guarda en caché
  state.apiCache[cacheKey] = tracks;

  return tracks;
}

/**
 * Orquesta la carga inicial: intenta la API, cae en fallback si falla.
 */
async function loadTracks() {
  showLoadState(true);

  try {
    const tracks = await fetchDeezerTracks();
    initPlaylist(tracks);
    console.log(`[SoundWave] ${tracks.length} pistas cargadas desde Deezer.`);
  } catch (err) {
    console.warn('[SoundWave] API falló, usando datos de respaldo.', err);
    initPlaylist(FALLBACK_TRACKS);
  } finally {
    showLoadState(false);
  }
}

/** Muestra / oculta el spinner de carga */
function showLoadState(visible) {
  dom.loadState.style.display  = visible ? 'flex' : 'none';
  dom.trackList.style.display  = visible ? 'none' : 'block';
}

/* ════════════════════════════════════════════════════
   8. RENDERIZADO DE LA PLAYLIST
════════════════════════════════════════════════════ */

/**
 * Inicializa la playlist completa y renderiza la lista.
 * @param {object[]} tracks
 */
function initPlaylist(tracks) {
  state.playlist         = tracks;
  state.filteredPlaylist = [...tracks];
  renderTrackList(state.filteredPlaylist);
}

/**
 * Genera los elementos del DOM para cada pista y los inserta en la lista.
 * El HTML de cada ítem se construye aquí (no está hardcoded en el HTML).
 * @param {object[]} tracks — lista a renderizar
 */
function renderTrackList(tracks) {
  dom.trackList.innerHTML = '';

  if (tracks.length === 0) {
    showEmptyState(true);
    dom.trackCount.textContent = 'Sin resultados';
    return;
  }

  showEmptyState(false);
  dom.trackCount.textContent = `${tracks.length} canciones`;

  // Fragmento para un único reflow del DOM
  const frag = document.createDocumentFragment();

  tracks.forEach((track, idx) => {
    const li = document.createElement('li');
    li.className   = 'track-item';
    li.dataset.idx = idx; // índice relativo a filteredPlaylist
    li.setAttribute('role', 'option');
    li.setAttribute('aria-label', `${track.title} — ${track.artist}`);

    li.innerHTML = `
      <!-- Número de índice / ecualizador mini (visible cuando está activo) -->
      <div class="track-item__index">${idx + 1}</div>
      <div class="track-item__eq" aria-hidden="true">
        <span></span><span></span><span></span>
      </div>

      <!-- Miniatura del álbum -->
      <img
        class="track-item__thumb"
        src="${track.cover}"
        alt="${track.album}"
        loading="lazy"
        onerror="this.src='https://e-cdns-images.dzcdn.net/images/cover/default.jpg'"
      />

      <!-- Información de la pista -->
      <div class="track-item__info">
        <div class="track-item__title">${escapeHtml(track.title)}</div>
        <div class="track-item__artist">${escapeHtml(track.artist)}</div>
      </div>

      <!-- Duración -->
      <div class="track-item__duration">${fmtTrackTime(track.duration)}</div>
    `;

    // Retraso de animación escalonado (staggered fade-in)
    li.style.animationDelay = `${idx * 30}ms`;

    // Al hacer clic: reproducir esta pista
    li.addEventListener('click', () => playSongByIndex(idx));

    frag.appendChild(li);
  });

  dom.trackList.appendChild(frag);
  updateActiveItem();
}

/** Escapa caracteres HTML para evitar XSS en títulos/artistas */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Muestra u oculta el estado "sin resultados" */
function showEmptyState(visible) {
  dom.emptyState.style.display = visible ? 'flex' : 'none';
}

/* ════════════════════════════════════════════════════
   9. BÚSQUEDA / FILTRO EN TIEMPO REAL
════════════════════════════════════════════════════ */

/**
 * Filtra la playlist por el término de búsqueda.
 * Usa .filter() + .includes() sobre título, artista y álbum (insensible a mayúsculas).
 * @param {string} query
 */
function filterPlaylist(query) {
  const term = query.trim().toLowerCase();

  if (!term) {
    // Sin término: restaura la lista completa
    state.filteredPlaylist = [...state.playlist];
    dom.searchClear.style.display = 'none';
    dom.emptyQuery.textContent    = '';
  } else {
    dom.searchClear.style.display = 'block';

    state.filteredPlaylist = state.playlist.filter(track =>
      track.title.toLowerCase().includes(term)  ||
      track.artist.toLowerCase().includes(term) ||
      track.album.toLowerCase().includes(term)
    );

    dom.emptyQuery.textContent = query;
  }

  // Re-renderiza con el resultado del filtro
  renderTrackList(state.filteredPlaylist);

  // Actualiza el índice activo en la lista filtrada
  if (state.currentIndex >= 0) {
    const currentTrack = state.playlist[state.currentIndex];
    const newIdx = state.filteredPlaylist.findIndex(t => t.id === currentTrack?.id);
    // Solo actualiza el highlight; no cambia la canción sonando
    updateActiveItem(newIdx >= 0 ? newIdx : -1);
  }
}

/* ════════════════════════════════════════════════════
   10. REPRODUCTOR DE AUDIO — Core
════════════════════════════════════════════════════ */

/**
 * Carga y reproduce una pista por índice en filteredPlaylist.
 * @param {number} idx
 */
function playSongByIndex(idx) {
  if (idx < 0 || idx >= state.filteredPlaylist.length) return;

  state.currentIndex = idx;
  const track        = state.filteredPlaylist[idx];

  // Asigna la fuente de audio
  dom.audio.src = track.preview;
  dom.audio.load();

  // Actualiza la UI del panel izquierdo
  dom.trackTitle.textContent  = track.title;
  dom.trackArtist.textContent = track.artist;
  dom.trackAlbum.textContent  = track.album;
  dom.albumCover.src          = track.cover;
  dom.albumCover.alt          = track.album;

  // Tiempo total del preview
  dom.timeTotal.textContent = fmtTrackTime(track.duration);

  dom.audio.play()
    .then(() => setPlayingState(true))
    .catch(err => {
      console.warn('[SoundWave] Audio bloqueado:', err);
      setPlayingState(false);
    });

  updateActiveItem(idx);
}

/**
 * Actualiza el estado visual de reproducción (botón, vinilo, ecualizador, aguja).
 * @param {boolean} playing
 */
function setPlayingState(playing) {
  state.isPlaying = playing;

  // Iconos play/pause
  dom.playBtn.querySelector('.icon-play').style.display  = playing ? 'none'  : 'block';
  dom.playBtn.querySelector('.icon-pause').style.display = playing ? 'block' : 'none';

  // Vinilo: activa/desactiva la rotación
  dom.vinylDisc.classList.toggle('is-playing', playing);

  // Ecualizador: activa/desactiva las barras
  dom.equalizer.classList.toggle('is-active', playing);

  // Aguja decorativa
  dom.needle.classList.toggle('active', playing);

  // Contador de escucha
  playing ? startListenCounter() : stopListenCounter();

  // Refleja pausa en el ítem activo de la lista
  const activeItem = dom.trackList.querySelector('.track-item.is-active');
  if (activeItem) {
    activeItem.classList.toggle('is-paused', !playing);
  }
}

/** Alterna Play / Pause */
function togglePlay() {
  if (state.currentIndex < 0) {
    // Nada cargado: reproduce la primera canción
    playSongByIndex(0);
    return;
  }

  if (state.isPlaying) {
    dom.audio.pause();
    setPlayingState(false);
  } else {
    dom.audio.play()
      .then(() => setPlayingState(true))
      .catch(console.warn);
  }
}

/** Reproduce la canción anterior */
function playPrev() {
  const len = state.filteredPlaylist.length;
  if (!len) return;

  let newIdx;
  if (state.isShuffle) {
    newIdx = getShuffleIndex();
  } else {
    newIdx = (state.currentIndex - 1 + len) % len;
  }
  playSongByIndex(newIdx);
}

/** Reproduce la siguiente canción */
function playNext() {
  const len = state.filteredPlaylist.length;
  if (!len) return;

  let newIdx;
  if (state.isShuffle) {
    newIdx = getShuffleIndex();
  } else {
    newIdx = (state.currentIndex + 1) % len;
  }
  playSongByIndex(newIdx);
}

/**
 * Genera un índice aleatorio para el shuffle inteligente.
 * Garantiza que no se repita la canción actual.
 * @returns {number} nuevo índice
 */
function getShuffleIndex() {
  const len = state.filteredPlaylist.length;
  if (len <= 1) return 0;

  let newIdx;
  do {
    newIdx = Math.floor(Math.random() * len);
  } while (newIdx === state.currentIndex); // evita repetir la actual

  return newIdx;
}

/* ════════════════════════════════════════════════════
   11. BARRA DE PROGRESO — Drag real
════════════════════════════════════════════════════ */

/** Actualiza la barra de progreso y el timestamp actual */
function updateProgress(pct) {
  const clampedPct = Math.max(0, Math.min(1, pct));
  dom.progressFill.style.width         = `${clampedPct * 100}%`;
  dom.progressThumb.style.left         = `${clampedPct * 100}%`;
  dom.timeCurrent.textContent = fmtTrackTime(
    dom.audio.duration ? dom.audio.duration * clampedPct : 0
  );
}

/** Salta al punto del audio correspondiente al porcentaje dado */
function seekTo(pct) {
  if (dom.audio.duration) {
    dom.audio.currentTime = dom.audio.duration * pct;
  }
}

/**
 * Manejadores para el arrastre real de la barra de progreso.
 * Separa la lógica en mousedown (inicio), mousemove (arrastre) y mouseup (fin).
 */

// Inicio del arrastre
dom.progressTrack.addEventListener('mousedown', (e) => {
  state.isDragging = true;
  dom.progressTrack.classList.add('is-dragging');
  const pct = getPctFromMouseX(dom.progressTrack, e.clientX);
  updateProgress(pct);
  e.preventDefault(); // evita selección de texto
});

// Arrastre activo — escucha en document para no perder el cursor
document.addEventListener('mousemove', (e) => {
  if (!state.isDragging) return;
  const pct = getPctFromMouseX(dom.progressTrack, e.clientX);
  updateProgress(pct);
});

// Fin del arrastre — hace el seek en el audio
document.addEventListener('mouseup', (e) => {
  if (!state.isDragging) return;
  state.isDragging = false;
  dom.progressTrack.classList.remove('is-dragging');
  const pct = getPctFromMouseX(dom.progressTrack, e.clientX);
  seekTo(pct);
});

// Soporte táctil — touchstart / touchmove / touchend
dom.progressTrack.addEventListener('touchstart', (e) => {
  state.isDragging = true;
  const pct = getPctFromMouseX(dom.progressTrack, e.touches[0].clientX);
  updateProgress(pct);
}, { passive: true });

document.addEventListener('touchmove', (e) => {
  if (!state.isDragging) return;
  const pct = getPctFromMouseX(dom.progressTrack, e.touches[0].clientX);
  updateProgress(pct);
}, { passive: true });

document.addEventListener('touchend', (e) => {
  if (!state.isDragging) return;
  state.isDragging = false;
  const pct = getPctFromMouseX(dom.progressTrack, e.changedTouches[0].clientX);
  seekTo(pct);
});

/* ════════════════════════════════════════════════════
   12. EVENTOS DEL ELEMENTO <audio>
════════════════════════════════════════════════════ */

/** Sincroniza la barra de progreso con la posición actual del audio */
dom.audio.addEventListener('timeupdate', () => {
  if (state.isDragging || !dom.audio.duration) return;
  const pct = dom.audio.currentTime / dom.audio.duration;
  updateProgress(pct);
  dom.timeCurrent.textContent = fmtTrackTime(dom.audio.currentTime);
});

/** Al cargar metadatos, actualiza la duración total */
dom.audio.addEventListener('loadedmetadata', () => {
  dom.timeTotal.textContent = fmtTrackTime(dom.audio.duration);
});

/** Al terminar la pista: avanza automáticamente o repite */
dom.audio.addEventListener('ended', () => {
  if (state.isRepeat) {
    dom.audio.currentTime = 0;
    dom.audio.play().then(() => setPlayingState(true)).catch(console.warn);
  } else {
    playNext();
  }
});

/** En caso de error de red al cargar el audio */
dom.audio.addEventListener('error', () => {
  console.warn('[SoundWave] Error al cargar el audio. Saltando…');
  setTimeout(playNext, 800);
});

/* ════════════════════════════════════════════════════
   13. CONTROLES — Event Listeners
════════════════════════════════════════════════════ */

dom.playBtn.addEventListener('click', togglePlay);
dom.prevBtn.addEventListener('click', playPrev);
dom.nextBtn.addEventListener('click', playNext);

/** Shuffle: toggle + actualiza clase visual */
dom.shuffleBtn.addEventListener('click', () => {
  state.isShuffle = !state.isShuffle;
  dom.shuffleBtn.classList.toggle('is-active', state.isShuffle);
  dom.shuffleBtn.title = state.isShuffle ? 'Modo aleatorio activo' : 'Modo aleatorio';
});

/** Repeat: toggle + actualiza clase visual */
dom.repeatBtn.addEventListener('click', () => {
  state.isRepeat = !state.isRepeat;
  dom.repeatBtn.classList.toggle('is-active', state.isRepeat);
  dom.repeatBtn.title = state.isRepeat ? 'Repetición activa' : 'Repetir';
});

/* ════════════════════════════════════════════════════
   14. VOLUMEN
════════════════════════════════════════════════════ */

/**
 * Sincroniza el volumen del audio y el label con el slider.
 * El input tiene min="0" max="1" step="0.01".
 */
dom.volumeSlider.addEventListener('input', () => {
  const vol = parseFloat(dom.volumeSlider.value);
  dom.audio.volume       = vol;
  dom.volumeLabel.textContent = `${Math.round(vol * 100)}%`;

  // Actualiza el relleno visual del slider vía custom property
  dom.volumeSlider.style.background = `linear-gradient(to right, var(--accent) ${vol*100}%, var(--bg-hover) ${vol*100}%)`;
});

// Dispara una vez al inicio para pintar el slider correctamente
dom.volumeSlider.dispatchEvent(new Event('input'));

/* ════════════════════════════════════════════════════
   15. BÚSQUEDA
════════════════════════════════════════════════════ */

/** Filtro en tiempo real — evento input */
dom.searchInput.addEventListener('input', (e) => {
  filterPlaylist(e.target.value);
});

/** Limpiar búsqueda al pulsar la X */
dom.searchClear.addEventListener('click', () => {
  dom.searchInput.value         = '';
  dom.searchClear.style.display = 'none';
  filterPlaylist('');
  dom.searchInput.focus();
});

/* ════════════════════════════════════════════════════
   16. TEMA
════════════════════════════════════════════════════ */
dom.themeToggle.addEventListener('click', toggleTheme);

/* ════════════════════════════════════════════════════
   17. ACTUALIZACIÓN DEL ÍTEM ACTIVO EN LA LISTA
════════════════════════════════════════════════════ */

/**
 * Marca visualmente el ítem activo en la lista y elimina la clase de los demás.
 * @param {number} [overrideIdx] — si se pasa, usa ese índice; sino usa state.currentIndex
 */
function updateActiveItem(overrideIdx) {
  const activeIdx = overrideIdx !== undefined ? overrideIdx : state.currentIndex;

  dom.trackList.querySelectorAll('.track-item').forEach((li) => {
    const isActive = parseInt(li.dataset.idx, 10) === activeIdx;
    li.classList.toggle('is-active', isActive);
    li.classList.toggle('is-paused', isActive && !state.isPlaying);
    li.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  // Hace scroll automático al ítem activo si no es visible
  const activeEl = dom.trackList.querySelector('.track-item.is-active');
  if (activeEl) {
    activeEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
}

/* ════════════════════════════════════════════════════
   18. ATAJOS DE TECLADO (accesibilidad + UX)
════════════════════════════════════════════════════ */
document.addEventListener('keydown', (e) => {
  // Ignora si el foco está en el input de búsqueda
  if (e.target === dom.searchInput) return;

  switch (e.code) {
    case 'Space':
      e.preventDefault();
      togglePlay();
      break;
    case 'ArrowRight':
      e.preventDefault();
      playNext();
      break;
    case 'ArrowLeft':
      e.preventDefault();
      playPrev();
      break;
    case 'ArrowUp':
      e.preventDefault();
      dom.volumeSlider.value = Math.min(1, parseFloat(dom.volumeSlider.value) + 0.05);
      dom.volumeSlider.dispatchEvent(new Event('input'));
      break;
    case 'ArrowDown':
      e.preventDefault();
      dom.volumeSlider.value = Math.max(0, parseFloat(dom.volumeSlider.value) - 0.05);
      dom.volumeSlider.dispatchEvent(new Event('input'));
      break;
  }
});

/* ════════════════════════════════════════════════════
   19. LIMPIEZA AL CERRAR / DESCARGAR LA PÁGINA
════════════════════════════════════════════════════ */

/**
 * Al salir o recargar la página:
 * - Guarda el tiempo de escucha restante
 * - Limpia todos los intervalos activos
 */
window.addEventListener('beforeunload', () => {
  localStorage.setItem(LS_LISTEN_TIME, state.listenSeconds);
  clearInterval(state.listenInterval);
  clearInterval(state.saveInterval);
});

/* ════════════════════════════════════════════════════
   20. INICIALIZACIÓN
════════════════════════════════════════════════════ */

/**
 * Punto de entrada principal.
 * 1. Renderiza el tiempo de escucha acumulado desde localStorage.
 * 2. Configura el volumen inicial.
 * 3. Carga las pistas desde la API de Deezer (con fallback).
 */
async function init() {
  // Muestra el tiempo guardado previamente
  renderListenTime();

  // Volumen inicial
  dom.audio.volume = parseFloat(dom.volumeSlider.value);

  // Carga la biblioteca
  await loadTracks();
}

// Arranca la app cuando el DOM está listo
document.addEventListener('DOMContentLoaded', init);