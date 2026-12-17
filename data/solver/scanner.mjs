import { validate, FACE_NAMES } from './core.mjs';
import { readFrame, netFace, unchangedFace, classifyPocket, ORDER, TOP, SAMPLE_SIZE, FRAME_FRACTION, estimate, StableFace, classify, orientScan, rotateFace } from './scan-colors.mjs';

const names = ['Белый', 'Красный', 'Зелёный', 'Жёлтый', 'Оранжевый', 'Синий'];
const lower = face => names[face].toLowerCase();
const stopTracks = stream => stream?.getTracks().forEach(track => track.stop());
const cameraErrors = {
  NotAllowedError: 'Нет доступа к камере. Разреши его в настройках устройства и повтори попытку.',
  NotFoundError: 'Камера не найдена. Подключи её или заполни развёртку вручную.',
  NotReadableError: 'Камера занята или отключена. Закрой другие приложения с камерой и попробуй снова.',
  SecurityError: 'Система запретила доступ к камере. Проверь разрешения приложения.'
};

const positions = ['Верхняя', 'Правая', 'Передняя', 'Нижняя', 'Левая', 'Задняя'];
const above = ['передняя', 'верхняя', 'верхняя', 'передняя', 'передняя', 'верхняя'];
// For individual retakes, restore the original grip, then follow the shortest
// path to a *net-oriented* face. These frames need no scan-path correction.
const retakeSteps = ['Наклони верх к камере.', 'Покажи правую грань.', 'Оставь куб в исходном хвате.',
  'Подними низ к камере.', 'Покажи левую грань.', 'Разверни куб на 180° по горизонтали.'];
const netTop = [5, 0, 0, 2, 0, 0];

export function openScanner(palette, onApply, onClose, pocketValidator) {
  const pocket = Boolean(pocketValidator);
  const size = pocket ? 2 : 3, area = size * size;
  const label = face => pocket ? positions[face] : names[face];
  function check(colors) {
    if (!pocket) return validate(colors);
    const report = pocketValidator(colors);
    const indices = colors.flatMap((v,i) => colors.filter(c => c === v).length > 4 ? [i] : []);
    return { valid: report.valid, errors: report.errors.map(message => ({message, indices})) };
  }
  const dialog = document.createElement('dialog');
  dialog.className = 'cube-scan';
  dialog.style.setProperty('--scan-size', size);
  dialog.setAttribute('aria-labelledby', 'scan-title');
  dialog.innerHTML = `<header>
      <h2 id="scan-title">Сканирование ${size}×${size}</h2>
      <button type="button" class="scan-close" data-scan="close" aria-label="Закрыть">×</button>
    </header>
    <div class="scan-progress" aria-label="Снятые грани"></div>
    <section class="scan-live">
      <div class="scan-view">
        <video playsinline muted autoplay></video>
        <div class="scan-grid" aria-hidden="true">${'<span></span>'.repeat(area)}</div>
        <div class="scan-notice" hidden></div>
      </div>
      <div class="scan-instructions">
        <div class="scan-step"></div>
        <h3 class="scan-heading"></h3>
        <div class="scan-grip"></div>
        <div class="scan-motion" role="status" aria-live="polite"></div>
        <p>Совмести грань с сеткой и замри на секунду. Поворачивай куб целиком.</p>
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
  let finished = false, previousFrame = null;
  const dot = face => `<i style="--swatch:${palette[face]}" aria-hidden="true"></i>`;
  el('.scan-grid').style.width = (FRAME_FRACTION * 100) + '%';
  video.muted = true;

  function progress() {
    el('.scan-progress').innerHTML = ORDER.map(face => {
      const current = !review && target === face;
      const status = current ? 'снимается' : faces[face] ? 'готово' : 'в очереди';
      return `<span class="${current ? 'active' : ''}" aria-label="${label(face)}, ${status}">${pocket ? '' : dot(face)}${faces[face] && !current ? '✓' : FACE_NAMES[face]}</span>`;
    }).join('');
  }

  function reference(colors) {
    if (!colors) return '';
    return '<span class="scan-origin" aria-label="Передняя грань в исходном хвате">' +
      colors.slice(8,12).map(dot).join('') + '</span>';
  }

  function guide(face) {
    target = face;
    stable.reset();
    lastFrame = null;
    el('progress').value = 0;
    action('capture').disabled = true;
    action('back').hidden = !previousReview && !faces.some(Boolean);
    el('.scan-step').textContent = previousReview ? 'Повторный снимок' : `Грань ${faces.filter(Boolean).length + 1} из 6`;
    const top = previousReview ? netTop[face] : TOP[face];
    el('.scan-heading').innerHTML = pocket ? positions[face] + ' грань' : `${dot(face)}${names[face]} центр`;
    el('.scan-grip').innerHTML = pocket
      ? (face === 2 ? 'Запомни верх и переднюю грань.' : 'Сверху ' + above[top] + ' грань исходного хвата')
      : `Сверху ${dot(top)}${lower(top)} центр`;
    const motion = el('.scan-motion');
    let arrow = '◎', hint = pocket ? 'Начни с любой грани.' : 'Покажи зелёный центр камере.';
    if (previousReview) {
      hint = 'Верни исходный хват. ' + retakeSteps[face];
    } else if (face === 0) {
      arrow = '↓';
      hint = 'Наклони верх к камере на 90°. Синяя грань уйдёт вниз.';
      if (pocket) hint = 'Наклони верх к камере на 90°. Задняя грань уйдёт вниз.';
    } else if (face !== ORDER[0]) {
      arrow = '←';
      hint = 'Поверни куб влево на 90° по картинке. Покажи грань справа.';
    }
    motion.innerHTML = `<span aria-hidden="true">${arrow}</span><b>${hint}</b>`;
    // A picture of F, as seen at the start, anchors a centreless cube when
    // correcting a scan. Show it again after the last capture.
    if (pocket && previousReview) {
      motion.insertAdjacentHTML('beforeend',reference(previousReview?.colors));
    }
    el('.scan-feedback').textContent = 'Наведи сетку на грань.';
    for (const cell of el('.scan-grid').children) cell.style.removeProperty('--reading');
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
      lastFrame = readFrame(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data, size);
    } catch {
      unavailable('Не удалось прочитать кадр. Попробуй снова.');
      return;
    }
    // A 2×2 has no identifying centre. Never advance on an unchanged face.
    // Two genuinely identical patterns are still available via manual capture.
    const repeated = pocket && unchangedFace(lastFrame.samples, previousFrame);
    if (repeated) stable.reset();
    const result = repeated ? null : stable.feed(lastFrame, pocket ? undefined : target);
    el('progress').value = stable.frames.length;
    const { face, clean, ready, samples } = lastFrame;
    action('capture').disabled = samples.some(sample => sample.value < 24);
    el('.scan-grid').querySelectorAll('span').forEach((cell, index) => {
      cell.style.setProperty('--reading', palette[estimate(samples[index])]);
    });
    let text = 'Держи куб неподвижно…';
    if (!clean) text = 'Выровняй куб и проверь освещение.';
    else if (repeated) text = 'Поверни куб. Если рисунок совпал, нажми «Снять вручную».';
    else if (!pocket && face !== target) text = `Вижу ${lower(face)} центр. Нужен ${lower(target)}.`;
    else if (!ready) text = 'Заполни рамку гранью или сними вручную.';
    const feedback = el('.scan-feedback');
    if (feedback.textContent !== text) feedback.textContent = text;
    if (result) capture(result);
  }

  function capture(samples) {
    previousFrame = samples;
    faces[target] = previousReview ? samples : netFace(target, samples);
    lockedUntil = performance.now() + 550;
    const next = ORDER.find(face => !faces[face]);
    if (next !== undefined) {
      guide(next);
      el('.scan-feedback').textContent = 'Готово! Поверни куб к следующей грани.';
      return;
    }
    const measured = pocket ? classifyPocket(faces) : classify(faces);
    // Keep user corrections on all other faces when retaking a single side.
    if (previousReview) {
      for (let i = 0; i < 6 * area; i++) {
        if (Math.floor(i / area) === target) continue;
        measured.colors[i] = previousReview.colors[i];
        if (previousReview.uncertain.has(i)) measured.uncertain.add(i);
        else measured.uncertain.delete(i);
      }
    }
    showReview(pocket || previousReview ? { rotated: [], ...measured } : orientScan(measured.colors, measured.uncertain));
  }

  function showReview(result) {
    stopCamera();
    previousFrame = null;
    review = result;
    if (pocket) {
      el('.scan-help').innerHTML = reference(result.colors) + 'Верни куб в исходный хват перед решением. Для исправления выбери цвет и нажми на наклейку.';
    }
    previousReview = null;
    el('.scan-live').hidden = true;
    el('.scan-review').hidden = false;
    progress();
    el('.scan-faces').innerHTML = ORDER.map(face => `<div class="scan-side">
      <strong>${label(face)}</strong>
      <div class="scan-tiles">${Array.from({ length: area }, (_, i) =>
        `<button type="button" data-tile="${face * area + i}" ${i === 4 ? 'disabled' : ''}>${i === 4 ? FACE_NAMES[face] : ''}</button>`).join('')}</div>
      <div><button type="button" data-turn="${face}" aria-label="Повернуть грань ${FACE_NAMES[face]} по часовой стрелке">↻</button>
      <button type="button" data-retake="${face}" aria-label="Переснять грань ${FACE_NAMES[face]}">Переснять</button></div>
    </div>`).join('');
    el('.scan-paints').innerHTML = names.map((name, i) => `<button type="button" data-paint="${i}" aria-label="${name}">${dot(i)}<span></span></button>`).join('');
    refreshReview();
    dialog.scrollTop = 0;
  }

  function refreshReview() {
    const report = check(review.colors);
    const marked = new Set(report.errors.flatMap(error => error.indices || []));
    for (const tile of dialog.querySelectorAll('[data-tile]')) {
      const i = Number(tile.dataset.tile), color = review.colors[i];
      tile.style.setProperty('--swatch', palette[color]);
      tile.classList.toggle('check', marked.has(i) || review.uncertain.has(i));
      tile.setAttribute('aria-label', `${FACE_NAMES[Math.floor(i / area)]}${i % area + 1}, ${lower(color)}`);
    }
    for (const paint of dialog.querySelectorAll('[data-paint]')) {
      const color = Number(paint.dataset.paint);
      const count = review.colors.filter(c => c === color).length;
      paint.setAttribute('aria-pressed', String(color === selected));
      paint.querySelector('span').textContent = count + '/' + area;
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
      if (previous !== undefined) {
        faces[previous] = null; previousFrame = null; guide(previous);
        lockedUntil = performance.now() + 700;
        el('.scan-motion b').textContent = 'Покажи эту грань ещё раз в том же положении.';
        el('.scan-motion span').textContent = '◎';
      }
      return;
    }
    if (scan === 'capture' && lastFrame) {
      if (!pocket && lastFrame.face !== target && !window.confirm(`Центр похож на ${lower(lastFrame.face)}. Сохранить эту грань как ${lower(target)} центр?`)) return;
      return capture(lastFrame.samples);
    }
    if (!review) return;
    if (scan === 'solve' || scan === 'edit') {
      if (scan === 'solve' && !check(review.colors).valid) return;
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
      const start = Number(turn) * area;
      const flags = Array.from({ length: area }, (_, i) => review.uncertain.has(start + i));
      review.colors.splice(start, area, ...rotateFace(review.colors.slice(start, start + area)));
      rotateFace(flags).forEach((flag, i) => flag ? review.uncertain.add(start + i) : review.uncertain.delete(start + i));
    }
    if (tile !== undefined || turn !== undefined) {
      review.rotated = []; review.ambiguous = false;
      if (pocket) el('.scan-help .scan-origin').outerHTML = reference(review.colors);
    }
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
