import type {
  Certainty,
  MorphRule,
  MorphRuleCategory,
  MorphRuleKind,
  PosClass,
  ReadingTransform,
  RuleMatch,
  SearchState
} from './types';

interface PatternConfig {
  currentSuffix: string;
  previousSuffix: string;
  currentPos: PosClass;
  currentSubtype?: string;
  currentFormLabel: string;
  previousPos: PosClass;
  previousSubtype?: string;
  previousFormLabel: string;
  scoreDelta: number;
  allowEmptyStem?: boolean;
  readingTransform?: ReadingTransform;
}

interface RuleConfig {
  id: string;
  label: string;
  kind: MorphRuleKind;
  category: MorphRuleCategory;
  certainty: Certainty;
  explanation: string;
  patterns: PatternConfig[];
}

function makeRule(config: RuleConfig): MorphRule {
  return {
    id: config.id,
    label: config.label,
    kind: config.kind,
    category: config.category,
    fromPos: [...new Set(config.patterns.map((pattern) => pattern.previousPos))],
    toPos: [...new Set(config.patterns.map((pattern) => pattern.currentPos))],
    certainty: config.certainty,
    explanation: config.explanation,
    reverseMatch(state: SearchState): RuleMatch[] {
      return config.patterns.flatMap((pattern) => {
        if (state.pos !== 'unknown' && state.pos !== pattern.currentPos) {
          return [];
        }

        if (!state.surface.endsWith(pattern.currentSuffix)) {
          return [];
        }

        const stem = state.surface.slice(0, state.surface.length - pattern.currentSuffix.length);
        if (!pattern.allowEmptyStem && stem.length === 0) {
          return [];
        }

        const previousSurface = `${stem}${pattern.previousSuffix}`;
        return [
          {
            previous: {
              surface: previousSurface,
              pos: pattern.previousPos,
              subtype: pattern.previousSubtype,
              formLabel: pattern.previousFormLabel,
              certainty: config.certainty
            },
            current: {
              surface: state.surface,
              pos: pattern.currentPos,
              subtype: pattern.currentSubtype,
              formLabel: pattern.currentFormLabel,
              certainty: config.certainty
            },
            edge: {
              ruleId: config.id,
              label: config.label,
              kind: config.kind,
              certainty: config.certainty,
              explanation: config.explanation
            },
            scoreDelta: pattern.scoreDelta,
            readingTransform: pattern.readingTransform ?? {
              from: pattern.previousSuffix,
              to: pattern.currentSuffix
            }
          }
        ];
      });
    }
  };
}

const godan = {
  u: { a: 'わ', i: 'い', e: 'え', o: 'お', te: 'って', past: 'った' },
  ku: { a: 'か', i: 'き', e: 'け', o: 'こ', te: 'いて', past: 'いた' },
  gu: { a: 'が', i: 'ぎ', e: 'げ', o: 'ご', te: 'いで', past: 'いだ' },
  su: { a: 'さ', i: 'し', e: 'せ', o: 'そ', te: 'して', past: 'した' },
  tsu: { a: 'た', i: 'ち', e: 'て', o: 'と', te: 'って', past: 'った' },
  nu: { a: 'な', i: 'に', e: 'ね', o: 'の', te: 'んで', past: 'んだ' },
  bu: { a: 'ば', i: 'び', e: 'べ', o: 'ぼ', te: 'んで', past: 'んだ' },
  mu: { a: 'ま', i: 'み', e: 'め', o: 'も', te: 'んで', past: 'んだ' },
  ru: { a: 'ら', i: 'り', e: 'れ', o: 'ろ', te: 'って', past: 'った' },
  iku: { a: 'か', i: 'き', e: 'け', o: 'こ', te: 'って', past: 'った' }
} as const;

const godanDictionaryEndings = {
  u: 'う',
  ku: 'く',
  gu: 'ぐ',
  su: 'す',
  tsu: 'つ',
  nu: 'ぬ',
  bu: 'ぶ',
  mu: 'む',
  ru: 'る',
  iku: 'く'
} as const;

function godanPatterns(
  transform: keyof (typeof godan)['u'],
  currentFormLabel: string,
  scoreDelta: number
): PatternConfig[] {
  return Object.entries(godan).map(([ending, values]) => ({
    currentSuffix: values[transform],
    previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
    currentPos: 'verb',
    currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
    currentFormLabel,
    previousPos: 'verb',
    previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
    previousFormLabel: 'dictionary form',
    scoreDelta: scoreDelta + (ending === 'iku' ? 2 : 0)
  }));
}

function godanStemPatterns(
  row: 'a' | 'i' | 'e' | 'o',
  suffix: string,
  currentFormLabel: string,
  scoreDelta: number
): PatternConfig[] {
  return Object.entries(godan).map(([ending, values]) => ({
    currentSuffix: `${values[row]}${suffix}`,
    previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
    currentPos: 'verb',
    currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
    currentFormLabel,
    previousPos: 'verb',
    previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
    previousFormLabel: 'dictionary form',
    scoreDelta: scoreDelta + (ending === 'iku' ? 2 : 0)
  }));
}

function negativeConditionalPatterns(currentSuffix: string, previousSuffix: string, scoreDelta: number): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'verb',
      currentSubtype: 'negative conditional',
      currentFormLabel: 'negative conditional',
      previousPos: 'verb',
      previousSubtype: 'unknown-negative',
      previousFormLabel: 'negative',
      scoreDelta
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'i-adjective',
      currentSubtype: 'negative conditional',
      currentFormLabel: 'negative conditional',
      previousPos: 'i-adjective',
      previousSubtype: 'i-adjective',
      previousFormLabel: 'negative',
      scoreDelta,
      allowEmptyStem: true
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'copula',
      currentSubtype: 'negative conditional',
      currentFormLabel: 'negative conditional',
      previousPos: 'copula',
      previousSubtype: 'contracted-copula',
      previousFormLabel: 'negative',
      scoreDelta,
      allowEmptyStem: true
    }
  ];
}

function negativeConditionalContractionPatterns(
  currentSuffix: string,
  previousSuffix: string,
  scoreDelta: number
): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'verb',
      currentSubtype: 'negative conditional',
      currentFormLabel: 'contracted negative conditional',
      previousPos: 'verb',
      previousSubtype: 'negative conditional',
      previousFormLabel: 'negative conditional',
      scoreDelta
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'i-adjective',
      currentSubtype: 'negative conditional',
      currentFormLabel: 'contracted negative conditional',
      previousPos: 'i-adjective',
      previousSubtype: 'negative conditional',
      previousFormLabel: 'negative conditional',
      scoreDelta,
      allowEmptyStem: true
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'copula',
      currentSubtype: 'negative conditional',
      currentFormLabel: 'contracted negative conditional',
      previousPos: 'copula',
      previousSubtype: 'negative conditional',
      previousFormLabel: 'negative conditional',
      scoreDelta,
      allowEmptyStem: true
    }
  ];
}

function obligationPatterns(
  currentSuffix: string,
  previousSuffix: string,
  previousFormLabel: 'negative conditional' | 'contracted negative conditional',
  scoreDelta: number
): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'verb',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'verb',
      previousSubtype: 'negative conditional',
      previousFormLabel,
      scoreDelta
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'i-adjective',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'i-adjective',
      previousSubtype: 'negative conditional',
      previousFormLabel,
      scoreDelta,
      allowEmptyStem: true
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'copula',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'copula',
      previousSubtype: 'negative conditional',
      previousFormLabel,
      scoreDelta,
      allowEmptyStem: true
    }
  ];
}

function negativeObligationPatterns(currentSuffix: string, previousSuffix: string, scoreDelta: number): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'verb',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'verb',
      previousSubtype: 'unknown-negative',
      previousFormLabel: 'negative',
      scoreDelta
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'i-adjective',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'i-adjective',
      previousSubtype: 'i-adjective',
      previousFormLabel: 'negative',
      scoreDelta,
      allowEmptyStem: true
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'copula',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'copula',
      previousSubtype: 'contracted-copula',
      previousFormLabel: 'negative',
      scoreDelta
    }
  ];
}

function bekiPatterns(currentSuffix: string, scoreDelta: number): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix: '',
      currentPos: 'verb',
      currentSubtype: 'obligation',
      currentFormLabel: 'obligation',
      previousPos: 'verb',
      previousFormLabel: 'dictionary form',
      scoreDelta
    }
  ];
}

function obligationRule(config: {
  id: string;
  currentSuffix: string;
  previousSuffix: string;
  previousFormLabel: 'negative conditional' | 'contracted negative conditional';
  scoreDelta: number;
  explanation: string;
}): MorphRule {
  return makeRule({
    id: config.id,
    label: 'obligation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: config.explanation,
    patterns: obligationPatterns(
      config.currentSuffix,
      config.previousSuffix,
      config.previousFormLabel,
      config.scoreDelta
    )
  });
}

function negativeObligationRule(config: {
  id: string;
  currentSuffix: string;
  previousSuffix: string;
  scoreDelta: number;
  explanation: string;
}): MorphRule {
  return makeRule({
    id: config.id,
    label: 'obligation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: config.explanation,
    patterns: negativeObligationPatterns(config.currentSuffix, config.previousSuffix, config.scoreDelta)
  });
}

function bekiRule(config: {
  id: string;
  currentSuffix: string;
  scoreDelta: number;
  explanation: string;
}): MorphRule {
  return makeRule({
    id: config.id,
    label: 'obligation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: config.explanation,
    patterns: bekiPatterns(config.currentSuffix, config.scoreDelta)
  });
}

function obligationPastPatterns(currentSuffix: string, previousSuffix: string, scoreDelta: number): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'verb',
      currentSubtype: 'obligation',
      currentFormLabel: 'past',
      previousPos: 'verb',
      previousSubtype: 'obligation',
      previousFormLabel: 'obligation',
      scoreDelta
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'i-adjective',
      currentSubtype: 'obligation',
      currentFormLabel: 'past',
      previousPos: 'i-adjective',
      previousSubtype: 'obligation',
      previousFormLabel: 'obligation',
      scoreDelta,
      allowEmptyStem: true
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'copula',
      currentSubtype: 'obligation',
      currentFormLabel: 'past',
      previousPos: 'copula',
      previousSubtype: 'obligation',
      previousFormLabel: 'obligation',
      scoreDelta,
      allowEmptyStem: true
    }
  ];
}

function obligationPastRule(config: {
  id: string;
  currentSuffix: string;
  previousSuffix: string;
  scoreDelta: number;
  explanation: string;
}): MorphRule {
  return makeRule({
    id: config.id,
    label: 'past',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: config.explanation,
    patterns: obligationPastPatterns(config.currentSuffix, config.previousSuffix, config.scoreDelta)
  });
}

function obligationPastPolitePatterns(currentSuffix: string, previousSuffix: string, scoreDelta: number): PatternConfig[] {
  return [
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'verb',
      currentSubtype: 'obligation',
      currentFormLabel: 'polite past',
      previousPos: 'verb',
      previousSubtype: 'obligation',
      previousFormLabel: 'past',
      scoreDelta
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'i-adjective',
      currentSubtype: 'obligation',
      currentFormLabel: 'polite past',
      previousPos: 'i-adjective',
      previousSubtype: 'obligation',
      previousFormLabel: 'past',
      scoreDelta,
      allowEmptyStem: true
    },
    {
      currentSuffix,
      previousSuffix,
      currentPos: 'copula',
      currentSubtype: 'obligation',
      currentFormLabel: 'polite past',
      previousPos: 'copula',
      previousSubtype: 'obligation',
      previousFormLabel: 'past',
      scoreDelta,
      allowEmptyStem: true
    }
  ];
}

function obligationPastPoliteRule(config: {
  id: string;
  currentSuffix: string;
  previousSuffix: string;
  scoreDelta: number;
  explanation: string;
}): MorphRule {
  return makeRule({
    id: config.id,
    label: 'polite',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: config.explanation,
    patterns: obligationPastPolitePatterns(config.currentSuffix, config.previousSuffix, config.scoreDelta)
  });
}

function contractedGodanSuCausativePassiveRule(): MorphRule {
  const id = 'verb-godan-su-contracted-causative-passive';
  const label = 'contraction させられる → せられる';
  const explanation =
    'Colloquial shortening of a godan -す causative-passive chain, as in 話させられる → 話せられる.';

  return {
    id,
    label,
    kind: 'contraction',
    category: 'contraction',
    fromPos: ['verb'],
    toPos: ['verb'],
    certainty: 'likely',
    explanation,
    reverseMatch(state: SearchState): RuleMatch[] {
      if (state.pos !== 'unknown' && state.pos !== 'verb') {
        return [];
      }

      if (!state.surface.endsWith('せられる') || state.surface.endsWith('させられる')) {
        return [];
      }

      const stem = state.surface.slice(0, state.surface.length - 'せられる'.length);
      if (stem.length === 0) {
        return [];
      }

      return [
        {
          previous: {
            surface: `${stem}させられる`,
            pos: 'verb',
            subtype: 'ichidan',
            formLabel: 'passive',
            certainty: 'likely'
          },
          current: {
            surface: state.surface,
            pos: 'verb',
            subtype: 'ichidan',
            formLabel: 'passive',
            certainty: 'likely'
          },
          edge: {
            ruleId: id,
            label,
            kind: 'contraction',
            certainty: 'likely',
            explanation
          },
          scoreDelta: 9,
          readingTransform: { from: 'させられる', to: 'せられる' }
        }
      ];
    }
  };
}

export const morphologyRules: MorphRule[] = [
  makeRule({
    id: 'verb-ichidan-te',
    label: 'te-form',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan te-form.',
    patterns: [
      {
        currentSuffix: 'て',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'te-form',
        currentFormLabel: 'te-form',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-past',
    label: 'past',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan past tense.',
    patterns: [
      {
        currentSuffix: 'た',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'past',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-negative',
    label: 'negative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan negative form with ない.',
    patterns: [
      {
        currentSuffix: 'ない',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'negative',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-polite',
    label: 'polite',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan polite form with ます.',
    patterns: [
      {
        currentSuffix: 'ます',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'polite',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        readingTransform: { from: 'る', to: 'ます' }
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-volitional',
    label: 'volitional',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan volitional form.',
    patterns: [
      {
        currentSuffix: 'よう',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'volitional',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-imperative',
    label: 'imperative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan imperative form.',
    patterns: [
      {
        currentSuffix: 'ろ',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'imperative',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-causative',
    label: 'causative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Ichidan causative form with させる.',
    patterns: [
      {
        currentSuffix: 'させる',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'causative',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-passive',
    label: 'passive',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Ichidan passive with られる.',
    patterns: [
      {
        currentSuffix: 'られる',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'passive',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-potential',
    label: 'potential',
    kind: 'inflection',
    category: 'verb',
    certainty: 'possible',
    explanation: 'Ichidan potential with られる. This overlaps with passive usage.',
    patterns: [
      {
        currentSuffix: 'られる',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'potential',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 7
      }
    ]
  }),
  makeRule({
    id: 'verb-ichidan-desiderative',
    label: 'desiderative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Ichidan desiderative with たい.',
    patterns: [
      {
        currentSuffix: 'たい',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'desiderative',
        currentFormLabel: 'desiderative',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 8,
        readingTransform: { from: 'る', to: 'たい' }
      }
    ]
  }),
  makeRule({
    id: 'verb-godan-te',
    label: 'te-form',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Godan te/de-form including 行く -> 行って.',
    patterns: Object.entries(godan).map(([ending, values]) => {
      const isDeForm = values.te.endsWith('で');
      return {
        currentSuffix: values.te,
        previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
        currentPos: 'verb',
        currentSubtype: isDeForm ? 'de-form' : 'te-form',
        currentFormLabel: isDeForm ? 'de-form' : 'te-form',
        previousPos: 'verb',
        previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        previousFormLabel: 'dictionary form',
        scoreDelta: 12 + (ending === 'iku' ? 2 : 0)
      };
    })
  }),
  makeRule({
    id: 'verb-godan-past',
    label: 'past',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Godan past tense including 行く -> 行った.',
    patterns: godanPatterns('past', 'past', 11)
  }),
  makeRule({
    id: 'verb-godan-negative',
    label: 'negative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Godan negative with the a-row stem plus ない.',
    patterns: godanStemPatterns('a', 'ない', 'negative', 11)
  }),
  makeRule({
    id: 'verb-godan-polite',
    label: 'polite',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Godan polite with the i-row stem plus ます.',
    patterns: godanStemPatterns('i', 'ます', 'polite', 10)
  }),
  makeRule({
    id: 'verb-godan-volitional',
    label: 'volitional',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Godan volitional with the o-row stem plus う.',
    patterns: godanStemPatterns('o', 'う', 'volitional', 9)
  }),
  makeRule({
    id: 'verb-godan-imperative',
    label: 'imperative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Godan imperative with the e-row ending.',
    patterns: Object.entries(godan).map(([ending, values]) => ({
      currentSuffix: values.e,
      previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
      currentPos: 'verb',
      currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
      currentFormLabel: 'imperative',
      previousPos: 'verb',
      previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
      previousFormLabel: 'dictionary form',
      scoreDelta: 10 + (ending === 'iku' ? 2 : 0)
    }))
  }),
  makeRule({
    id: 'verb-godan-causative',
    label: 'causative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Godan causative with the a-row stem plus せる.',
    patterns: godanStemPatterns('a', 'せる', 'causative', 9)
  }),
  makeRule({
    id: 'verb-godan-passive',
    label: 'passive',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Godan passive with the a-row stem plus れる.',
    patterns: godanStemPatterns('a', 'れる', 'passive', 9)
  }),
  makeRule({
    id: 'verb-godan-potential',
    label: 'potential',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Godan potential with the e-row stem plus る.',
    patterns: Object.entries(godan).map(([ending, values]) => ({
      currentSuffix: `${values.e}る`,
      previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
      currentPos: 'verb',
      currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
      currentFormLabel: 'potential',
      previousPos: 'verb',
      previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
      previousFormLabel: 'dictionary form',
      scoreDelta: 8 + (ending === 'iku' ? 2 : 0)
    }))
  }),
  makeRule({
    id: 'verb-godan-desiderative',
    label: 'desiderative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Godan desiderative with the i-row stem plus たい.',
    patterns: godanStemPatterns('i', 'たい', 'desiderative', 8)
  }),
  makeRule({
    id: 'verb-suru-te',
    label: 'te-form',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru te-form.',
    patterns: [
      {
        currentSuffix: 'して',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'te-form',
        currentFormLabel: 'te-form',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 12,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-past',
    label: 'past',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru past tense.',
    patterns: [
      {
        currentSuffix: 'した',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'past',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-negative',
    label: 'negative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru negative form.',
    patterns: [
      {
        currentSuffix: 'しない',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'negative',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-polite',
    label: 'polite',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru polite form.',
    patterns: [
      {
        currentSuffix: 'します',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'polite',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-volitional',
    label: 'volitional',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru volitional form.',
    patterns: [
      {
        currentSuffix: 'しよう',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'volitional',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-imperative',
    label: 'imperative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru imperative forms.',
    patterns: [
      {
        currentSuffix: 'しろ',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'imperative',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      },
      {
        currentSuffix: 'せよ',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'imperative',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 8,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-passive',
    label: 'passive',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Suru passive with される.',
    patterns: [
      {
        currentSuffix: 'される',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'passive',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 8,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-suru-causative',
    label: 'causative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Suru causative with させる.',
    patterns: [
      {
        currentSuffix: 'させる',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'causative',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 12,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-te',
    label: 'te-form',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Kuru te-form.',
    patterns: [
      {
        currentSuffix: 'きて',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'te-form',
        currentFormLabel: 'te-form',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 12,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-past',
    label: 'past',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Kuru past tense.',
    patterns: [
      {
        currentSuffix: 'きた',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'past',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-negative',
    label: 'negative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Kuru negative form.',
    patterns: [
      {
        currentSuffix: 'こない',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'negative',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-polite',
    label: 'polite',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Kuru polite form.',
    patterns: [
      {
        currentSuffix: 'きます',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'polite',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-volitional',
    label: 'volitional',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Kuru volitional form.',
    patterns: [
      {
        currentSuffix: 'こよう',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'volitional',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-imperative',
    label: 'imperative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Kuru imperative form.',
    patterns: [
      {
        currentSuffix: 'こい',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'imperative',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-passive',
    label: 'passive',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Kuru passive or potential with こられる.',
    patterns: [
      {
        currentSuffix: 'こられる',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'passive',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 8,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-potential',
    label: 'potential',
    kind: 'inflection',
    category: 'verb',
    certainty: 'possible',
    explanation: 'Kuru potential with こられる. This overlaps with passive usage.',
    patterns: [
      {
        currentSuffix: 'こられる',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'potential',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 7,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-kuru-causative',
    label: 'causative',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Kuru causative form.',
    patterns: [
      {
        currentSuffix: 'こさせる',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'causative',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      },
      {
        currentSuffix: '来させる',
        previousSuffix: '来る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'causative',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 11,
        allowEmptyStem: true,
        readingTransform: { from: 'くる', to: 'こさせる' }
      }
    ]
  }),
  makeRule({
    id: 'verb-negative-past',
    label: 'past',
    kind: 'inflection',
    category: 'verb',
    certainty: 'certain',
    explanation: 'Past tense applied to a verb negative ending in ない.',
    patterns: [
      {
        currentSuffix: 'なかった',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'negative',
        currentFormLabel: 'negative past',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-desiderative-negative',
    label: 'negative',
    kind: 'auxiliary',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Negative built on the desiderative たい form.',
    patterns: [
      {
        currentSuffix: 'たくない',
        previousSuffix: 'たい',
        currentPos: 'verb',
        currentSubtype: 'desiderative',
        currentFormLabel: 'negative',
        previousPos: 'verb',
        previousSubtype: 'desiderative',
        previousFormLabel: 'desiderative',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'verb-desiderative-negative-past',
    label: 'past',
    kind: 'auxiliary',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Past tense applied to a negative desiderative chain.',
    patterns: [
      {
        currentSuffix: 'たくなかった',
        previousSuffix: 'たくない',
        currentPos: 'verb',
        currentSubtype: 'desiderative',
        currentFormLabel: 'negative past',
        previousPos: 'verb',
        previousSubtype: 'desiderative',
        previousFormLabel: 'negative',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'verb-godan-causative-passive',
    label: 'passive',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Godan causative-passive with される built on the causative せる.',
    patterns: [
      {
        currentSuffix: 'される',
        previousSuffix: 'せる',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'passive',
        previousPos: 'verb',
        previousFormLabel: 'causative',
        scoreDelta: 10
      }
    ]
  }),
  contractedGodanSuCausativePassiveRule(),
  makeRule({
    id: 'verb-progressive-iru',
    label: 'progressive/resultative',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Auxiliary いる attaches to te/de-forms to mark ongoing or resultant state.',
    patterns: [
      {
        currentSuffix: 'ている',
        previousSuffix: 'て',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'progressive/resultative',
        previousPos: 'verb',
        previousSubtype: 'te-form',
        previousFormLabel: 'te-form',
        scoreDelta: 11
      },
      {
        currentSuffix: 'でいる',
        previousSuffix: 'で',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'progressive/resultative',
        previousPos: 'verb',
        previousSubtype: 'de-form',
        previousFormLabel: 'de-form',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-progressive-contraction',
    label: 'contraction ている → てる',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'likely',
    explanation: 'Common colloquial contraction of ている / でいる.',
    patterns: [
      {
        currentSuffix: 'てる',
        previousSuffix: 'ている',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'contracted progressive',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'progressive/resultative',
        scoreDelta: 10
      },
      {
        currentSuffix: 'でる',
        previousSuffix: 'でいる',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'contracted progressive',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'progressive/resultative',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-oku',
    label: 'auxiliary oku',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: 'Auxiliary おく attaches to te/de-forms to mark preparation or leaving something as is.',
    patterns: [
      {
        currentSuffix: 'ておく',
        previousSuffix: 'て',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'auxiliary oku',
        previousPos: 'verb',
        previousSubtype: 'te-form',
        previousFormLabel: 'te-form',
        scoreDelta: 12
      },
      {
        currentSuffix: 'でおく',
        previousSuffix: 'で',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'auxiliary oku',
        previousPos: 'verb',
        previousSubtype: 'de-form',
        previousFormLabel: 'de-form',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-oku-contraction',
    label: 'contraction ておく → とく',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'certain',
    explanation: 'Common contraction of ておく / でおく.',
    patterns: [
      {
        currentSuffix: 'とく',
        previousSuffix: 'ておく',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'contracted auxiliary oku',
        previousPos: 'verb',
        previousSubtype: 'godan-ku',
        previousFormLabel: 'auxiliary oku',
        scoreDelta: 12
      },
      {
        currentSuffix: 'どく',
        previousSuffix: 'でおく',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'contracted auxiliary oku',
        previousPos: 'verb',
        previousSubtype: 'godan-ku',
        previousFormLabel: 'auxiliary oku',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-oku-te-contraction',
    label: 'contraction ておいて → といて',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'certain',
    explanation: 'Common contraction of the te-form of ておく / でおく.',
    patterns: [
      {
        currentSuffix: 'といて',
        previousSuffix: 'ておいて',
        currentPos: 'verb',
        currentSubtype: 'te-form',
        currentFormLabel: 'contracted te-form of oku',
        previousPos: 'verb',
        previousSubtype: 'te-form',
        previousFormLabel: 'te-form of auxiliary oku',
        scoreDelta: 12
      },
      {
        currentSuffix: 'どいて',
        previousSuffix: 'でおいて',
        currentPos: 'verb',
        currentSubtype: 'te-form',
        currentFormLabel: 'contracted te-form of oku',
        previousPos: 'verb',
        previousSubtype: 'te-form',
        previousFormLabel: 'te-form of auxiliary oku',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-oku-imperative',
    label: 'imperative',
    kind: 'inflection',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Imperative built on the auxiliary おく chain.',
    patterns: [
      {
        currentSuffix: 'ておけ',
        previousSuffix: 'ておく',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'imperative',
        previousPos: 'verb',
        previousSubtype: 'godan-ku',
        previousFormLabel: 'auxiliary oku',
        scoreDelta: 11
      },
      {
        currentSuffix: 'でおけ',
        previousSuffix: 'でおく',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'imperative',
        previousPos: 'verb',
        previousSubtype: 'godan-ku',
        previousFormLabel: 'auxiliary oku',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-oku-imperative-contraction',
    label: 'contraction ておけ → とけ',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'likely',
    explanation: 'Common contraction of the imperative built on ておく / でおく.',
    patterns: [
      {
        currentSuffix: 'とけ',
        previousSuffix: 'ておけ',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'contracted imperative of oku',
        previousPos: 'verb',
        previousSubtype: 'godan-ku',
        previousFormLabel: 'imperative',
        scoreDelta: 12
      },
      {
        currentSuffix: 'どけ',
        previousSuffix: 'でおけ',
        currentPos: 'verb',
        currentSubtype: 'godan-ku',
        currentFormLabel: 'contracted imperative of oku',
        previousPos: 'verb',
        previousSubtype: 'godan-ku',
        previousFormLabel: 'imperative',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-negative-connective',
    label: 'negative connective',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Connective ないで built from a negative verb form.',
    patterns: [
      {
        currentSuffix: 'ないで',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'negative connective',
        currentFormLabel: 'negative connective',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-shimau',
    label: 'auxiliary shimau',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Auxiliary しまう attaches to te/de-forms and often adds completion, finality, or regrettable nuance.',
    patterns: [
      {
        currentSuffix: 'てしまう',
        previousSuffix: 'て',
        currentPos: 'verb',
        currentSubtype: 'godan-u',
        currentFormLabel: 'auxiliary shimau',
        previousPos: 'verb',
        previousSubtype: 'te-form',
        previousFormLabel: 'te-form',
        scoreDelta: 11
      },
      {
        currentSuffix: 'でしまう',
        previousSuffix: 'で',
        currentPos: 'verb',
        currentSubtype: 'godan-u',
        currentFormLabel: 'auxiliary shimau',
        previousPos: 'verb',
        previousSubtype: 'de-form',
        previousFormLabel: 'de-form',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-shimau-contraction',
    label: 'contraction てしまう → ちゃう',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'likely',
    explanation: 'Common contraction of てしまう / でしまう.',
    patterns: [
      {
        currentSuffix: 'ちゃう',
        previousSuffix: 'てしまう',
        currentPos: 'verb',
        currentSubtype: 'godan-u',
        currentFormLabel: 'contracted auxiliary shimau',
        previousPos: 'verb',
        previousSubtype: 'godan-u',
        previousFormLabel: 'auxiliary shimau',
        scoreDelta: 12
      },
      {
        currentSuffix: 'じゃう',
        previousSuffix: 'でしまう',
        currentPos: 'verb',
        currentSubtype: 'godan-u',
        currentFormLabel: 'contracted auxiliary shimau',
        previousPos: 'verb',
        previousSubtype: 'godan-u',
        previousFormLabel: 'auxiliary shimau',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-kuru',
    label: 'auxiliary kuru',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Auxiliary くる attaches to te/de-forms and often adds movement toward the speaker or change over time.',
    patterns: [
      {
        currentSuffix: 'てくる',
        previousSuffix: 'て',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'auxiliary kuru',
        previousPos: 'verb',
        previousSubtype: 'te-form',
        previousFormLabel: 'te-form',
        scoreDelta: 11
      },
      {
        currentSuffix: 'でくる',
        previousSuffix: 'で',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'auxiliary kuru',
        previousPos: 'verb',
        previousSubtype: 'de-form',
        previousFormLabel: 'de-form',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-aux-naru-negative',
    label: 'auxiliary naru',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Auxiliary なる built on a negative base often marks becoming unable or ending up not doing something.',
    patterns: [
      {
        currentSuffix: 'なくなる',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'godan-ru',
        currentFormLabel: 'auxiliary naru',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 11
      },
      {
        currentSuffix: 'くなくなる',
        previousSuffix: 'くない',
        currentPos: 'verb',
        currentSubtype: 'godan-ru',
        currentFormLabel: 'auxiliary naru',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'negative',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'verb-request-kure',
    label: 'request',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: 'Adds the helper くれ after a conjunctive form to ask someone to do something.',
    patterns: [
      {
        currentSuffix: 'くれ',
        previousSuffix: '',
        currentPos: 'verb',
        currentSubtype: 'request',
        currentFormLabel: 'request',
        previousPos: 'verb',
        previousFormLabel: 'connective',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-aspect-kakeru',
    label: 'aspect kakeru',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Auxiliary かける often marks that an action has started or is partway underway.',
    patterns: [
      {
        currentSuffix: 'かける',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'aspect kakeru',
        previousPos: 'verb',
        previousFormLabel: 'verb chain',
        scoreDelta: 9
      }
    ]
  }),
  makeRule({
    id: 'verb-aspect-ppanashi',
    label: 'left as-is',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Suffix-like っぱなし often marks leaving something that way after the action, often with an undertone of carelessness or lack of proper follow-through.',
    patterns: [
      {
        currentSuffix: 'っぱなし',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'left as-is',
        currentFormLabel: 'left as-is',
        previousPos: 'verb',
        previousFormLabel: 'verb chain',
        scoreDelta: 9
      }
    ]
  }),
  makeRule({
    id: 'verb-godan-appearance',
    label: 'appearance/seeming',
    kind: 'auxiliary',
    category: 'evidential',
    certainty: 'possible',
    explanation: 'Appearance そう built from a verb stem, as in ちゃいそう or 行きそう.',
    patterns: godanStemPatterns('i', 'そう', 'appearance/seeming', 6)
  }),
  makeRule({
    id: 'verb-conditional-ba',
    label: 'conditional',
    kind: 'inflection',
    category: 'verb',
    certainty: 'likely',
    explanation: 'Positive conditional built with the -ば form.',
    patterns: [
      ...Object.entries(godan).map(([ending, values]) => ({
        currentSuffix: `${values.e}ば`,
        previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
        currentPos: 'verb' as const,
        currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        currentFormLabel: 'conditional',
        previousPos: 'verb' as const,
        previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        previousFormLabel: 'dictionary form',
        scoreDelta: 9 + (ending === 'iku' ? 2 : 0)
      })),
      {
        currentSuffix: 'れば',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'conditional',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      },
      {
        currentSuffix: 'すれば',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'conditional',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      },
      {
        currentSuffix: 'くれば',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'conditional',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-adj-yoi',
    label: 'adj. よい',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Adds the adjective よい after a prior conditional. This node identifies the attached よい itself, before any later past step adds hindsight or regret.',
    patterns: [
      {
        currentSuffix: 'よい',
        previousSuffix: '',
        currentPos: 'verb',
        currentSubtype: 'yoi',
        currentFormLabel: 'adj. よい',
        previousPos: 'verb',
        previousFormLabel: 'conditional',
        scoreDelta: 8
      }
    ]
  }),
  makeRule({
    id: 'verb-regret-past',
    label: 'past',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: 'Past tense applied to conditional よい, yielding the hindsight or regret reading in よかった.',
    patterns: [
      {
        currentSuffix: 'よかった',
        previousSuffix: 'よい',
        currentPos: 'verb',
        currentSubtype: 'regret',
        currentFormLabel: 'past',
        previousPos: 'verb',
        previousSubtype: 'yoi',
        previousFormLabel: 'adj. よい',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'i-adjective-adverbial',
    label: 'adverbial',
    kind: 'inflection',
    category: 'adjective',
    certainty: 'certain',
    explanation: 'I-adjective adverbial form with く.',
    patterns: [
      {
        currentSuffix: 'く',
        previousSuffix: 'い',
        currentPos: 'i-adjective',
        currentSubtype: 'i-adjective',
        currentFormLabel: 'adverbial',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'i-adjective-negative',
    label: 'negative',
    kind: 'auxiliary',
    category: 'adjective',
    certainty: 'certain',
    explanation: 'I-adjective negative with ない.',
    patterns: [
      {
        currentSuffix: 'くない',
        previousSuffix: 'く',
        currentPos: 'i-adjective',
        currentSubtype: 'i-adjective',
        currentFormLabel: 'negative',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'adverbial',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'i-adjective-past',
    label: 'past',
    kind: 'inflection',
    category: 'adjective',
    certainty: 'certain',
    explanation: 'I-adjective past tense.',
    patterns: [
      {
        currentSuffix: 'かった',
        previousSuffix: 'い',
        currentPos: 'i-adjective',
        currentSubtype: 'i-adjective',
        currentFormLabel: 'past',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10
      }
    ]
  }),
  makeRule({
    id: 'i-adjective-negative-past',
    label: 'past',
    kind: 'inflection',
    category: 'adjective',
    certainty: 'certain',
    explanation: 'Past tense applied to the negative i-adjective chain.',
    patterns: [
      {
        currentSuffix: 'くなかった',
        previousSuffix: 'くない',
        currentPos: 'i-adjective',
        currentSubtype: 'i-adjective',
        currentFormLabel: 'negative past',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'negative',
        scoreDelta: 11
      }
    ]
  }),
  makeRule({
    id: 'i-adjective-appearance',
    label: 'appearance/seeming',
    kind: 'auxiliary',
    category: 'evidential',
    certainty: 'possible',
    explanation: 'Appearance そう built from an i-adjective stem.',
    patterns: [
      {
        currentSuffix: 'そう',
        previousSuffix: 'い',
        currentPos: 'auxiliary',
        currentSubtype: 'appearance',
        currentFormLabel: 'appearance/seeming',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'dictionary form',
        scoreDelta: 6
      }
    ]
  }),
  makeRule({
    id: 'verb-classical-negative-zu',
    label: 'classical negative',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Classical negative ず built from the plain verb.',
    patterns: [
      {
        currentSuffix: 'ず',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'classical negative',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      },
      ...Object.entries(godan).map(([ending, values]) => ({
        currentSuffix: `${values.a}ず`,
        previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
        currentPos: 'verb' as const,
        currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        currentFormLabel: 'classical negative',
        previousPos: 'verb' as const,
        previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      })),
      {
        currentSuffix: 'せず',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'classical negative',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      },
      {
        currentSuffix: 'こず',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'classical negative',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-archaic-negative-zaru',
    label: 'archaic negative',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Archaic negative ざる built from the plain verb.',
    patterns: [
      {
        currentSuffix: 'ざる',
        previousSuffix: 'る',
        currentPos: 'verb',
        currentSubtype: 'ichidan',
        currentFormLabel: 'archaic negative',
        previousPos: 'verb',
        previousSubtype: 'ichidan',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      },
      ...Object.entries(godan).map(([ending, values]) => ({
        currentSuffix: `${values.a}ざる`,
        previousSuffix: godanDictionaryEndings[ending as keyof typeof godanDictionaryEndings],
        currentPos: 'verb' as const,
        currentSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        currentFormLabel: 'archaic negative',
        previousPos: 'verb' as const,
        previousSubtype: ending === 'iku' ? 'godan-iku' : `godan-${ending}`,
        previousFormLabel: 'dictionary form',
        scoreDelta: 9
      })),
      {
        currentSuffix: 'せざる',
        previousSuffix: 'する',
        currentPos: 'verb',
        currentSubtype: 'suru',
        currentFormLabel: 'archaic negative',
        previousPos: 'verb',
        previousSubtype: 'suru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      },
      {
        currentSuffix: 'こざる',
        previousSuffix: 'くる',
        currentPos: 'verb',
        currentSubtype: 'kuru',
        currentFormLabel: 'archaic negative',
        previousPos: 'verb',
        previousSubtype: 'kuru',
        previousFormLabel: 'dictionary form',
        scoreDelta: 9,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-soft-double-negative-wa',
    label: 'soft double negation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Pattern like なくはない softens a negative into a hedged positive meaning.',
    patterns: [
      {
        currentSuffix: 'なくはない',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'soft double negation',
        currentFormLabel: 'soft double negation',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 12
      },
      {
        currentSuffix: 'くなくはない',
        previousSuffix: 'くない',
        currentPos: 'i-adjective',
        currentSubtype: 'soft double negation',
        currentFormLabel: 'soft double negation',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'negative',
        scoreDelta: 12,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-soft-double-negative-mo',
    label: 'soft double negation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Pattern like なくもない softens a negative into a weaker, hedged positive.',
    patterns: [
      {
        currentSuffix: 'なくもない',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'soft double negation',
        currentFormLabel: 'soft double negation',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 12
      },
      {
        currentSuffix: 'くもない',
        previousSuffix: 'く',
        currentPos: 'i-adjective',
        currentSubtype: 'soft double negation',
        currentFormLabel: 'soft double negation',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'adverbial',
        scoreDelta: 12,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'verb-soft-double-negative-kotoha',
    label: 'soft double negation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Pattern like ないことはない softens a negative into a qualified positive meaning.',
    patterns: [
      {
        currentSuffix: 'ないことはない',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'soft double negation',
        currentFormLabel: 'soft double negation',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 12
      }
    ]
  }),
  makeRule({
    id: 'verb-compulsion-naidewa-irarenai',
    label: 'internal compulsion',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Fixed pattern ないではいられない expresses an internal inability to refrain from doing something.',
    patterns: [
      {
        currentSuffix: 'ではいられない',
        previousSuffix: 'で',
        currentPos: 'verb',
        currentSubtype: 'internal compulsion',
        currentFormLabel: 'internal compulsion',
        previousPos: 'verb',
        previousSubtype: 'negative connective',
        previousFormLabel: 'negative connective',
        scoreDelta: 13
      }
    ]
  }),
  makeRule({
    id: 'verb-compulsion-zu-niwa-irarenai',
    label: 'internal compulsion',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Fixed pattern ずにはいられない expresses an internal inability to refrain from doing something.',
    patterns: [
      {
        currentSuffix: 'ずにはいられない',
        previousSuffix: 'ず',
        currentPos: 'verb',
        currentSubtype: 'internal compulsion',
        currentFormLabel: 'internal compulsion',
        previousPos: 'verb',
        previousFormLabel: 'classical negative',
        scoreDelta: 13
      }
    ]
  }),
  makeRule({
    id: 'verb-obligation-zaruwoenai',
    label: 'obligation',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Fixed obligation pattern ざるを得ない means to have no choice but to do something.',
    patterns: [
      {
        currentSuffix: 'ざるを得ない',
        previousSuffix: 'ざる',
        currentPos: 'verb',
        currentSubtype: 'obligation',
        currentFormLabel: 'obligation',
        previousPos: 'verb',
        previousFormLabel: 'archaic negative',
        scoreDelta: 14
      }
    ]
  }),
  makeRule({
    id: 'verb-constraint-wakenihaikanai',
    label: 'external compulsion',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'likely',
    explanation: 'Fixed pattern ないわけにはいかない expresses that circumstances or duty make avoiding the action unrealistic.',
    patterns: [
      {
        currentSuffix: 'ないわけにはいかない',
        previousSuffix: 'ない',
        currentPos: 'verb',
        currentSubtype: 'external compulsion',
        currentFormLabel: 'external compulsion',
        previousPos: 'verb',
        previousSubtype: 'unknown-negative',
        previousFormLabel: 'negative',
        scoreDelta: 14
      }
    ]
  }),
  makeRule({
    id: 'copula-plain-past',
    label: 'past',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Past tense applied to the plain copula.',
    patterns: [
      {
        currentSuffix: 'だった',
        previousSuffix: 'だ',
        currentPos: 'copula',
        currentSubtype: 'plain-copula',
        currentFormLabel: 'past',
        previousPos: 'copula',
        previousSubtype: 'plain-copula',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-negative-uncontracted',
    label: 'negative',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Negative copula built on では.',
    patterns: [
      {
        currentSuffix: 'ではない',
        previousSuffix: 'では',
        currentPos: 'copula',
        currentSubtype: 'contrastive-copula',
        currentFormLabel: 'negative',
        previousPos: 'copula',
        previousSubtype: 'contrastive-copula',
        previousFormLabel: 'copula connective',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-negative-contraction-janai',
    label: 'contraction ではない → じゃない',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'certain',
    explanation: 'Common contraction of the negative copula ではない to じゃない.',
    patterns: [
      {
        currentSuffix: 'じゃない',
        previousSuffix: 'ではない',
        currentPos: 'copula',
        currentSubtype: 'contracted-copula',
        currentFormLabel: 'negative',
        previousPos: 'copula',
        previousSubtype: 'contrastive-copula',
        previousFormLabel: 'negative',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-negative-connective',
    label: 'negative connective',
    kind: 'copula',
    category: 'copula',
    certainty: 'likely',
    explanation: 'Connective じゃなくて built on the negative copula.',
    patterns: [
      {
        currentSuffix: 'じゃなくて',
        previousSuffix: 'じゃない',
        currentPos: 'copula',
        currentSubtype: 'contracted-copula',
        currentFormLabel: 'negative connective',
        previousPos: 'copula',
        previousSubtype: 'contracted-copula',
        previousFormLabel: 'negative',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-negative-past',
    label: 'past',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Past tense applied to the negative copula.',
    patterns: [
      {
        currentSuffix: 'じゃなかった',
        previousSuffix: 'じゃない',
        currentPos: 'copula',
        currentSubtype: 'contracted-copula',
        currentFormLabel: 'negative past',
        previousPos: 'copula',
        previousSubtype: 'contracted-copula',
        previousFormLabel: 'negative',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-contraction-ja',
    label: 'contraction では → じゃ',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'certain',
    explanation: 'Common contraction of では to じゃ.',
    patterns: [
      {
        currentSuffix: 'じゃ',
        previousSuffix: 'では',
        currentPos: 'copula',
        currentSubtype: 'contracted-copula',
        currentFormLabel: 'contracted copula',
        previousPos: 'copula',
        previousSubtype: 'contrastive-copula',
        previousFormLabel: 'contrastive copula',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-base-link',
    label: 'copula connective',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Connective では built from the copula base.',
    patterns: [
      {
        currentSuffix: 'では',
        previousSuffix: 'だ',
        currentPos: 'copula',
        currentSubtype: 'contrastive-copula',
        currentFormLabel: 'contrastive copula',
        previousPos: 'copula',
        previousSubtype: 'plain-copula',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-polite',
    label: 'polite',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Polite copula です built from だ.',
    patterns: [
      {
        currentSuffix: 'です',
        previousSuffix: 'だ',
        currentPos: 'copula',
        currentSubtype: 'polite-copula',
        currentFormLabel: 'polite',
        previousPos: 'copula',
        previousSubtype: 'plain-copula',
        previousFormLabel: 'dictionary form',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'na-adjective-copula-polite',
    label: 'polite',
    kind: 'copula',
    category: 'copula',
    certainty: 'likely',
    explanation: 'Na-adjective followed by the polite copula です.',
    patterns: [
      {
        currentSuffix: 'です',
        previousSuffix: '',
        currentPos: 'copula',
        currentSubtype: 'polite-copula',
        currentFormLabel: 'copular chain',
        previousPos: 'na-adjective',
        previousSubtype: 'na-adjective',
        previousFormLabel: 'dictionary form',
        scoreDelta: 8
      }
    ]
  }),
  makeRule({
    id: 'copula-polite-past',
    label: 'past',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Past tense applied to the polite copula.',
    patterns: [
      {
        currentSuffix: 'でした',
        previousSuffix: 'です',
        currentPos: 'copula',
        currentSubtype: 'polite-copula',
        currentFormLabel: 'polite past',
        previousPos: 'copula',
        previousSubtype: 'polite-copula',
        previousFormLabel: 'polite',
        scoreDelta: 10,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-negative-polite',
    label: 'negative',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Polite negative copula built on では or じゃ.',
    patterns: [
      {
        currentSuffix: 'ではありません',
        previousSuffix: 'では',
        currentPos: 'copula',
        currentSubtype: 'polite-negative-copula',
        currentFormLabel: 'polite negative',
        previousPos: 'copula',
        previousSubtype: 'contrastive-copula',
        previousFormLabel: 'contrastive copula',
        scoreDelta: 11,
        allowEmptyStem: true
      },
      {
        currentSuffix: 'じゃありません',
        previousSuffix: 'じゃ',
        currentPos: 'copula',
        currentSubtype: 'polite-negative-copula',
        currentFormLabel: 'polite negative',
        previousPos: 'copula',
        previousSubtype: 'contracted-copula',
        previousFormLabel: 'contracted copula',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'copula-negative-polite-past',
    label: 'past',
    kind: 'copula',
    category: 'copula',
    certainty: 'certain',
    explanation: 'Past tense applied to the polite negative copula.',
    patterns: [
      {
        currentSuffix: 'ではありませんでした',
        previousSuffix: 'ではありません',
        currentPos: 'copula',
        currentSubtype: 'polite-negative-copula',
        currentFormLabel: 'polite negative past',
        previousPos: 'copula',
        previousSubtype: 'polite-negative-copula',
        previousFormLabel: 'polite negative',
        scoreDelta: 11,
        allowEmptyStem: true
      },
      {
        currentSuffix: 'じゃありませんでした',
        previousSuffix: 'じゃありません',
        currentPos: 'copula',
        currentSubtype: 'polite-negative-copula',
        currentFormLabel: 'polite negative past',
        previousPos: 'copula',
        previousSubtype: 'polite-negative-copula',
        previousFormLabel: 'polite negative',
        scoreDelta: 11,
        allowEmptyStem: true
      }
    ]
  }),
  makeRule({
    id: 'na-adjective-copula-link',
    label: 'copula connective',
    kind: 'copula',
    category: 'copula',
    certainty: 'likely',
    explanation: 'Na-adjective followed by the copular connective では.',
    patterns: [
      {
        currentSuffix: 'では',
        previousSuffix: '',
        currentPos: 'copula',
        currentSubtype: 'contrastive-copula',
        currentFormLabel: 'copular chain',
        previousPos: 'na-adjective',
        previousSubtype: 'na-adjective',
        previousFormLabel: 'dictionary form',
        scoreDelta: 8
      }
    ]
  }),
  makeRule({
    id: 'negative-conditional-naiba',
    label: 'negative conditional',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: 'Negative conditional なければ built from ない.',
    patterns: negativeConditionalPatterns('なければ', 'ない', 10)
  }),
  makeRule({
    id: 'negative-conditional-nakutewa',
    label: 'negative conditional',
    kind: 'auxiliary',
    category: 'auxiliary',
    certainty: 'certain',
    explanation: 'Negative conditional なくては built from ない.',
    patterns: negativeConditionalPatterns('なくては', 'ない', 10)
  }),
  makeRule({
    id: 'negative-conditional-contraction-nakya',
    label: 'contraction なければ → なきゃ',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'certain',
    explanation: 'Common contraction of なければ.',
    patterns: negativeConditionalContractionPatterns('なきゃ', 'なければ', 12)
  }),
  makeRule({
    id: 'negative-conditional-contraction-nakucha',
    label: 'contraction なくては → なくちゃ',
    kind: 'contraction',
    category: 'contraction',
    certainty: 'certain',
    explanation: 'Common contraction of なくては.',
    patterns: negativeConditionalContractionPatterns('なくちゃ', 'なくては', 12)
  }),
  obligationRule({
    id: 'obligation-nakereba-naranai',
    currentSuffix: 'なければならない',
    previousSuffix: 'なければ',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なければならない.'
  }),
  obligationRule({
    id: 'obligation-nakereba-narimasen',
    currentSuffix: 'なければなりません',
    previousSuffix: 'なければ',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なければなりません.'
  }),
  obligationRule({
    id: 'obligation-nakutewa-naranai',
    currentSuffix: 'なくてはならない',
    previousSuffix: 'なくては',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なくてはならない.'
  }),
  obligationRule({
    id: 'obligation-nakutewa-narimasen',
    currentSuffix: 'なくてはなりません',
    previousSuffix: 'なくては',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なくてはなりません.'
  }),
  obligationRule({
    id: 'obligation-nakereba-ikenai',
    currentSuffix: 'なければいけない',
    previousSuffix: 'なければ',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なければいけない.'
  }),
  obligationRule({
    id: 'obligation-nakereba-ikemasen',
    currentSuffix: 'なければいけません',
    previousSuffix: 'なければ',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なければいけません.'
  }),
  obligationRule({
    id: 'obligation-nakutewa-ikenai',
    currentSuffix: 'なくてはいけない',
    previousSuffix: 'なくては',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なくてはいけない.'
  }),
  obligationRule({
    id: 'obligation-nakutewa-ikemasen',
    currentSuffix: 'なくてはいけません',
    previousSuffix: 'なくては',
    previousFormLabel: 'negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なくてはいけません.'
  }),
  obligationRule({
    id: 'obligation-nakya-naranai',
    currentSuffix: 'なきゃならない',
    previousSuffix: 'なきゃ',
    previousFormLabel: 'contracted negative conditional',
    scoreDelta: 15,
    explanation: 'Obligation pattern built with なきゃならない.'
  }),
  obligationRule({
    id: 'obligation-nakucha-naranai',
    currentSuffix: 'なくちゃならない',
    previousSuffix: 'なくちゃ',
    previousFormLabel: 'contracted negative conditional',
    scoreDelta: 15,
    explanation: 'Obligation pattern built with なくちゃならない.'
  }),
  obligationRule({
    id: 'obligation-nakya-ikenai',
    currentSuffix: 'なきゃいけない',
    previousSuffix: 'なきゃ',
    previousFormLabel: 'contracted negative conditional',
    scoreDelta: 15,
    explanation: 'Obligation pattern built with なきゃいけない.'
  }),
  obligationRule({
    id: 'obligation-nakucha-ikenai',
    currentSuffix: 'なくちゃいけない',
    previousSuffix: 'なくちゃ',
    previousFormLabel: 'contracted negative conditional',
    scoreDelta: 15,
    explanation: 'Obligation pattern built with なくちゃいけない.'
  }),
  negativeObligationRule({
    id: 'obligation-naito-ikenai',
    currentSuffix: 'ないといけない',
    previousSuffix: 'ない',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with ないといけない.'
  }),
  negativeObligationRule({
    id: 'obligation-naito-ikemasen',
    currentSuffix: 'ないといけません',
    previousSuffix: 'ない',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with ないといけません.'
  }),
  negativeObligationRule({
    id: 'obligation-naito-dame',
    currentSuffix: 'ないとだめ',
    previousSuffix: 'ない',
    scoreDelta: 13,
    explanation: 'Obligation pattern built with ないとだめ.'
  }),
  negativeObligationRule({
    id: 'obligation-naito-dame-katakana',
    currentSuffix: 'ないとダメ',
    previousSuffix: 'ない',
    scoreDelta: 13,
    explanation: 'Obligation pattern built with ないとダメ.'
  }),
  obligationRule({
    id: 'obligation-nakya-dame',
    currentSuffix: 'なきゃだめ',
    previousSuffix: 'なきゃ',
    previousFormLabel: 'contracted negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なきゃだめ.'
  }),
  obligationRule({
    id: 'obligation-nakya-dame-katakana',
    currentSuffix: 'なきゃダメ',
    previousSuffix: 'なきゃ',
    previousFormLabel: 'contracted negative conditional',
    scoreDelta: 14,
    explanation: 'Obligation pattern built with なきゃダメ.'
  }),
  bekiRule({
    id: 'obligation-beki-da',
    currentSuffix: 'べきだ',
    scoreDelta: 13,
    explanation: 'Obligation pattern built with べきだ.'
  }),
  bekiRule({
    id: 'obligation-beki-desu',
    currentSuffix: 'べきです',
    scoreDelta: 13,
    explanation: 'Obligation pattern built with べきです.'
  }),
  bekiRule({
    id: 'obligation-beki-dewa-nai',
    currentSuffix: 'べきではない',
    scoreDelta: 13,
    explanation: 'Obligation pattern built with べきではない.'
  }),
  bekiRule({
    id: 'obligation-beki-ja-nai',
    currentSuffix: 'べきじゃない',
    scoreDelta: 13,
    explanation: 'Obligation pattern built with べきじゃない.'
  }),
  obligationPastRule({
    id: 'obligation-past-naranai',
    currentSuffix: 'ならなかった',
    previousSuffix: 'ならない',
    scoreDelta: 12,
    explanation: 'Past tense applied to an obligation form ending in ならない.'
  }),
  obligationPastRule({
    id: 'obligation-past-ikenai',
    currentSuffix: 'いけなかった',
    previousSuffix: 'いけない',
    scoreDelta: 12,
    explanation: 'Past tense applied to an obligation form ending in いけない.'
  }),
  obligationPastRule({
    id: 'obligation-past-dame',
    currentSuffix: 'だめだった',
    previousSuffix: 'だめ',
    scoreDelta: 12,
    explanation: 'Past tense applied to an obligation form ending in だめ.'
  }),
  obligationPastRule({
    id: 'obligation-past-dame-katakana',
    currentSuffix: 'ダメだった',
    previousSuffix: 'ダメ',
    scoreDelta: 12,
    explanation: 'Past tense applied to an obligation form ending in ダメ.'
  }),
  obligationPastRule({
    id: 'obligation-past-beki-da',
    currentSuffix: 'べきだった',
    previousSuffix: 'べきだ',
    scoreDelta: 12,
    explanation: 'Past tense applied to the obligation form べきだ.'
  }),
  obligationPastRule({
    id: 'obligation-past-beki-dewa-nai',
    currentSuffix: 'べきではなかった',
    previousSuffix: 'べきではない',
    scoreDelta: 12,
    explanation: 'Past tense applied to the obligation form べきではない.'
  }),
  obligationPastRule({
    id: 'obligation-past-beki-ja-nai',
    currentSuffix: 'べきじゃなかった',
    previousSuffix: 'べきじゃない',
    scoreDelta: 12,
    explanation: 'Past tense applied to the obligation form べきじゃない.'
  }),
  obligationPastPoliteRule({
    id: 'obligation-past-polite-nakatta-desu',
    currentSuffix: 'なかったです',
    previousSuffix: 'なかった',
    scoreDelta: 10,
    explanation: 'Polite です attached after a past obligation form ending in なかった.'
  }),
  makeRule({
    id: 'evidential-hearsay',
    label: 'hearsay',
    kind: 'auxiliary',
    category: 'evidential',
    certainty: 'possible',
    explanation: 'Hearsay そうだ attached to a prior form.',
    patterns: [
      {
        currentSuffix: 'そうだ',
        previousSuffix: '',
        currentPos: 'auxiliary',
        currentSubtype: 'hearsay',
        currentFormLabel: 'hearsay',
        previousPos: 'verb',
        previousSubtype: 'unknown',
        previousFormLabel: 'prior form',
        scoreDelta: 5
      },
      {
        currentSuffix: 'そうだ',
        previousSuffix: '',
        currentPos: 'auxiliary',
        currentSubtype: 'hearsay',
        currentFormLabel: 'hearsay',
        previousPos: 'i-adjective',
        previousSubtype: 'i-adjective',
        previousFormLabel: 'prior form',
        scoreDelta: 5
      }
    ]
  })
];
