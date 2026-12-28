// =============================================================================
//  EDIT ME FIRST
//  Wording, colors, fonts, paper sizes and limits all live in this file.
//  You can change anything between quotation marks without touching other code.
// =============================================================================

/** Hard limit for each main text field. */
export const MAX_CHARS = 500;

/** Set to false to let educators download a poster that has no image. */
export const REQUIRE_IMAGE = true;

/** Effective print resolution (dots per inch) targets for the uploaded image. */
export const DPI = { good: 300, poor: 150, max: 600 };

/** Warn when body text on the printed poster drops below this many points. */
export const SMALL_TEXT_POINTS = 26;

/** Paper sizes, in PDF points (72 points = 1 inch). */
export const SIZES = {
  archE: { label: 'Arch E', detail: '36 × 48 in · recommended', file: 'ArchE-36x48', w: 2592, h: 3456 },
  archD: { label: 'Arch D', detail: '24 × 36 in', file: 'ArchD-24x36', w: 1728, h: 2592 },
};

/**
 * Typography styles. `titleScale` / `headScale` balance fonts whose letters
 * look larger or smaller at the same size. `look` controls the line work.
 */
export const FONTS = {
  modern: {
    label: 'Modern', name: 'Montserrat', note: 'Bold, confident, contemporary',
    file: 'Montserrat-ExtraBold.ttf', titleScale: 1, headScale: 0.86, leading: 1.08,
    uppercaseTitle: true, look: 'modern',
  },
  editorial: {
    label: 'Editorial', name: 'Lora', note: 'Thoughtful, elegant, reflective',
    file: 'Lora-Bold.ttf', titleScale: 1.12, headScale: 0.98, leading: 1.1,
    uppercaseTitle: false, look: 'editorial',
  },
  handwritten: {
    label: 'Handwritten', name: 'Caveat', note: 'Expressive, informal, personal',
    file: 'Caveat-Bold.ttf', titleScale: 1.32, headScale: 1.34, leading: 0.92,
    uppercaseTitle: false, look: 'hand',
  },
};

/** Body typeface, used for all longer writing. */
export const BODY_FONTS = {
  body: 'SourceSans3-Regular.ttf',
  bold: 'SourceSans3-Bold.ttf',
  ital: 'SourceSans3-It.ttf',
};

/**
 * Palettes. main = title and headings (must be dark enough to read on white),
 * bright = lines and icons, tint = pale highlighter, spark = small contrast accents.
 */
export const PALETTES = {
  evergreen:  { label: 'Evergreen Green', main: '#17593F', bright: '#3C9870', tint: '#DCEFE4', spark: '#E59A2C' },
  ocean:      { label: 'Ocean Blue',      main: '#0D4F7F', bright: '#3A8FC4', tint: '#DBECF7', spark: '#EC8144' },
  terracotta: { label: 'Terracotta',      main: '#9C3D24', bright: '#D8704F', tint: '#FBE5DC', spark: '#2F8C86' },
  plum:       { label: 'Plum',            main: '#67295F', bright: '#A55A9B', tint: '#F2E2EF', spark: '#E39A35' },
  ochre:      { label: 'Golden Ochre',    main: '#805300', bright: '#D29417', tint: '#FBEECB', spark: '#3A7F8C' },
};

/** Near-black used for body text. */
export const INK = '#1E2430';

/** Starting values for a new poster. */
export const DEFAULTS = {
  word: '',
  defineTitle: 'Define Creativity',
  studentsTitle: 'Students in My Classroom',
  students: '',
  educatorTitle: 'Me as an Educator',
  educator: '',
  mindsetsTitle: 'Creative Mindsets in Action',
  mindsets: '',
  changeTitle: 'Identified Growth',
  change: '',
  growthTitle: 'Building on Your Growth',
  growth: '',
  caption: '',
  name: '',
  subject: '',
  speak: 'no',
  font: 'modern',
  palette: 'evergreen',
  size: 'archE',
  // Image controls: printed size (fraction of the space available), zoom, position 0–1.
  imgSize: 1, imgZoom: 1, imgX: 0.5, imgY: 0.5,
};

/** Earlier default headings. Drafts still holding one of these pick up the new default. */
export const OLD_DEFAULTS = { changeTitle: ['Reflecting on Change'] };

/** Grey prompts shown in the live preview until the educator writes something. Never printed. */
export const PROMPTS = {
  word: 'Your Word',
  students: 'Describe what creativity looks like when students express it through their work or learning.',
  educator: 'What does creativity look like in your instructional practice?',
  mindsets: 'The mindset that has been most present in your work, how it helps students express creativity, and one example from a toolkit you used this year.',
  change: 'How has developing or implementing the creativity mindsets changed your attitude or approach to teaching for creativity?',
  growth: 'Your measurable goal, and what success will look like when you see it.',
};

/** Everything the form needs to know about each main writing field. */
export const FIELDS = {
  students: { label: 'Definition for your students', recommend: 'one short sentence', soft: 140, section: 'define' },
  educator: { label: 'Definition for your teaching', recommend: 'one short sentence', soft: 140, section: 'define' },
  mindsets: { label: 'Creative mindsets in action', recommend: '1–3 sentences', soft: 320, section: 'mindsets' },
  change: { label: 'Identified growth', recommend: 'one short sentence', soft: 160, section: 'change' },
  growth: { label: 'Your measurable goal', recommend: '1–2 sentences', soft: 240, section: 'growth' },
};
