/**
 * Temporary collapsible controller for tuning the overhead light source emission position & angle.
 * Self-contained so it can be removed cleanly once lighting direction is locked.
 */
export function mountTempLightControls({
  getLightConfig,
  setLightConfig,
  resetLightConfig,
  getShroudEnabled,
  setShroudEnabled,
  getCreviceEnabled,
  setCreviceEnabled,
  getSilkEnabled,
  setSilkEnabled,
  getPixelScale,
  setPixelScale,
  getShadingMode,
  setShadingMode,
  onOpenWorkbench
}) {
  const host = document.createElement('aside');
  host.className = 'temp-light-ctrl';
  host.setAttribute('aria-label', '临时光源控制器');

  const moodSpecs = [
    { key: 'dawn', label: '清晨' },
    { key: 'noon', label: '正午清光' },
    { key: 'dusk', label: '黄昏暖金' },
    { key: 'moon', label: '月光' }
  ];

  const pixelScales = [
    { scale: 3, label: '粗 3×' },
    { scale: 2, label: '实机 2×' },
    { scale: 1, label: '原生 1×' }
  ];

  const shadingModes = [
    { mode: 'cel', label: '4阶像素' },
    { mode: 'soft', label: '柔阶微光' },
    { mode: 'hdr', label: '丝滑HDR' }
  ];

  const controlsSpec = [
    { key: 'x', label: '位置 X（左右）', min: -3.0, max: 3.0, step: 0.05, unit: '' },
    { key: 'y', label: '位置 Y（高度）', min: 3.5, max: 10.5, step: 0.1, unit: '' },
    { key: 'z', label: '位置 Z（前后）', min: -3.0, max: 2.5, step: 0.05, unit: '' },
    { key: 'tiltXDeg', label: '左右倾角', min: -38, max: 38, step: 0.5, unit: '°' },
    { key: 'tiltZDeg', label: '前后倾角', min: -38, max: 38, step: 0.5, unit: '°' },
    { key: 'beamWidth', label: '光束瘦束 / 粗细', min: 0.3, max: 2.0, step: 0.05, unit: '×' },
    { key: 'beamSpread', label: '向下发散度', min: 0.0, max: 2.2, step: 0.05, unit: '×' },
    { key: 'stageBounce', label: '舞台漫反射（主舞台）', min: 0.0, max: 2.2, step: 0.05, unit: '×' }
  ];

  host.innerHTML = `
    <div class="tlc-head">
      <span class="tlc-title">光源调试（临时）</span>
      <div class="tlc-head-actions">
        ${typeof onOpenWorkbench === 'function' ? '<button type="button" class="tlc-btn" data-action="workbench">工作台</button>' : ''}
        <button type="button" class="tlc-btn" data-action="reset">重置</button>
        <button type="button" class="tlc-btn" data-action="toggle" aria-expanded="true">收起</button>
      </div>
    </div>
    <div class="tlc-body">
      <div class="tlc-moods" role="group" aria-label="自然光色温预设">
        ${moodSpecs
          .map((m) => `<button type="button" class="tlc-btn tlc-mood-btn" data-mood="${m.key}">${m.label}</button>`)
          .join('')}
      </div>
      ${typeof setPixelScale === 'function'
        ? `<div class="tlc-moods" style="grid-template-columns: repeat(3, minmax(0, 1fr));" role="group" aria-label="像素精度档位">
            ${pixelScales
              .map((p) => `<button type="button" class="tlc-btn" data-pixel="${p.scale}">${p.label}</button>`)
              .join('')}
          </div>`
        : ''}
      ${typeof setShadingMode === 'function'
        ? `<div class="tlc-moods" style="grid-template-columns: repeat(3, minmax(0, 1fr));" role="group" aria-label="光照色阶模式">
            ${shadingModes
              .map((s) => `<button type="button" class="tlc-btn" data-shading="${s.mode}">${s.label}</button>`)
              .join('')}
          </div>`
        : ''}
      ${typeof setShroudEnabled === 'function'
        ? `<button type="button" class="tlc-btn tlc-shroud-btn" data-action="shroud"></button>`
        : ''}
      ${typeof setCreviceEnabled === 'function'
        ? `<button type="button" class="tlc-btn tlc-shroud-btn" data-action="crevice"></button>`
        : ''}
      ${typeof setSilkEnabled === 'function'
        ? `<button type="button" class="tlc-btn tlc-shroud-btn" data-action="silk"></button>`
        : ''}
      ${controlsSpec
        .map(
          (c) => `
        <label class="tlc-row">
          <span class="tlc-label">
            <span>${c.label}</span>
            <output data-out="${c.key}"></output>
          </span>
          <input
            type="range"
            data-key="${c.key}"
            min="${c.min}"
            max="${c.max}"
            step="${c.step}"
          />
        </label>`
        )
        .join('')}
      <div class="tlc-footer">
        <code class="tlc-readout" data-readout></code>
        <button type="button" class="tlc-btn tlc-copy" data-action="copy">复制参数</button>
      </div>
    </div>
  `;

  document.body.appendChild(host);

  const bodyEl = host.querySelector('.tlc-body');
  const toggleBtn = host.querySelector('[data-action="toggle"]');
  const resetBtn = host.querySelector('[data-action="reset"]');
  const copyBtn = host.querySelector('[data-action="copy"]');
  const workbenchBtn = host.querySelector('[data-action="workbench"]');
  workbenchBtn?.addEventListener('click', () => onOpenWorkbench?.());
  const readoutEl = host.querySelector('[data-readout]');
  const moodBtns = Array.from(host.querySelectorAll('[data-mood]'));
  const pixelBtns = Array.from(host.querySelectorAll('[data-pixel]'));
  const shadingBtns = Array.from(host.querySelectorAll('[data-shading]'));
  const shroudBtn = host.querySelector('[data-action="shroud"]');

  function syncPixelBtns() {
    if (!pixelBtns.length || typeof getPixelScale !== 'function') return;
    const current = getPixelScale();
    for (const btn of pixelBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.pixel) === current);
    }
  }
  for (const btn of pixelBtns) {
    btn.addEventListener('click', () => {
      setPixelScale?.(Number(btn.dataset.pixel));
      syncPixelBtns();
    });
  }
  syncPixelBtns();

  function syncShadingBtns() {
    if (!shadingBtns.length || typeof getShadingMode !== 'function') return;
    const current = getShadingMode();
    for (const btn of shadingBtns) {
      btn.classList.toggle('is-active', btn.dataset.shading === current);
    }
  }
  for (const btn of shadingBtns) {
    btn.addEventListener('click', () => {
      setShadingMode?.(btn.dataset.shading);
      syncShadingBtns();
    });
  }
  syncShadingBtns();

  function syncShroudBtn() {
    if (!shroudBtn) return;
    const on = Boolean(getShroudEnabled?.());
    shroudBtn.textContent = on ? '暗部包裹：开（点击对比）' : '暗部包裹：关（点击对比）';
    shroudBtn.classList.toggle('is-active', on);
  }
  shroudBtn?.addEventListener('click', () => {
    setShroudEnabled(!getShroudEnabled());
    syncShroudBtn();
  });
  syncShroudBtn();

  const creviceBtn = host.querySelector('[data-action="crevice"]');
  function syncCreviceBtn() {
    if (!creviceBtn) return;
    const on = Boolean(getCreviceEnabled?.());
    creviceBtn.textContent = on ? '顶部暗穹：开（点击对比）' : '顶部暗穹：关（点击对比）';
    creviceBtn.classList.toggle('is-active', on);
  }
  creviceBtn?.addEventListener('click', () => {
    setCreviceEnabled(!getCreviceEnabled());
    syncCreviceBtn();
  });
  syncCreviceBtn();

  const silkBtn = host.querySelector('[data-action="silk"]');
  function syncSilkBtn() {
    if (!silkBtn) return;
    const on = Boolean(getSilkEnabled?.());
    silkBtn.textContent = on ? '光内蛛丝：开（点击对比）' : '光内蛛丝：关（点击对比）';
    silkBtn.classList.toggle('is-active', on);
  }
  silkBtn?.addEventListener('click', () => {
    setSilkEnabled(!getSilkEnabled());
    syncSilkBtn();
  });
  syncSilkBtn();

  const inputs = new Map();
  const outputs = new Map();
  for (const spec of controlsSpec) {
    inputs.set(spec.key, host.querySelector(`input[data-key="${spec.key}"]`));
    outputs.set(spec.key, host.querySelector(`output[data-out="${spec.key}"]`));
  }

  function formatVal(val, unit) {
    const decimals = unit === '°' ? 1 : 2;
    const fixed = Math.abs(val) < 0.005 ? (0).toFixed(decimals) : val.toFixed(decimals);
    return `${fixed}${unit}`;
  }

  function syncUI(cfg) {
    for (const btn of moodBtns) {
      btn.classList.toggle('is-active', btn.dataset.mood === cfg.mood);
    }
    for (const spec of controlsSpec) {
      const v = cfg[spec.key];
      const input = inputs.get(spec.key);
      const out = outputs.get(spec.key);
      if (input) input.value = String(v);
      if (out) out.textContent = formatVal(v, spec.unit);
    }
    if (readoutEl) {
      readoutEl.textContent =
        `mood(${cfg.mood}) · pos(${cfg.x.toFixed(2)}, ${cfg.y.toFixed(2)}, ${cfg.z.toFixed(2)}) · ` +
        `angle(${cfg.tiltXDeg.toFixed(1)}°, ${cfg.tiltZDeg.toFixed(1)}°) · ` +
        `beam(${cfg.beamWidth.toFixed(2)}×, spread ${cfg.beamSpread.toFixed(2)}×) · ` +
        `bounce(${cfg.stageBounce.toFixed(2)}×)`;
    }
  }

  for (const btn of moodBtns) {
    btn.addEventListener('click', () => {
      syncUI(setLightConfig({ mood: btn.dataset.mood }));
    });
  }

  for (const spec of controlsSpec) {
    const input = inputs.get(spec.key);
    input?.addEventListener('input', () => {
      const next = setLightConfig({ [spec.key]: parseFloat(input.value) });
      syncUI(next);
    });
  }

  resetBtn?.addEventListener('click', () => {
    syncUI(resetLightConfig());
    syncPixelBtns();
    syncShadingBtns();
  });

  let collapsed = false;
  toggleBtn?.addEventListener('click', () => {
    collapsed = !collapsed;
    host.classList.toggle('is-collapsed', collapsed);
    bodyEl.hidden = collapsed;
    toggleBtn.textContent = collapsed ? '展开' : '收起';
    toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  let copyTimer = 0;
  copyBtn?.addEventListener('click', async () => {
    const text = readoutEl?.textContent || '';
    try {
      await navigator.clipboard.writeText(text);
      copyBtn.textContent = '已复制';
    } catch {
      copyBtn.textContent = '请手动复制';
    }
    clearTimeout(copyTimer);
    copyTimer = window.setTimeout(() => {
      copyBtn.textContent = '复制参数';
    }, 1400);
  });

  syncUI(getLightConfig());

  return {
    dispose() {
      clearTimeout(copyTimer);
      host.remove();
    }
  };
}
