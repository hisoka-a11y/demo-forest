/**
 * V3.1 Cute Pass palette for the 6L Hero Jumping Spider ("6L 灰棕翡翠螯幼成体").
 *
 * Calibrated for the ~30-40 logical-pixel face budget at `pixelScale: 3`:
 * - Pure jet-black eyes remain the single darkest anchor on the face.
 * - Soft warm dove-silver face fur (`faceFrost`) + bright snowy-oat moustache (`clypeusFrost`)
 *   give strong eye contrast while preserving the authentic 6L ashy-taupe identity (never chalk-white sheep).
 * - Gentle biscuit-latte outer cheek warmth (`eyeWarmRing`) sits at the same value as `faceFrost`
 *   under the lateral ALE eyes — zero dark-orange superhero goggles.
 * - Medium warm-taupe chubby legs (`legFrost`) sit 1.5 steps darker than the face so they never steal focus,
 *   each segment carrying one clean dark espresso band (`legDark`).
 * - Chelicerae are quiet deep pine-emerald (`chelicera*`) tucked behind snowy-tipped pedipalp mittens.
 */
export const SPIDER_6L_PALETTE = {
  id: 'regius-6l',
  label: '6L 灰棕翡翠螯',

  // Sunlit warm oat-cream crown halo (soft backlit top fluff, ACES-safe)
  crownCream: ['#857d70', '#a39a8b', '#bfb6a5', '#d5ccb9'],

  // Medium warm ash-taupe head sides & rear slope
  headAsh: ['#4a443d', '#635c53', '#7d756a', '#978e81'],

  // Light warm dove-silver face fur framing the black eyes cleanly
  faceFrost: ['#766f65', '#91897d', '#aba396', '#c2baac'],

  // Subtle warm biscuit-latte outer cheek blush (value-matched to faceFrost so it never forms an orange mask)
  eyeWarmRing: ['#786350', '#947b64', '#ae937a', '#c4aa90'],

  // Bright snowy-oat moustache / muzzle directly beneath the two giant AMEs
  clypeusFrost: ['#9e978a', '#b8b1a3', '#cfc8b9', '#e2dbcc'],

  // Warm cocoa-taupe velvety abdomen
  abdUmber: ['#362d25', '#4e4237', '#68594b', '#827060'],

  // Soft creamy-silver front shoulder collar & dorsal oval spot
  abdCream: ['#857e71', '#a39b8c', '#beb6a6', '#d4ccb9'],

  // Fluffy inward-folded pedipalp mittens: warm taupe base fading into snowy-oat brush tips
  palpBase: ['#665f56', '#80786d', '#9a9185', '#b0a79a'],
  palpKneeWarm: ['#7a6d5f', '#948676', '#ad9e8d'],
  palpTipFrost: ['#9c9588', '#b6afa1', '#cdc6b7', '#e0d9ca'],

  // Medium warm-taupe chubby legs (kept calmer than the face) + clean dark espresso bands
  legDark: ['#282420', '#39332e', '#4c453e', '#60574f'],
  legFrost: ['#5e584f', '#766f64', '#8e867a', '#a49c8f'],
  legWarmJoint: ['#6b5a4b', '#84705e', '#9c8672'],
  pawTipColor: '#24201d',

  // Quiet deep pine-emerald chelicerae (small jewel hint tucked behind pedipalps, never neon)
  cheliceraShadow: '#081a13',
  cheliceraMid: '#143d2c',
  cheliceraHighlight: '#276046',

  // Backlit outer fur-tip rim tint
  furTipHalo: '#dcd2be'
};
