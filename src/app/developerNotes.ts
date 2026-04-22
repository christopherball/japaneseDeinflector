export const implementedRuleCategories = [
  'Ichidan, godan, suru, and kuru reverse deinflection for te-form, past, negative, polite, volitional, imperative, causative, passive, potential, and desiderative.',
  'Auxiliary chains for ている / でいる, ておく / でおく, and their common contractions てる / でる, とく / どく, といて / どいて.',
  'I-adjective adverbial, negative, past, and negative-past chains.',
  'Copular chains for だ, です, でした, では, ではありません, ではありませんでした, じゃ, じゃない, and じゃなかった.',
  'Negative conditional contractions such as なければ → なきゃ and なくては → なくちゃ.',
  'Low-confidence evidential hooks for そう appearance and そうだ hearsay.'
];

export const unsupportedNotes = [
  'Honorific and humble verb systems are not modeled yet.',
  'Sentence-level tokenization is intentionally lightweight: v1 focuses on the rightmost analyzable chunk rather than full clause segmentation.',
  'Dialect-heavy colloquials beyond the shipped contractions are mostly unsupported.',
  'Suru potential patterns like 勉強できる are not fully generalized yet.',
  'Hearsay and seeming rules are intentionally conservative and may miss some valid uses.'
];

export const ambiguityNotes = [
  'Ichidan られる can be passive or potential, so both readings may appear.',
  'Shared godan te/past endings can create multiple branch candidates until the lexicon resolves them.',
  'Contracted colloquial forms may compete with more standard parses; ranked paths surface that explicitly.'
];
