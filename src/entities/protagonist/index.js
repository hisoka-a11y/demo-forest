import { createProtagonistSpider6L, PROTAGONIST_POSES } from '../protagonist-spider/index.js';

/**
 * Instar registry for the player's growing jumping spider protagonist.
 * Scenes and stage hosts depend only on this facade so future instars (2L, 4L, 8L+)
 * can be registered and swapped without touching any scene code.
 */
export const PROTAGONIST_INSTARS = {
  '6L': {
    id: '6L',
    label: '6L 灰棕翡翠螯',
    defaultScale: 1.0,
    create: createProtagonistSpider6L
  }
};

export { PROTAGONIST_POSES };

export function createProtagonist({ instar = '6L', scale = 1.0, initialPose = 'idle' } = {}) {
  const entry = PROTAGONIST_INSTARS[instar] || PROTAGONIST_INSTARS['6L'];
  const actor = entry.create({
    scale: scale * entry.defaultScale,
    initialPose
  });
  return {
    instar: entry.id,
    ...actor
  };
}
