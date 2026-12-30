/**
 * Color-calibrated V2 palette for the 6L Hero Jumping Spider ("6L 灰棕翡翠螯幼成体"),
 * calibrated against `spider1-by-gemini1.jpeg` (front) & `spider1-by-gemini2.jpeg` (side)
 * specifically for ACES tone mapping + 4-tier Bayer cel shading (zero chalky white blowout!):
 * - Salt-and-pepper charcoal-ash head with warm cinnamon-tan rings hugging the 4 front eyes
 * - Sunlit warm silver-cream backlit crown tips (carried primarily by outer 3D fur shells)
 * - Rich cocoa-umber velvety abdomen with crisp curved silver-cream basal collar & small dorsal oval
 * - Iridescent emerald-jade chelicerae framed by snowy-tipped curved fuzzy pedipalps
 * - Cozy charcoal-espresso & warm silver-taupe banded legs tapering to dark toes
 */
export const SPIDER_6L_PALETTE = {
  id: 'regius-6l',
  label: '6L 灰棕翡翠螯',

  // Sunlit cream-silver crown fuzz (restrained value so ACES never clips to chalk white!)
  crownCream: ['#6d665a', '#8c8475', '#ada493', '#cbc2ae'],

  // Salt-and-pepper charcoal-ash head & brow fur (matches front ref's rich smoky grey!)
  headAsh: ['#23211e', '#3a3631', '#575149', '#7b7368'],

  // Warm cinnamon-amber blush framing the outer/lower edges of the 4 front eyes
  eyeWarmRing: ['#4c3424', '#6f4d36', '#946a4b', '#b58865'],

  // Soft silver-grey clypeus moustache directly beneath the two giant AMEs
  clypeusFrost: ['#69645b', '#898378', '#aaa498', '#c8c2b5'],

  // Velvety cocoa-umber abdomen fur (side ref!)
  abdUmber: ['#211b16', '#382e25', '#544538', '#735f4e'],

  // Crisp silver-cream curved basal collar & small dorsal medallion (restrained to stay velvety)
  abdCream: ['#767065', '#968f82', '#b6afa0', '#d2cbb9'],

  // Fuzzy pedipalps: dark salt-pepper base, warm cinnamon knee spot, snowy-frosty brush tips
  palpBase: ['#23201e', '#3d3935', '#5e5850', '#837c72'],
  palpKneeWarm: ['#64442d', '#8c6140', '#b28058'],
  palpTipFrost: ['#8b857a', '#aea89b', '#cdc7b9', '#e3ddd0'],

  // Banded fuzzy legs (deep charcoal-espresso cuffs + warm silver-taupe fuzz rings, never stark white)
  legDark: ['#161413', '#24211f', '#38332f', '#4f4842'],
  legFrost: ['#5c574f', '#7e786d', '#a29b8e', '#c0b9aa'],
  legWarmJoint: ['#5c4331', '#7d5d45', '#9e785c'],
  pawTipColor: '#161413',

  // Iridescent emerald-jade metallic chelicerae (non-emissive jewel reflection, Bloom-safe)
  cheliceraShadow: '#063018',
  cheliceraMid: '#158e46',
  cheliceraHighlight: '#4ad47c',

  // Fur shell sunlit backlit halo tint (adds warm peach-cream rim to outer fur tips)
  furTipHalo: '#ddd3be'
};
