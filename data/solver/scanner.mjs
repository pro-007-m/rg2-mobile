import { validate, FACE_NAMES } from './core.mjs';
import { readFrame, ORDER, TOP, SAMPLE_SIZE, FRAME_FRACTION, estimate, StableFace, classify, orientScan, rotateFace } from './scan-colors.mjs';

const names = ['Белый', 'Красный', 'Зелёный', 'Жёлтый', 'Оранжевый', 'Синий'];
const lower = face => names[face].toLowerCase();
const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
const cameraErrors = {
  NotAllowedError: 'Нет доступа к камере. Разреши его в настройках устройства и повтори попытку.',
  NotFoundError: 'Камера не найдена. Подключи её или заполни развёртку вручную.',
  NotReadableError: 'Камера занята или отключена. Закрой другие приложения с камерой и попробуй снова.',
  SecurityError: 'Система запретила доступ к камере. Проверь разрешения приложения.'
};

export function openScanner(palette, onApply, onClose) {
  const dialog = document.createElement('dialog');
  dialog.className = 'cube-scan';
  dialog.setAttribute('aria-labelledby', 'scan-title');
  dialog.innerHTML = `<header>
      <h2 id="scan-title">Сканирование 3×3</h2>
      <button type="button" class="scan-close" data-scan="close" aria-label="Закрыть">×</button>
    </header>
    <div class="scan-progress" aria-label="Снятые грани"></div>
    <section class="scan-live">
      <div class="scan-view">
        <video playsinline muted autoplay></video>
        <div class="scan-grid" aria-hidden="true">${'<span></span>'.repeat(9)}</div>
        <div class="scan-notice" hidden></div>
      </div>
      <div class="scan-instructions">
        <div class="scan-step"></div>
        <h3 class="scan-heading"></h3>
        <div class="scan-grip"></div>
        <p>Совмести грань с сеткой и замри на секунду. Поворачивай весь куб, сохраняя перемешивание.</p>
        <progress max="6" value="0" aria-label="Фиксация грани"></progress>
        <p class="scan-feedback" role="status"></p>
        <div class="scan-actions">
          <button type="button" class="scan-primary" data-scan="capture" disabled>Снять вручную</button>
          <button type="button" data-scan="retry" hidden>Включить камеру</button>
          <button type="button" data-scan="switch" hidden>Сменить камеру</button>
          <button type="button" data-scan="back" hidden>Назад</button>
        </div>
        <small>Кадры обрабатываются на устройстве и сразу удаляются.</small>
      </div>
    </section>
    <section class="scan-review" hidden>
      <p class="scan-report" role="status"></p>
      <div class="scan-faces"></div>
      <p class="scan-help">Выбери цвет и нажми на наклейку, чтобы её исправить.</p>
      <div class="scan-paints" aria-label="Цвет для исправления"></div>
      <div class="scan-actions">
        <button type="button" data-scan="edit">В раскраску</button>
        <button type="button" data-scan="solve" class="scan-primary">Найти решение</button>
      </div>
    </section>`;
  document.body.append(dialog);
  const el = selector => dialog.querySelector(selector);
  const action = id => el(`[data-scan="${id}"]`);
  const video = el('video');
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const stable = new StableFace();
  const faces = Array(6).fill(null);
  const events = new AbortController();
  const signal = events.signal;
  let target = ORDER[0], cameraId, devices = [], generation = 0, timer, lastFrame;
  let review = null, previousReview = null, selected = 0, lockedUntil = 0, lastTime = -1;
  let finished = false;
  const dot = face => `<i style="--swatch:${palette[face]}" aria-hidden="true"></i>`;
  el('.scan-grid').style.width = (FRAME_FRACTION * 100) + '%';
  video.muted = true;

  function progress() {
    el('.scan-progress').innerHTML = ORDER.map(face => {
      const current = !review && target === face;
      const status = current ? 'снимается' : faces[face] ? 'готово' : 'в очереди';
      return `<span class="${current ? 'active' : ''}" aria-label="${names[face]}, ${status}">${dot(face)}${faces[face] && !current ? '✓' : FACE_NAMES[face]}</span>`;
    }).join('');
  }

  function guide(face) {
    target = face;
    stable.reset();
    lastFrame = null;
    el('progress').value = 0;
    action('capture').disabled = true;
    action('back').hidden = !previousReview && !faces.some(Boolean);
    el('.scan-step').textContent = previousReview ? 'Повторный снимок' : `Грань ${faces.filter(Boolean).length + 1} из 6`;
    el('.scan-heading').innerHTML = `${dot(face)}${names[face]} центр`;
    el('.scan-grip').innerHTML = `Сверху ${dot(TOP[face])}${lower(TOP[face])} центр`;
    el('.scan-feedback').textContent = 'Покажи грань с нужным центром.';
    progress();
  }

  function stopCamera() {
    generation++;
    clearInterval(timer);
    stopTracks(video.srcObject);
    video.srcObject = null;
    context?.clearRect(0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
    stable.reset();
    lastFrame = null;
    lastTime = -1;
    action('capture').disabled = true;
    action('switch').hidden = true;
    el('progress').value = 0;
  }

  function unavailable(message) {
    stopCamera();
    el('.scan-notice').hidden = false;
    el('.scan-notice').textContent = message;
    el('.scan-feedback').textContent = 'Снятые грани доступны до закрытия окна.';
    action('retry').hidden = false;
  }

  async function startCamera() {
    stopCamera();
    const session = generation;
    action('retry').hidden = true;
    el('.scan-notice').hidden = false;
    el('.scan-notice').textContent = 'Включаю камеру…';
    if (!navigator.mediaDevices?.getUserMedia || !context) {
      unavailable('Камера недоступна. Обнови системный WebView или используй ручную раскраску.');
      return;
    }
    const source = cameraId ? { deviceId: { exact: cameraId } } : { facingMode: { ideal: 'environment' } };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { ...source, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
      if (session !== generation || !dialog.open || document.hidden) {
        stopTracks(stream);
        if (session === generation && dialog.open) unavailable('Камера приостановлена.');
        return;
      }
      video.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      track.addEventListener('ended', () => {
        if (session === generation) unavailable('Связь с камерой прервана.');
      }, { once: true });
      await video.play();
      if (session !== generation) return;
      el('.scan-notice').hidden = true;
      el('.scan-feedback').textContent = 'Наведи сетку на грань.';
      cameraId = track.getSettings?.().deviceId;
      timer = setInterval(readVideo, 120);
      const available = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      if (session !== generation) return;
      devices = available.filter(item => item.kind === 'videoinput' && item.deviceId);
      action('switch').hidden = devices.length < 2;
    } catch (error) {
      if (session !== generation) return;
      cameraId = undefined;
      unavailable(cameraErrors[error.name] || 'Не удалось включить камеру. Попробуй ещё раз.');
    }
  }

  function readVideo() {
    if (video.readyState < 2 || !video.videoWidth || !video.videoHeight || video.currentTime === lastTime) return;
    lastTime = video.currentTime;
    if (performance.now() < lockedUntil) return;
    const edge = Math.min(video.videoWidth, video.videoHeight) * FRAME_FRACTION;
    try {
      context.drawImage(video, (video.videoWidth - edge) / 2, (video.videoHeight - edge) / 2,
        edge, edge, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
      lastFrame = readFrame(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data);
    } catch {
      unavailable('Не удалось прочитать кадр. Попробуй снова.');
      return;
    }
    const result = stable.feed(lastFrame, target);
    el('progress').value = stable.frames.length;
    const { face, clean, ready, samples } = lastFrame;
    action('capture').disabled = samples.some(sample => sample.value < 24);
    el('.scan-grid').querySelectorAll('span').forEach((cell, index) => {
      cell.style.setProperty('--reading', palette[estimate(samples[index])]);
    });
    let text = 'Держи куб неподвижно…';
    if (!clean) text = 'Выровняй куб и проверь освещение.';
    else if (face !== target) text = `Вижу ${lower(face)} центр. Нужен ${lower(target)}.`;
    else if (!ready) text = 'Заполни рамку гранью или сними вручную.';
    const feedback = el('.scan-feedback');
    if (feedback.textContent !== text) feedback.textContent = text;
    if (result) capture(result);
  }

  function capture(samples) {
    faces[target] = samples;
    lockedUntil = performance.now() + 550;
    const next = ORDER.find(face => !faces[face]);
    if (next !== undefined) {
      guide(next);
      el('.scan-feedback').textContent = 'Готово! Поверни куб к следующей грани.';
      return;
    }
    const measured = classify(faces);
    // Keep user corrections on all other faces when retaking a single side.
    if (previousReview) {
      for (let i = 0; i < 54; i++) {
        if (Math.floor(i / 9) === target) continue;
        measured.colors[i] = previousReview.colors[i];
        if (previousReview.uncertain.has(i)) measured.uncertain.add(i);
        else measured.uncertain.delete(i);
      }
    }
    showReview(orientScan(measured.colors, measured.uncertain));
  }

  function showReview(result) {
    stopCamera();
    review = result;
    previousReview = null;
    el('.scan-live').hidden = true;
    el('.scan-review').hidden = false;
    progress();
    el('.scan-faces').innerHTML = ORDER.map(face => `<div class="scan-side">
      <strong>${names[face]}</strong>
      <div class="scan-tiles">${Array.from({ length: 9 }, (_, i) =>
        `<button type="button" data-tile="${face * 9 + i}" ${i === 4 ? 'disabled' : ''}>${i === 4 ? FACE_NAMES[face] : ''}</button>`).join('')}</div>
      <div><button type="button" data-turn="${face}" aria-label="Повернуть грань с центром ${lower(face)} по часовой стрелке">↻</button>
      <button type="button" data-retake="${face}" aria-label="Переснять грань с центром ${lower(face)}">Переснять</button></div>
    </div>`).join('');
    el('.scan-paints').innerHTML = names.map((name, i) => `<button type="button" data-paint="${i}" aria-label="${name}">${dot(i)}<span></span></button>`).join('');
    refreshReview();
    dialog.scrollTop = 0;
  }

  function refreshReview() {
    const report = validate(review.colors);
    const marked = new Set(report.errors.flatMap(error => error.indices || []));
    for (const tile of dialog.querySelectorAll('[data-tile]')) {
      const i = Number(tile.dataset.tile), color = review.colors[i];
      tile.style.setProperty('--swatch', palette[color]);
      tile.classList.toggle('check', marked.has(i) || review.uncertain.has(i));
      tile.setAttribute('aria-label', `${FACE_NAMES[Math.floor(i / 9)]}${i % 9 + 1}, ${lower(color)}`);
    }
    for (const paint of dialog.querySelectorAll('[data-paint]')) {
      const color = Number(paint.dataset.paint);
      const count = review.colors.filter(c => c === color).length;
      paint.setAttribute('aria-pressed', String(color === selected));
      paint.querySelector('span').textContent = count + '/9';
    }
    action('solve').disabled = !report.valid;
    const summary = el('.scan-report');
    summary.classList.toggle('invalid', !report.valid);
    const text = [report.valid ? 'Куб распознан. Сверь цвета перед решением.' : report.errors[0].message];
    if (review.rotated.length) text.push('Уточнён поворот граней ' + review.rotated.map(face => FACE_NAMES[face]).join(', ') + '.');
    if (review.ambiguous) text.push('Возможны разные повороты. Проверь верх каждой грани.');
    if (review.uncertain.size || marked.size) text.push('Проверь отмеченные точки.');
    summary.textContent = text.join(' ');
  }

  function finish() {
    if (finished) return;
    finished = true;
    events.abort();
    stopCamera();
    if (dialog.open) dialog.close();
    dialog.remove();
    onClose();
  }

  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.disabled) return;
    const { scan, tile, paint, retake, turn } = button.dataset;
    if (scan === 'close') return finish();
    if (scan === 'retry') return startCamera();
    if (scan === 'switch') {
      cameraId = devices[(devices.findIndex(d => d.deviceId === cameraId) + 1) % devices.length]?.deviceId;
      return startCamera();
    }
    if (scan === 'back') {
      if (previousReview) return showReview(previousReview);
      const previous = ORDER[ORDER.indexOf(target) - 1];
      if (previous !== undefined) { faces[previous] = null; guide(previous); }
      return;
    }
    if (scan === 'capture' && lastFrame) {
      if (lastFrame.face !== target && !window.confirm(`Центр похож на ${lower(lastFrame.face)}. Сохранить эту грань как ${lower(target)} центр?`)) return;
      return capture(lastFrame.samples);
    }
    if (!review) return;
    if (scan === 'solve' || scan === 'edit') {
      if (scan === 'solve' && !validate(review.colors).valid) return;
      const colors = [...review.colors];
      finish();
      onApply(colors, scan === 'solve');
      return;
    }
    if (retake !== undefined) {
      previousReview = review;
      review = null;
      el('.scan-live').hidden = false;
      el('.scan-review').hidden = true;
      guide(Number(retake));
      dialog.scrollTop = 0;
      return startCamera();
    }
    if (paint !== undefined) selected = Number(paint);
    if (tile !== undefined) {
      review.colors[Number(tile)] = selected;
      review.uncertain.delete(Number(tile));
    }
    if (turn !== undefined) {
      const start = Number(turn) * 9;
      const flags = Array.from({ length: 9 }, (_, i) => review.uncertain.has(start + i));
      review.colors.splice(start, 9, ...rotateFace(review.colors.slice(start, start + 9)));
      rotateFace(flags).forEach((flag, i) => flag ? review.uncertain.add(start + i) : review.uncertain.delete(start + i));
    }
    if (tile !== undefined || turn !== undefined) { review.rotated = []; review.ambiguous = false; }
    refreshReview();
  });
  dialog.addEventListener('close', finish);
  dialog.addEventListener('keydown', event => event.stopPropagation());
  function suspend() {
    if (video.srcObject) unavailable('Сканирование приостановлено.');
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) suspend(); }, { signal });
  window.addEventListener('rg2:pause', suspend, { signal });
  window.addEventListener('pagehide', finish, { signal });
  guide(ORDER[0]);
  dialog.showModal();
  startCamera();
  return finish;
}
