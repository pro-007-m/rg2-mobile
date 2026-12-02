/* Settings presentation only. The Android bridge owns every update decision. */
const PHASES = new Set(['idle','checking','current','available','downloading','ready','permission','verifying','installer','error']);
const ACTIONS = new Set(['check','download','install','cancel']);

export function mountAndroidUpdate({document, window, post}) {
  let state = null;
  const element = name => document.getElementById(`android-update-${name}`);

  function render() {
    const controls = element('controls');
    if (!controls || !state) return;
    controls.hidden = !state.enabled;
    element('store').hidden = state.enabled;
    if (!state.enabled) return;

    const {phase, retry, version} = state;
    element('check').hidden = !['idle','current','error'].includes(phase);
    element('download').hidden = !(phase === 'available' || phase === 'error' && retry === 'download');
    element('install').hidden = !(phase === 'ready' || phase === 'permission');
    element('cancel').hidden = !(phase === 'checking' || phase === 'downloading');
    element('download').textContent = version ? `Скачать APK ${version}` : 'Скачать APK';

    const progress = element('progress');
    progress.hidden = phase !== 'downloading';
    progress.value = Number.isFinite(state.progress) ? Math.min(100, Math.max(state.progress, 0)) : 0;
    const status = element('status');
    // Let the progress element announce byte changes without repeating the status line.
    if (status.textContent !== state.message) status.textContent = state.message;
    status.dataset.phase = phase;
  }

  function receive(event) {
    const detail = event.detail;
    if (!detail || typeof detail.enabled !== 'boolean' || !PHASES.has(detail.phase) || typeof detail.message !== 'string') return;
    state = detail;
    render();
  }

  function click(event) {
    const button = event.target.closest?.('button[id^="android-update-"]');
    if (!button || button.hidden || !state?.enabled) return;
    const action = button.id.slice('android-update-'.length);
    if (ACTIONS.has(action)) post(`update-${action}`);
  }

  function navigate() {
    render();
    if (element('controls')) post('update-status');
  }

  window.addEventListener('twistforge:update', receive);
  document.addEventListener('rg2:navigation', navigate);
  document.addEventListener('click', click);
  navigate();
}
