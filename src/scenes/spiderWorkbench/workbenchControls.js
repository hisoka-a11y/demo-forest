import { WORKBENCH_MOODS, CAMERA_PRESETS, PROTAGONIST_POSES } from './buildSpiderWorkbenchScene.js';

/**
 * Collapsible studio controller owned privately by the Spider Workbench scene.
 * Auto-disposed when switching back to gameplay scenes via `SceneManager`.
 */
export function mountWorkbenchControls({ scene, switchScene }) {
  const host = document.createElement('aside');
  host.className = 'temp-light-ctrl';
  host.setAttribute('aria-label', '跳蛛工作台控制器');

  const moodEntries = Object.entries(WORKBENCH_MOODS);
  const presetEntries = Object.entries(CAMERA_PRESETS);
  const poseEntries = Object.entries(PROTAGONIST_POSES);
  const pixelScales = [
    { scale: 3, label: '实机 3×' },
    { scale: 2, label: '细 2×' },
    { scale: 1, label: '原生 1×' }
  ];

  host.innerHTML = `
    <div class="tlc-head">
      <span class="tlc-title">跳蛛工作台</span>
      <div class="tlc-head-actions">
        ${typeof switchScene === 'function'
          ? '<button type="button" class="tlc-btn" data-action="to-hollow">回树洞</button>'
          : ''}
        <button type="button" class="tlc-btn" data-action="toggle" aria-expanded="true">收起</button>
      </div>
    </div>
    <div class="tlc-body">
      <div class="tlc-label"><span>视角机位（拖拽 360° / 滚轮缩放）</span></div>
      <div class="tlc-moods" role="group" aria-label="相机机位预设">
        ${presetEntries
          .map(([key, spec]) => `<button type="button" class="tlc-btn" data-preset="${key}">${spec.label}</button>`)
          .join('')}
      </div>

      <div class="tlc-label"><span>光影环境对照</span></div>
      <div class="tlc-moods" role="group" aria-label="工作台光影预设">
        ${moodEntries
          .map(([key, spec]) => `<button type="button" class="tlc-btn tlc-mood-btn" data-mood="${key}">${spec.label}</button>`)
          .join('')}
      </div>

      <div class="tlc-label"><span>动作姿态预览</span></div>
      <div class="tlc-moods" role="group" aria-label="跳蛛姿态预设">
        ${poseEntries
          .map(([key, spec]) => `<button type="button" class="tlc-btn" data-pose="${key}">${spec.label}</button>`)
          .join('')}
      </div>

      <div class="tlc-label"><span>像素精度模式</span></div>
      <div class="tlc-moods" style="grid-template-columns: repeat(3, minmax(0, 1fr));" role="group" aria-label="像素缩放档位">
        ${pixelScales
          .map((p) => `<button type="button" class="tlc-btn" data-pixel="${p.scale}">${p.label}</button>`)
          .join('')}
      </div>

      <div class="tlc-moods">
        <button type="button" class="tlc-btn" data-action="spin"></button>
        <button type="button" class="tlc-btn" data-action="guides"></button>
      </div>

      <div class="tlc-footer">
        <code class="tlc-readout" data-status></code>
      </div>
    </div>
  `;

  document.body.appendChild(host);

  const bodyEl = host.querySelector('.tlc-body');
  const toggleBtn = host.querySelector('[data-action="toggle"]');
  const toHollowBtn = host.querySelector('[data-action="to-hollow"]');
  const spinBtn = host.querySelector('[data-action="spin"]');
  const guidesBtn = host.querySelector('[data-action="guides"]');
  const statusEl = host.querySelector('[data-status]');
  const presetBtns = Array.from(host.querySelectorAll('[data-preset]'));
  const moodBtns = Array.from(host.querySelectorAll('[data-mood]'));
  const poseBtns = Array.from(host.querySelectorAll('[data-pose]'));
  const pixelBtns = Array.from(host.querySelectorAll('[data-pixel]'));

  function syncUI() {
    const s = scene.getState();
    for (const btn of presetBtns) {
      btn.classList.toggle('is-active', btn.dataset.preset === s.preset);
    }
    for (const btn of moodBtns) {
      btn.classList.toggle('is-active', btn.dataset.mood === s.mood);
    }
    for (const btn of poseBtns) {
      btn.classList.toggle('is-active', btn.dataset.pose === s.pose);
    }
    for (const btn of pixelBtns) {
      btn.classList.toggle('is-active', Number(btn.dataset.pixel) === s.pixelScale);
    }
    if (spinBtn) {
      spinBtn.textContent = s.autoSpin ? '缓转：开' : '缓转：关';
      spinBtn.classList.toggle('is-active', s.autoSpin);
    }
    if (guidesBtn) {
      guidesBtn.textContent = s.showGuides ? '刻度：开' : '刻度：关';
      guidesBtn.classList.toggle('is-active', s.showGuides);
    }
    if (statusEl) {
      statusEl.textContent = s.hasSpiderModel
        ? `6L 灰棕翡翠螯 · 像素 ${s.pixelScale}× · 双击回正`
        : `空转盘就绪（y=0 · 箭头朝 +Z 正面）· 待接入跳蛛模型`;
    }
  }

  for (const btn of presetBtns) {
    btn.addEventListener('click', () => {
      scene.setCameraPreset(btn.dataset.preset);
      syncUI();
    });
  }

  for (const btn of moodBtns) {
    btn.addEventListener('click', () => {
      scene.setMood(btn.dataset.mood);
      syncUI();
    });
  }

  for (const btn of poseBtns) {
    btn.addEventListener('click', () => {
      scene.setPose?.(btn.dataset.pose);
      syncUI();
    });
  }

  for (const btn of pixelBtns) {
    btn.addEventListener('click', () => {
      scene.setPixelScale(Number(btn.dataset.pixel));
      syncUI();
    });
  }

  spinBtn?.addEventListener('click', () => {
    scene.setAutoSpin(!scene.getState().autoSpin);
    syncUI();
  });

  guidesBtn?.addEventListener('click', () => {
    scene.setShowGuides(!scene.getState().showGuides);
    syncUI();
  });

  toHollowBtn?.addEventListener('click', () => {
    switchScene?.('tree-hollow');
  });

  let collapsed = false;
  toggleBtn?.addEventListener('click', () => {
    collapsed = !collapsed;
    host.classList.toggle('is-collapsed', collapsed);
    bodyEl.hidden = collapsed;
    toggleBtn.textContent = collapsed ? '展开' : '收起';
    toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  });

  syncUI();

  return {
    syncUI,
    dispose() {
      host.remove();
    }
  };
}
