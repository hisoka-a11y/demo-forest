/**
 * Authentic Florida Regal Jumping Spider (Phidippus regius) HD-2D pixel colorways — V3!
 * Direct morph homages to real-world:
 * - `orange` (橙佛): Velvet-black bum + vivid tangerine collar & dorsal dot + warm cream face + black beret w/ peach spot + plum fangs + tiny dark toes
 * - `white`  (白佛): Snowy plush fluffball + iconic velvety-black forehead beret + subtle heart marking + emerald hint + tiny dark toes
 * - `silver` (4L灰白): Soft silver-charcoal velvet + bright snowy face & mittens + warm rosy mouth hint + tiny dark toes
 */

export const SPIDER_VARIANTS = [
  { id: 'orange', label: '橙佛' },
  { id: 'white', label: '白佛' },
  { id: 'silver', label: '4L灰白' }
];

export const SPIDER_PALETTES = {
  // 1. Real Orange Regal (橙佛): black velvet abdomen + glowing tangerine collar/dot + creamy-apricot fuzzy face + black crown cap w/ peach dot
  orange: {
    id: 'orange',
    label: '橙佛',
    // Carapace face & cheeks (bright warm creamy-apricot so pure-black eyes pop!)
    faceFur: ['#c8a280', '#dfb997', '#f0d2b4', '#fae5ce'],
    // Carapace rear/sides
    headBack: ['#8d6348', '#b08262', '#cfa482', '#e6c3a4'],
    // Iconic velvety-black forehead cap ("小黑帽")
    beretDark: ['#15141a', '#211f29', '#312f3d'],
    // Cute bright peach-tangerine dot centered inside the black forehead cap (Photo 1!)
    beretDot: ['#f08c3a', '#ffaa55', '#ffc67a'],
    // Velvety charcoal-black fluffy abdomen base
    abdDark: ['#16151c', '#23212c', '#333040', '#474357'],
    abdMid: ['#1e1c26', '#2c2938', '#3e3a4d', '#544f66'],
    // Vibrant tangerine-orange collar ribbon & central dorsal spot
    abdMark: ['#d95a1a', '#f27824', '#ff993b', '#ffb862'],
    // Fluffy folded mittens ("揣手手")
    mittenFur: ['#d6b798', '#ead2b6', '#f7e6d2', '#fff4e6'],
    // Creamy-apricot banded legs with cozy warm-dark cuffs
    legBase: ['#be9674', '#d8b494', '#ebd0b4', '#f8e5cf'],
    legBand: ['#382c2a', '#4f3e3a', '#69534c'],
    // Authentic tiny dark-charcoal paw tips ("小黑脚尖")
    pawTipColor: '#252229',
    // Iridescent plum-berry female Phidippus regius chelicerae (Photo 1!)
    cheliceraColor: '#7d2f58',
    cheliceraEmissive: '#642144',
    cheliceraEmissiveDay: 0.12,
    cheliceraEmissiveNight: 0.26,
    eyeDeepTint: [0.025, 0.018, 0.025]
  },

  // 2. Real White Regal (白佛): pure snow-white fluffball + iconic velvety-black crown beret + tiny dark toes
  white: {
    id: 'white',
    label: '白佛',
    faceFur: ['#d8e0dd', '#eaf0ed', '#f6faf8', '#ffffff'],
    headBack: ['#c4cecb', '#dae2df', '#edf3f0', '#fafcfb'],
    beretDark: ['#15161c', '#21232d', '#313442'],
    beretDot: null, // Pure iconic solid black beret on snowy white head (Photos 3 & 4!)
    abdDark: ['#aeb9b7', '#c5cfcd', '#dce5e2', '#eef4f1'],
    abdMid: ['#cad4d1', '#dfe7e4', '#eff5f2', '#fbfdfc'],
    abdMark: ['#e6eeeb', '#f3f8f6', '#fbfdfb', '#ffffff'],
    mittenFur: ['#dde5e2', '#eef4f1', '#f8fbf9', '#ffffff'],
    legBase: ['#c8d2cf', '#dde6e3', '#eff5f2', '#fcfefd'],
    legBand: ['#889496', '#a1adaf', '#bcc7c7'],
    pawTipColor: '#262932',
    cheliceraColor: '#1f8570',
    cheliceraEmissive: '#16967d',
    cheliceraEmissiveDay: 0.1,
    cheliceraEmissiveNight: 0.32,
    eyeDeepTint: [0.015, 0.028, 0.04]
  },

  // 3. Real 4L Baby Silver-Charcoal (4L灰白): bright snowy cheeks/mittens + dark beret + velvety silver body
  silver: {
    id: 'silver',
    label: '4L灰白',
    faceFur: ['#cfd6d4', '#e3eae7', '#f3f8f5', '#fcfefc'],
    headBack: ['#464a59', '#5f6477', '#7d8398', '#9fa5b8'],
    beretDark: ['#181921', '#252733', '#353848'],
    beretDot: null,
    abdDark: ['#2a2c36', '#3d404f', '#54586b', '#6f748a'],
    abdMid: ['#434757', '#5c6175', '#7a8096', '#9ca2b6'],
    abdMark: ['#cdd5d2', '#e3ebe7', '#f3f8f5', '#fcfefd'],
    mittenFur: ['#d6dedb', '#eaf0ed', '#f6faf8', '#ffffff'],
    legBase: ['#6b7084', '#868ca1', '#a5abc0', '#c4cad9'],
    legBand: ['#353846', '#4a4e60', '#62677c'],
    pawTipColor: '#23252e',
    cheliceraColor: '#b35c46',
    cheliceraEmissive: '#6e3022',
    cheliceraEmissiveDay: 0.08,
    cheliceraEmissiveNight: 0.16,
    eyeDeepTint: [0.02, 0.025, 0.042]
  }
};

export function getSpiderPalette(variantId) {
  return SPIDER_PALETTES[variantId] || SPIDER_PALETTES.orange;
}
