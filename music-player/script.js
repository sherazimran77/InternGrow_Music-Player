(() => {
  'use strict';

  /* ---------------------------------------------------------------
     Elements
  --------------------------------------------------------------- */
  const audio        = new Audio();
  audio.preload      = 'metadata';

  const playBtn      = document.getElementById('playBtn');
  const playIcon     = document.getElementById('playIcon');
  const prevBtn      = document.getElementById('prevBtn');
  const nextBtn      = document.getElementById('nextBtn');
  const shuffleBtn   = document.getElementById('shuffleBtn');
  const repeatBtn    = document.getElementById('repeatBtn');

  const seek         = document.getElementById('seek');
  const seekFill     = document.getElementById('seekFill');
  const currentTimeEl= document.getElementById('currentTime');
  const durationEl   = document.getElementById('duration');

  const volumeSlider = document.getElementById('volume');
  const muteBtn      = document.getElementById('muteBtn');
  const volIcon      = document.getElementById('volIcon');

  const trackTitle   = document.getElementById('trackTitle');
  const trackArtist  = document.getElementById('trackArtist');
  const metaFormat   = document.getElementById('metaFormat');
  const discLabel    = document.getElementById('discLabel');
  const disc         = document.getElementById('disc');
  const trackIndexEl = document.getElementById('trackIndex');
  const trackTotalEl = document.getElementById('trackTotal');
  const statusHint   = document.getElementById('statusHint');

  const fileInput    = document.getElementById('fileInput');
  const playlistEl   = document.getElementById('playlist');
  const playlistEmpty= document.getElementById('playlistEmpty');
  const playlistPanel= document.querySelector('.playlist-panel');

  const canvas       = document.getElementById('visualizer');
  const ctx          = canvas.getContext('2d');

  /* ---------------------------------------------------------------
     State
  --------------------------------------------------------------- */
  let playlist   = [];     // { name, artist, url, duration, ext }
  let currentIdx = -1;
  let isPlaying  = false;
  let isSeeking  = false;
  let shuffleOn  = false;
  let repeatMode = 0;      // 0 = off, 1 = repeat all, 2 = repeat one
  let lastVolume = 0.8;

  audio.volume = lastVolume;

  /* ---------------------------------------------------------------
     Web Audio setup (created lazily on first user gesture)
  --------------------------------------------------------------- */
  let audioCtx, analyser, sourceNode, freqData;

  function ensureAudioGraph(){
    if (audioCtx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    audioCtx  = new AC();
    analyser  = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    freqData  = new Uint8Array(analyser.frequencyBinCount);

    sourceNode = audioCtx.createMediaElementSource(audio);
    sourceNode.connect(analyser);
    analyser.connect(audioCtx.destination);
  }

  /* ---------------------------------------------------------------
     Helpers
  --------------------------------------------------------------- */
  function formatTime(sec){
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function initialsFrom(text){
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return '—';
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  // Parse "Artist - Title.mp3" pattern out of a filename; otherwise
  // fall back to filename-as-title / "Unknown artist".
  function parseFilename(filename){
    const dot = filename.lastIndexOf('.');
    const ext = dot > -1 ? filename.slice(dot + 1).toUpperCase() : '';
    const base = dot > -1 ? filename.slice(0, dot) : filename;
    const parts = base.split(/\s*-\s*/);
    if (parts.length >= 2){
      return { title: parts.slice(1).join(' - ').trim(), artist: parts[0].trim(), ext };
    }
    return { title: base.trim(), artist: 'Unknown artist', ext };
  }

  function updateStatusHint(){
    if (playlist.length === 0){
      statusHint.textContent = 'no track loaded — add tracks to begin';
    } else {
      statusHint.textContent = `${playlist.length} track${playlist.length > 1 ? 's' : ''} in queue`;
    }
  }

  /* ---------------------------------------------------------------
     Playlist rendering
  --------------------------------------------------------------- */
  function renderPlaylist(){
    playlistEl.querySelectorAll('.track-item').forEach(n => n.remove());
    playlistEmpty.style.display = playlist.length ? 'none' : 'block';

    playlist.forEach((track, i) => {
      const li = document.createElement('li');
      li.className = 'track-item' + (i === currentIdx ? ' active' : '');
      li.setAttribute('role', 'button');
      li.setAttribute('tabindex', '0');

      li.innerHTML = `
        <span class="track-num">${(i + 1).toString().padStart(2, '0')}</span>
        <span class="track-bars"><span></span><span></span><span></span></span>
        <span class="track-info">
          <div class="track-title"></div>
          <div class="track-artist"></div>
        </span>
        <span class="track-dur">${track.duration ? formatTime(track.duration) : '--:--'}</span>
        <button class="track-remove" aria-label="Remove track" title="Remove">
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      `;
      li.querySelector('.track-title').textContent  = track.title;
      li.querySelector('.track-artist').textContent = track.artist;

      li.addEventListener('click', (e) => {
        if (e.target.closest('.track-remove')) return;
        loadTrack(i, true);
      });
      li.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); loadTrack(i, true); }
      });
      li.querySelector('.track-remove').addEventListener('click', (e) => {
        e.stopPropagation();
        removeTrack(i);
      });

      playlistEl.appendChild(li);
    });

    trackTotalEl.textContent = playlist.length.toString().padStart(2, '0');
    updateStatusHint();
  }

  function removeTrack(i){
    const removingCurrent = i === currentIdx;
    URL.revokeObjectURL(playlist[i].url);
    playlist.splice(i, 1);

    if (playlist.length === 0){
      currentIdx = -1;
      audio.pause();
      audio.removeAttribute('src');
      setPlayingUI(false);
      trackTitle.textContent = 'Nothing queued';
      trackArtist.textContent = 'Upload audio files to start the deck';
      metaFormat.textContent = '— · —';
      discLabel.textContent = 'GR';
    } else if (removingCurrent){
      loadTrack(Math.min(i, playlist.length - 1), isPlaying);
    } else if (i < currentIdx){
      currentIdx -= 1;
    }
    renderPlaylist();
  }

  /* ---------------------------------------------------------------
     Loading files
  --------------------------------------------------------------- */
  function addFiles(fileList){
    const files = Array.from(fileList).filter(f => f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac)$/i.test(f.name));
    if (files.length === 0) return;

    const wasEmpty = playlist.length === 0;

    files.forEach(file => {
      const { title, artist, ext } = parseFilename(file.name);
      const url = URL.createObjectURL(file);
      const track = { name: file.name, title, artist, ext, url, duration: null };
      playlist.push(track);

      // probe duration off-screen
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.src = url;
      probe.addEventListener('loadedmetadata', () => {
        track.duration = probe.duration;
        renderPlaylist();
      }, { once: true });
    });

    renderPlaylist();
    if (wasEmpty) loadTrack(0, false);
  }

  fileInput.addEventListener('change', (e) => {
    addFiles(e.target.files);
    fileInput.value = '';
  });

  // drag & drop onto the playlist panel
  ['dragenter', 'dragover'].forEach(evt =>
    playlistPanel.addEventListener(evt, (e) => {
      e.preventDefault();
      playlistPanel.classList.add('drag-over');
    })
  );
  ['dragleave', 'drop'].forEach(evt =>
    playlistPanel.addEventListener(evt, (e) => {
      e.preventDefault();
      playlistPanel.classList.remove('drag-over');
    })
  );
  playlistPanel.addEventListener('drop', (e) => {
    if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files);
  });

  /* ---------------------------------------------------------------
     Transport: load / play / pause / seek / skip
  --------------------------------------------------------------- */
  function loadTrack(index, autoplay){
    if (index < 0 || index >= playlist.length) return;
    currentIdx = index;
    const track = playlist[index];

    audio.src = track.url;
    trackTitle.textContent  = track.title;
    trackArtist.textContent = track.artist;
    metaFormat.textContent  = `${track.ext || 'AUDIO'} · Track ${index + 1}`;
    discLabel.textContent   = initialsFrom(track.title);
    trackIndexEl.textContent = (index + 1).toString().padStart(2, '0');

    seek.value = 0;
    seekFill.style.width = '0%';
    currentTimeEl.textContent = '0:00';

    renderPlaylist();

    if (autoplay) play();
    else setPlayingUI(false);
  }

  function play(){
    if (currentIdx === -1){
      if (playlist.length) loadTrack(0, true);
      return;
    }
    ensureAudioGraph();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    audio.play().then(() => {
      setPlayingUI(true);
      requestAnimationFrame(draw);
    }).catch(() => setPlayingUI(false));
  }

  function pause(){
    audio.pause();
    setPlayingUI(false);
  }

  function setPlayingUI(playing){
    isPlaying = playing;
    disc.classList.toggle('spinning', playing);
    playIcon.innerHTML = playing
      ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
      : '<path d="M8 5v14l11-7z"/>';
    playBtn.setAttribute('aria-label', playing ? 'Pause' : 'Play');
    if (!playing) requestAnimationFrame(idleDraw);
  }

  playBtn.addEventListener('click', () => (isPlaying ? pause() : play()));

  function nextIndex(){
    if (playlist.length === 0) return -1;
    if (shuffleOn){
      if (playlist.length === 1) return 0;
      let r;
      do { r = Math.floor(Math.random() * playlist.length); } while (r === currentIdx);
      return r;
    }
    return (currentIdx + 1) % playlist.length;
  }

  function prevIndex(){
    if (playlist.length === 0) return -1;
    return (currentIdx - 1 + playlist.length) % playlist.length;
  }

  nextBtn.addEventListener('click', () => {
    const i = nextIndex();
    if (i !== -1) loadTrack(i, true);
  });
  prevBtn.addEventListener('click', () => {
    // if we're more than 3s into the track, restart it instead of going back
    if (audio.currentTime > 3){
      audio.currentTime = 0;
      return;
    }
    const i = prevIndex();
    if (i !== -1) loadTrack(i, true);
  });

  shuffleBtn.addEventListener('click', () => {
    shuffleOn = !shuffleOn;
    shuffleBtn.classList.toggle('active', shuffleOn);
  });
  repeatBtn.addEventListener('click', () => {
    repeatMode = (repeatMode + 1) % 3;
    repeatBtn.classList.toggle('active', repeatMode !== 0);
    repeatBtn.style.opacity = repeatMode === 2 ? '1' : '';
    repeatBtn.title = ['Repeat: off', 'Repeat: all', 'Repeat: one'][repeatMode];
  });

  audio.addEventListener('ended', () => {
    if (repeatMode === 2){ audio.currentTime = 0; play(); return; }
    const i = nextIndex();
    if (i === -1) return;
    if (i === 0 && !shuffleOn && repeatMode === 0 && currentIdx === playlist.length - 1){
      setPlayingUI(false);
      return; // stop at end of queue
    }
    loadTrack(i, true);
  });

  /* ---------------------------------------------------------------
     Progress / seeking
  --------------------------------------------------------------- */
  audio.addEventListener('loadedmetadata', () => {
    durationEl.textContent = formatTime(audio.duration);
  });

  audio.addEventListener('timeupdate', () => {
    if (isSeeking) return;
    currentTimeEl.textContent = formatTime(audio.currentTime);
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 1000 : 0;
    seek.value = pct;
    seekFill.style.width = `${pct / 10}%`;
  });

  seek.addEventListener('input', () => {
    isSeeking = true;
    const pct = seek.value / 1000;
    currentTimeEl.textContent = formatTime((audio.duration || 0) * pct);
    seekFill.style.width = `${pct * 100}%`;
  });
  seek.addEventListener('change', () => {
    if (audio.duration){
      audio.currentTime = (seek.value / 1000) * audio.duration;
    }
    isSeeking = false;
  });

  /* ---------------------------------------------------------------
     Volume
  --------------------------------------------------------------- */
  function updateVolIcon(vol){
    if (vol === 0){
      volIcon.innerHTML = '<polygon points="3 9 8 9 12 5 12 19 8 15 3 15"/><line x1="16" y1="9" x2="21" y2="14"/><line x1="21" y1="9" x2="16" y2="14"/>';
    } else if (vol < 0.5){
      volIcon.innerHTML = '<polygon points="3 9 8 9 12 5 12 19 8 15 3 15"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/>';
    } else {
      volIcon.innerHTML = '<polygon points="3 9 8 9 12 5 12 19 8 15 3 15"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>';
    }
  }

  volumeSlider.addEventListener('input', () => {
    const v = volumeSlider.value / 100;
    audio.volume = v;
    if (v > 0) lastVolume = v;
    updateVolIcon(v);
  });

  muteBtn.addEventListener('click', () => {
    if (audio.volume > 0){
      lastVolume = audio.volume;
      audio.volume = 0;
      volumeSlider.value = 0;
    } else {
      audio.volume = lastVolume || 0.8;
      volumeSlider.value = Math.round(audio.volume * 100);
    }
    updateVolIcon(audio.volume);
  });

  /* ---------------------------------------------------------------
     Keyboard shortcuts
  --------------------------------------------------------------- */
  window.addEventListener('keydown', (e) => {
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    if (e.code === 'Space'){ e.preventDefault(); isPlaying ? pause() : play(); }
    if (e.code === 'ArrowRight'){ nextBtn.click(); }
    if (e.code === 'ArrowLeft'){ prevBtn.click(); }
  });

  /* ---------------------------------------------------------------
     Canvas radial visualizer
  --------------------------------------------------------------- */
  function resizeCanvas(){
    const stage = canvas.parentElement.getBoundingClientRect();
    canvas.width  = stage.width  * devicePixelRatio;
    canvas.height = stage.height * devicePixelRatio;
    canvas.style.width  = stage.width + 'px';
    canvas.style.height = stage.height + 'px';
  }
  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  const BAR_COUNT = 64;

  function draw(){
    if (!analyser) return;
    analyser.getByteFrequencyData(freqData);

    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2, cy = h / 2;
    const innerR = Math.min(w, h) * 0.16;
    const maxBar = Math.min(w, h) * 0.16;

    for (let i = 0; i < BAR_COUNT; i++){
      const dataIndex = Math.floor((i / BAR_COUNT) * freqData.length);
      const value = freqData[dataIndex] / 255;
      const barLen = 4 + value * maxBar;

      const angle = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
      const x1 = cx + Math.cos(angle) * innerR;
      const y1 = cy + Math.sin(angle) * innerR;
      const x2 = cx + Math.cos(angle) * (innerR + barLen);
      const y2 = cy + Math.sin(angle) * (innerR + barLen);

      const hue = 330 - value * 155; // magenta -> cyan as amplitude rises
      ctx.strokeStyle = `hsl(${hue}, 90%, ${55 + value * 15}%)`;
      ctx.lineWidth = Math.max(2, (Math.min(w, h) / BAR_COUNT) * 0.34);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    if (isPlaying) requestAnimationFrame(draw);
  }

  // idle shimmer when nothing is playing, so the stage never looks dead
  function idleDraw(){
    if (isPlaying) return;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2;
    const innerR = Math.min(w, h) * 0.16;
    const t = Date.now() / 1000;

    for (let i = 0; i < BAR_COUNT; i++){
      const wobble = 3 + Math.sin(t * 1.4 + i * 0.35) * 2.5;
      const angle = (i / BAR_COUNT) * Math.PI * 2 - Math.PI / 2;
      const x1 = cx + Math.cos(angle) * innerR;
      const y1 = cy + Math.sin(angle) * innerR;
      const x2 = cx + Math.cos(angle) * (innerR + wobble);
      const y2 = cy + Math.sin(angle) * (innerR + wobble);
      ctx.strokeStyle = 'rgba(139, 147, 167, 0.35)';
      ctx.lineWidth = Math.max(2, (Math.min(w, h) / BAR_COUNT) * 0.34);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    requestAnimationFrame(idleDraw);
  }
  requestAnimationFrame(idleDraw);

  /* ---------------------------------------------------------------
     Init
  --------------------------------------------------------------- */
  updateStatusHint();
  updateVolIcon(audio.volume);
})();
