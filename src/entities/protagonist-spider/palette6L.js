/**
 * V4 Woodland Master Palette for the 6L Hero Jumping Spider ("6L 灰棕翡翠螯幼成体").
 *
 * Calibrated directly against the real Chapter 1 Tree Hollow lighting (noon / dusk / dawn / moon)
 * AND the Sculpting Workbench:
 * - Albedo ceiling stays strictly below Tree Hollow's Bloom threshold (`max linear <= 0.49`) so
 *   sunlit crown & facial fur read as warm velvety plush rather than a glowing white lightbulb.
 * - Warm tea-taupe crown hood (`crownCap`) bridges the head and cocoa-velvet abdomen into one
 *   cohesive forest creature, curing the "bald cream vinyl egg" look.
 * - Clean warm dove-oat facial mask (`faceFrost`) + soft creamy-oat moustache (`clypeusFrost`)
 *   remain 1.5–2 value steps brighter than the crown, temples, and legs so pure jet-black eyes
 *   still grab attention in 0.1s.
 * - Hue-shifted warm-charcoal leg bands (`legDark`) feathered with cinnamon-taupe shoulders
 *   (`legWarmJoint`) replace harsh black tape rings on calm mid-taupe fuzzy legs.
 */
export const SPIDER_6L_PALETTE = {
  id: 'regius-6l',
  label: '6L 灰棕翡翠螯',

  // Warm tea-taupe / chestnut-oat plush crown hood (unifies head with cocoa abdomen, zero white blowout)
  crownCap: ['#463a30', '#5e4e40', '#776453', '#8f7a66'],

  // Backlit warm oat-taupe for subtle brow-fringe scallops & sculpted crown tufts
  crownCream: ['#695b4c', '#827260', '#9a8975', '#b09e88'],

  // Deep hue-shifted umber-taupe temples & rear skull
  headAsh: ['#362f29', '#4b423a', '#62564c', '#796b5f'],

  // Clean warm dove-oat facial mask framing the pure jet-black eyes
  faceFrost: ['#695f53', '#817668', '#9a8e7e', '#b0a493'],

  // Cohesive warm cinnamon-taupe temple & outer-eye sweep (flows seamlessly into rear crown cap)
  eyeWarmRing: ['#5a4636', '#725945', '#8a6d56', '#a08269'],

  // Warm creamy-oat moustache directly beneath giant AMEs (brightest fur accent, Bloom-safe)
  clypeusFrost: ['#7e7466', '#978c7c', '#afa492', '#c2b7a4'],

  // Rich warm cocoa-taupe velvety abdomen
  abdUmber: ['#2f261f', '#46392f', '#5f4e40', '#786453'],

  // Soft warm oatmeal-cream front shoulder collar & dorsal oval spot
  abdCream: ['#6c6254', '#857968', '#9f927f', '#b4a692'],

  // Fluffy cheek-hugging pedipalp muffs: warm taupe root fading into soft warm-oat brush tips
  palpBase: ['#50473e', '#675c51', '#7e7164', '#948678'],
  palpKneeWarm: ['#645445', '#7c6957', '#947e6a'],
  palpTipFrost: ['#786e60', '#918676', '#a99e8c', '#bcb19e'],

  // Calm mid-taupe fuzzy legs + warm dark-cocoa charcoal rings feathered by cinnamon shoulders
  legDark: ['#29221d', '#3a3029', '#4d4138', '#605247'],
  legFrost: ['#4c453d', '#62594f', '#786d61', '#8e8274'],
  legWarmJoint: ['#5c4c3e', '#73604f', '#897461'],
  pawTipColor: '#241e1a',

  // Quiet deep pine-emerald chelicerae (small jewel hint tucked behind pedipalps, never neon)
  cheliceraShadow: '#071710',
  cheliceraMid: '#133828',
  cheliceraHighlight: '#245941',

  // Subtle backlit warm oat-gold outer wool contour tint (strictly Bloom-safe)
  furTipHalo: '#b4a58e'
};
