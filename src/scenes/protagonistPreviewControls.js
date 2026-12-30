import { PROTAGONIST_POSES } from '../entities/protagonist/index.js';

/**
 * Self-contained collapsible dev pill owned by ProtagonistStageHost (zero coupling with scene UI).
 * Starts collapsed in the bottom-left corner so the portrait diorama remains unobstructed.
 */
export function mountProtagonistPreviewControls(hostApi) {
  const host = document.createElement('aside');
  host.className = 'protagonist-preview-ctrl is-collapsed';
  host.setAttribute('aria-label', '主角实景预览控制');

  const poseEntries = Object.entries(PROTAGONIST_POSES);
  const sliders = [
    { key: 'scale', label: '体型比例', min: 0.35, max: 1.6, step: 0.02, unit: '×' },
    { key: 'x', label: '站位 X', min: -1.1, max: 1.1, step: 0.02, unit: '' },
    { key: 'z', label: '站位 Z', min: -0.9, max: 1.0, step: 0.02, unit: '' },
    { key: 'yaw', label: '朝向角', min: -180, max: 180, step: 2, unit: '°' }
  ];

  host.innerHTML = `
    <div class="tlc-head">
      <span class="tlc-title">主角动作 / 体型</span>
      <div class="tlc-head-actions">
        <button type="button" class="tlc-btn" data-action="vis"></button>
        <button type="button" class="tlc-btn" data-action="toggle" aria-expanded="false">展开</button>
      </div>
    </div>
    <div class="tlc-body" hidden>
      <div class="tlc-moods" role="group" aria-label="主角动作">
        ${poseEntries
          .map(([key, spec]) => `<button type="button" class="tlc-btn" data-pose="${key}">${spec.label}</button>`)
          .join('')}
      </div>
      ${sliders
        .map(
          (s) => `
        <label class="tlc-row">
          <span class="tlc-label">
            <span>${s.label}</span>
            <output data-out="${s.key}"></output>
          </span>
          <input type="range" data-key="${s.key}" min="${s.min}" max="${s.max}" step="${s.step}" />
        </label>`
        )
        .join('')}
      <div class="tlc-footer">
        <code class="tlc-readout" data-readout></code>
        <div class="tlc-head-actions" style="justify-content:flex-end;">
          <button type="button" class="tlc-btn" data-action="reset">重置</button>
          <button type="button" class="tlc-btn" data-action="copy">复制参数</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(host);

  const bodyEl = host.querySelector('.tlc-body');
  const toggleBtn = host.querySelector('[data-action="toggle"]');
  const visBtn = host.querySelector('[data-action="vis"]');
  const resetBtn = host.querySelector('[data-action="reset"]');
  const copyBtn = host.querySelector('[data-action="copy"]');
  const readoutEl = host.querySelector('[data-readout]');
  const poseBtns = Array.from(host.querySelectorAll('[data-pose]'));

  const inputs = new Map();
  const outputs = new Map();
  for (const s of sliders) {
    inputs.set(s.key, host.querySelector(`input[data-key="${s.key}"]`));
    outputs.set(s.key, host.querySelector(`output[data-out="${s.key}"]`));
  }

  function radToDeg(r) {
    return (r * 180) / Math.PI;
  }

  function degToRad(d) {
    return (d * Math.PI) / 180;
  }

  function syncUI() {
    const vis = hostApi.getVisible();
    visBtn.textContent = vis ? '隐藏' : '显示';
    visBtn.classList.toggle('is-active', vis);

    const activePose = hostApi.getPose();
    for (const btn of poseBtns) {
      btn.classList.toggle('is-active', btn.dataset.pose === activePose);
    }

    const p = hostApi.getPlacement();
    const displayVals = {
      scale: p.scale,
      x: p.x,
      z: p.z,
      yaw: radToDeg(p.yaw)
    };
    for (const s of sliders) {
      const val = displayVals[s.key];
      const input = inputs.get(s.key);
      const out = outputs.get(s.key);
      if (input) input.value = String(val);
      if (out) out.textContent = s.unit === '°' ? `${Math.round(val)}°` : `${val.toFixed(2)}${s.unit}`;
    }

    if (readoutEl) {
      readoutEl.textContent =
        `instar(${hostApi.getInstar()}) · pos(${p.x.toFixed(2)}, ${p.z.toFixed(2)}) · ` +
        `yaw(${p.yaw.toFixed(2)}) · scale(${p.scale.toFixed(2)}×)`;
    }
  }

  visBtn.addEventListener('click', () => {
    hostApi.setVisible(!hostApi.getVisible());
    syncUI();
  });

  for (const btn of poseBtns) {
    btn.addEventListener('click', () => {
      hostApi.setPose(btn.dataset.pose);
      syncUI();
    });
  }

  for (const s of sliders) {
    const input = inputs.get(s.key);
    input?.addEventListener('input', () => {
      const raw = parseFloat(input.value);
      const next = s.key === 'yaw' ? { yaw: degToRad(raw) } : { [s.key]: raw };
      hostApi.setPlacement(next);
      syncUI();
    });
  }

  resetBtn.addEventListener('click', () => {
    hostApi.resetPlacement();
    hostApi.setPose('idle');
    syncUI();
  });

  let collapsed = true;
  toggleBtn.addEventListener('click', () => {
    collapsed = !collapsed;
    host.classList.toggle('is-collapsed', collapsed);
    bodyEl.hidden = collapsed;
    toggleBtn.textContent = collapsed ? '展开' : '收起';
    toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  let copyTimer = 0;
  copyBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(readoutEl?.textContent || '');
      copyBtn.textContent = '已复制';
    } catch {
      copyBtn.textContent = '请手动复制';
    }
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyBtn.textContent = '复制参数';
    }, 1400);
  });

  syncUI();

  return {
    dispose() {
      clearTimeout(copyTimer);
      host.remove();
    }
  };
}
