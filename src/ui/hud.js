import { QUALITY_TIERS } from '../state/settings.js';
import { renderSpeciesIcons } from './speciesIcons.js';

const QUALITY_HINTS = {
  ultra: '极致 · 美术基线',
  balanced: '均衡 · 中档减负',
  smooth: '流畅 · 移动省电'
};

/**
 * Pure DOM <-> state/callback adapter for the HD-2D pixel-art forest HUD and drawer.
 * Reads DOM inputs and writes to the settings store or invokes callbacks;
 * never mutates WebGL pipelines or shader uniforms directly.
 */
export function bindForestHud({
  settings,
  onSelectPreset,
  onSelectTimePreset,
  onToggleSound,
  onReset,
  onLucasVariant,
  onLucasAction,
  onEcologyReset
}) {
  const presetBtns = document.querySelectorAll('.camera-presets .px-btn');
  const lucasFocusBtn = document.querySelector('.lucas-focus-btn');
  const timeBtns = document.querySelectorAll('.time-presets .time-btn');
  const opticsPanel = document.getElementById('optics-panel');
  const btnOptics = document.getElementById('btn-optics');
  const btnCloseOptics = document.getElementById('btn-close-optics');
  const btnPhoto = document.getElementById('btn-photo');
  const btnRestoreHud = document.getElementById('btn-restore-hud');
  const btnReset = document.getElementById('btn-reset');
  const btnSound = document.getElementById('btn-sound');

  const qualityBtns = document.querySelectorAll('#quality-tiers .chip-btn');
  const valQuality = document.getElementById('val-quality');

  const ctrlPixel = document.getElementById('ctrl-pixel');
  const valPixel = document.getElementById('val-pixel');
  const ctrlDof = document.getElementById('ctrl-dof');
  const valDof = document.getElementById('val-dof');
  const ctrlBeams = document.getElementById('ctrl-beams');
  const valBeams = document.getElementById('val-beams');
  const ctrlBloom = document.getElementById('ctrl-bloom');
  const valBloom = document.getElementById('val-bloom');
  const ctrlWind = document.getElementById('ctrl-wind');
  const valWind = document.getElementById('val-wind');
  const ctrlTimeFlow = document.getElementById('ctrl-timeflow');
  const ctrlTimeSpeed = document.getElementById('ctrl-timespeed');
  const valTimeSpeed = document.getElementById('val-timespeed');
  const valClock = document.getElementById('val-clock');
  const rowTimeSpeed = document.getElementById('row-timespeed');
  const ctrlBgm = document.getElementById('ctrl-bgm');
  const valBgm = document.getElementById('val-bgm');
  const rowBgm = document.getElementById('row-bgm');
  const ctrlAmbience = document.getElementById('ctrl-ambience');
  const valAmbience = document.getElementById('val-ambience');
  const rowAmbience = document.getElementById('row-ambience');
  const lucasVariantBtns = document.querySelectorAll('#lucas-variants .chip-btn');
  const lucasActionBtns = document.querySelectorAll('#lucas-actions .chip-btn');

  const btnJournal = document.getElementById('btn-journal');
  const journalPanel = document.getElementById('journal-panel');
  const btnCloseJournal = document.getElementById('btn-close-journal');
  const btnEcoNight = document.getElementById('btn-eco-night');
  const btnEcoReset = document.getElementById('btn-eco-reset');
  const valEcoTotal = document.getElementById('val-eco-total');
  const valEcoDew = document.getElementById('val-eco-dew');
  const valEcoBeetle = document.getElementById('val-eco-beetle');
  const valEcoMoth = document.getElementById('val-eco-moth');
  const rowEcoDew = document.getElementById('journal-row-dew');
  const rowEcoBeetle = document.getElementById('journal-row-beetle');
  const rowEcoMoth = document.getElementById('journal-row-moth');
  const ecoToast = document.getElementById('eco-toast');

  let hasDiscoveredLucas = false;
  let toastTimer = null;

  function toggleOptics(forceState) {
    const shouldOpen = forceState !== undefined ? forceState : opticsPanel.classList.contains('hidden');
    opticsPanel.classList.toggle('hidden', !shouldOpen);
    btnOptics.classList.toggle('active', shouldOpen);
    btnOptics.setAttribute('aria-expanded', String(shouldOpen));
    if (!shouldOpen && document.activeElement && opticsPanel.contains(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function markLucasDiscovered() {
    if (hasDiscoveredLucas) return;
    hasDiscoveredLucas = true;
    lucasFocusBtn?.classList.remove('is-attention');
  }

  function setActivePreset(key) {
    presetBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === key);
    });
    if (key === 'lucas' || key === 'portrait') markLucasDiscovered();
  }

  function setActiveTime(key) {
    timeBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.time === key);
    });
  }

  function setClockText(text) {
    valClock.textContent = text;
  }

  function setSoundOn(isOn) {
    btnSound.classList.toggle('active', isOn);
    btnSound.setAttribute('aria-pressed', String(isOn));
    rowBgm.classList.toggle('is-dimmed', !isOn);
    rowAmbience.classList.toggle('is-dimmed', !isOn);
  }

  function setActiveLucasVariant(variantId) {
    lucasVariantBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.variant === variantId);
    });
  }

  function setActiveLucasAction(actionId) {
    lucasActionBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.action === actionId);
    });
  }

  function toggleJournal(forceState) {
    if (!journalPanel || !btnJournal) return;
    const shouldOpen = forceState !== undefined ? forceState : journalPanel.classList.contains('hidden');
    journalPanel.classList.toggle('hidden', !shouldOpen);
    btnJournal.classList.toggle('active', shouldOpen);
    btnJournal.setAttribute('aria-expanded', String(shouldOpen));
    if (shouldOpen) toggleOptics(false);
  }

  function updateEcologyProgress(progress) {
    if (!progress) return;
    const { counts, totals, collectedTotal, grandTotal, allComplete } = progress;
    if (valEcoTotal) valEcoTotal.textContent = allComplete ? `${collectedTotal}/${grandTotal} ★` : `${collectedTotal}/${grandTotal}`;
    if (btnJournal) btnJournal.classList.toggle('is-complete', allComplete);

    if (valEcoDew) valEcoDew.textContent = `${counts.dew}/${totals.dew}`;
    if (valEcoBeetle) valEcoBeetle.textContent = `${counts.beetle}/${totals.beetle}`;
    if (valEcoMoth) valEcoMoth.textContent = `${counts.moth}/${totals.moth}`;

    rowEcoDew?.classList.toggle('is-done', counts.dew >= totals.dew);
    rowEcoBeetle?.classList.toggle('is-done', counts.beetle >= totals.beetle);
    rowEcoMoth?.classList.toggle('is-done', counts.moth >= totals.moth);
  }

  function showEcologyToast(text, { celebrate = false, duration = 2400 } = {}) {
    if (!ecoToast) return;
    if (toastTimer !== null) clearTimeout(toastTimer);
    ecoToast.textContent = text;
    ecoToast.classList.toggle('is-celebrate', celebrate);
    ecoToast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      toastTimer = null;
      ecoToast.classList.remove('is-visible');
    }, duration);
  }

  function toggleHudHidden(force) {
    const nextHidden = force === undefined ? !document.body.classList.contains('hud-hidden') : Boolean(force);
    document.body.classList.toggle('hud-hidden', nextHidden);
    btnPhoto?.classList.toggle('active', nextHidden);
    btnPhoto?.setAttribute('aria-pressed', String(nextHidden));
    if (nextHidden) {
      toggleOptics(false);
      toggleJournal(false);
    }
  }

  // --- Sync DOM controls whenever settings store changes ---
  function syncQuality(tierKey) {
    const validKey = QUALITY_TIERS[tierKey] ? tierKey : 'ultra';
    qualityBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.quality === validKey);
    });
    if (valQuality) valQuality.textContent = QUALITY_HINTS[validKey] || validKey;
  }
  function syncPixel(v) {
    ctrlPixel.value = String(v);
    valPixel.textContent = `${v} px`;
  }
  function syncDof(v) {
    ctrlDof.value = String(v);
    valDof.textContent = `${v}%`;
  }
  function syncBeams(v) {
    ctrlBeams.value = String(v);
    valBeams.textContent = `${v}%`;
  }
  function syncBloom(v) {
    ctrlBloom.value = String(v);
    valBloom.textContent = `${v}%`;
  }
  function syncWind(v) {
    ctrlWind.value = String(v);
    valWind.textContent = `${v}%`;
  }
  function syncTimeFlow(enabled) {
    ctrlTimeFlow.checked = Boolean(enabled);
    rowTimeSpeed.classList.toggle('is-dimmed', !enabled);
  }
  function syncTimeSpeed(v) {
    ctrlTimeSpeed.value = String(v);
    valTimeSpeed.textContent = `${Number(v).toFixed(1)}×`;
  }
  function syncBgm(v) {
    ctrlBgm.value = String(v);
    valBgm.textContent = `${v}%`;
  }
  function syncAmbience(v) {
    ctrlAmbience.value = String(v);
    valAmbience.textContent = `${v}%`;
  }

  settings.subscribe('qualityTier', syncQuality);
  settings.subscribe('pixelScale', syncPixel);
  settings.subscribe('dofPercent', syncDof);
  settings.subscribe('beamsPercent', syncBeams);
  settings.subscribe('bloomPercent', syncBloom);
  settings.subscribe('windPercent', syncWind);
  settings.subscribe('timeFlow', syncTimeFlow);
  settings.subscribe('timeSpeed', syncTimeSpeed);
  settings.subscribe('bgmPercent', syncBgm);
  settings.subscribe('ambiencePercent', syncAmbience);

  // Draw crisp procedural 16x16 pixel-art Field Guide species icons
  renderSpeciesIcons();

  // Hydrate initial slider labels from settings store
  syncQuality(settings.get('qualityTier'));
  syncPixel(settings.get('pixelScale'));
  syncDof(settings.get('dofPercent'));
  syncBeams(settings.get('beamsPercent'));
  syncBloom(settings.get('bloomPercent'));
  syncWind(settings.get('windPercent'));
  syncTimeFlow(settings.get('timeFlow'));
  syncTimeSpeed(settings.get('timeSpeed'));
  syncBgm(settings.get('bgmPercent'));
  syncAmbience(settings.get('ambiencePercent'));

  // Blur HUD buttons after click so Space/WASD always route to the canvas instead of re-triggering focused controls.
  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectPreset(btn.dataset.preset);
      btn.blur();
    });
  });
  timeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectTimePreset(btn.dataset.time);
      btn.blur();
    });
  });

  btnOptics.addEventListener('click', () => {
    toggleOptics();
    btnOptics.blur();
  });
  btnCloseOptics.addEventListener('click', () => {
    toggleOptics(false);
    btnCloseOptics.blur();
  });
  btnPhoto?.addEventListener('click', () => {
    toggleHudHidden();
    btnPhoto.blur();
  });
  btnRestoreHud?.addEventListener('click', () => {
    toggleHudHidden(false);
    btnRestoreHud.blur();
  });
  btnSound.addEventListener('click', () => {
    onToggleSound();
    btnSound.blur();
  });
  btnReset.addEventListener('click', () => {
    onReset();
    btnReset.blur();
  });

  // Light-dismiss drawers on Escape or pointer down outside drawer/trigger
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape') {
      if (!opticsPanel.classList.contains('hidden')) toggleOptics(false);
      if (journalPanel && !journalPanel.classList.contains('hidden')) toggleJournal(false);
    }
  });
  document.addEventListener('pointerdown', (e) => {
    if (!opticsPanel.classList.contains('hidden') && !opticsPanel.contains(e.target) && !btnOptics.contains(e.target)) {
      toggleOptics(false);
    }
    if (
      journalPanel &&
      !journalPanel.classList.contains('hidden') &&
      !journalPanel.contains(e.target) &&
      !btnJournal.contains(e.target)
    ) {
      toggleJournal(false);
    }
  });

  btnJournal?.addEventListener('click', () => {
    toggleJournal();
    btnJournal.blur();
  });
  btnCloseJournal?.addEventListener('click', () => {
    toggleJournal(false);
    btnCloseJournal.blur();
  });
  btnEcoNight?.addEventListener('click', () => {
    onSelectTimePreset('night');
    toggleJournal(false);
    btnEcoNight.blur();
  });
  btnEcoReset?.addEventListener('click', () => {
    if (onEcologyReset) onEcologyReset();
    btnEcoReset.blur();
  });

  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.set('qualityTier', btn.dataset.quality);
      btn.blur();
    });
  });

  ctrlPixel.addEventListener('input', () => settings.set('pixelScale', Number(ctrlPixel.value)));
  ctrlDof.addEventListener('input', () => settings.set('dofPercent', Number(ctrlDof.value)));
  ctrlBeams.addEventListener('input', () => settings.set('beamsPercent', Number(ctrlBeams.value)));
  ctrlBloom.addEventListener('input', () => settings.set('bloomPercent', Number(ctrlBloom.value)));
  ctrlWind.addEventListener('input', () => settings.set('windPercent', Number(ctrlWind.value)));
  ctrlTimeFlow.addEventListener('change', () => settings.set('timeFlow', ctrlTimeFlow.checked));
  ctrlTimeSpeed.addEventListener('input', () => settings.set('timeSpeed', Number(ctrlTimeSpeed.value)));
  ctrlBgm.addEventListener('input', () => settings.set('bgmPercent', Number(ctrlBgm.value)));
  ctrlAmbience.addEventListener('input', () => settings.set('ambiencePercent', Number(ctrlAmbience.value)));

  lucasVariantBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      onLucasVariant(btn.dataset.variant);
      btn.blur();
    });
  });
  lucasActionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      onLucasAction(btn.dataset.action);
      btn.blur();
    });
  });

  return {
    toggleOptics,
    toggleJournal,
    updateEcologyProgress,
    showEcologyToast,
    markLucasDiscovered,
    setActivePreset,
    setActiveTime,
    setClockText,
    setSoundOn,
    setActiveLucasVariant,
    setActiveLucasAction,
    toggleHudHidden
  };
}
