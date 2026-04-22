import bundledLexicon from '../../../public/data/lexicon.generated.json';
import { builtInExamples } from '../examples';
import { analyzeInput } from '../analysis';
import { createLexiconIndex } from '../lexicon';
import type { AnalysisResult, AnalysisPath, LexiconBundle } from '../types';
import { testLexiconBundle } from '../../test/testLexiconBundle';
import { describe, expect, it } from 'vitest';

function pathContainsSequence(result: AnalysisResult, path: AnalysisPath, sequence: readonly string[]) {
  const surfaces = path.nodeIds
    .map((nodeId) => result.nodes.find((node) => node.id === nodeId)?.surface)
    .filter((surface): surface is string => Boolean(surface));
  return sequence.every((surface, index) => surfaces[index] === surface);
}

function pathLabels(result: AnalysisResult, path: AnalysisPath) {
  return path.edgeIds
    .map((edgeId) => result.edges.find((edge) => edge.id === edgeId)?.label)
    .filter((label): label is string => Boolean(label));
}

function pathSurfaces(result: AnalysisResult, path: AnalysisPath) {
  return path.nodeIds
    .map((nodeId) => result.nodes.find((node) => node.id === nodeId)?.surface)
    .filter((surface): surface is string => Boolean(surface));
}

function pathEdges(result: AnalysisResult, path: AnalysisPath) {
  return path.edgeIds
    .map((edgeId) => result.edges.find((edge) => edge.id === edgeId))
    .filter((edge): edge is NonNullable<typeof edge> => Boolean(edge));
}

function pathInvariantViolation(
  result: AnalysisResult,
  path: AnalysisPath,
  lexicon?: ReturnType<typeof createLexiconIndex>
) {
  const labels = pathLabels(result, path);
  const surfaces = pathSurfaces(result, path);
  const edges = pathEdges(result, path);
  const rootNode = result.nodes.find((node) => node.id === path.nodeIds[0]);
  const rootEntry = rootNode?.lemmaId && lexicon ? lexicon.byId.get(rootNode.lemmaId) : undefined;

  for (let index = 0; index < labels.length - 1; index += 1) {
    const current = labels[index];
    const next = labels[index + 1];

    if (current === 'potential' && (next === 'passive' || next === 'potential')) {
      return `invalid ${current} -> ${next} stack via ${surfaces.join(' -> ')}`;
    }

    if (current === 'progressive/resultative' && next === 'passive') {
      return `invalid ${current} -> ${next} stack via ${surfaces.join(' -> ')}`;
    }

    if (edges[index]?.ruleId === 'verb-aux-kuru' && edges[index + 1]?.ruleId === 'verb-godan-imperative') {
      return `invalid auxiliary kuru -> imperative stack via ${surfaces.join(' -> ')}`;
    }
  }

  if (
    labels.includes('contraction させられる → せられる') &&
    rootEntry?.posClass === 'verb' &&
    rootEntry.subtype !== 'godan-su'
  ) {
    return `contracted godan-su causative-passive applied to non-godan-su root ${rootNode?.surface}`;
  }

  return undefined;
}

function collectResultInvariantViolations(
  result: AnalysisResult,
  input: string,
  lexicon?: ReturnType<typeof createLexiconIndex>
) {
  return result.paths
    .map((path) => {
      const reason = pathInvariantViolation(result, path, lexicon);
      if (!reason) {
        return undefined;
      }

      return {
        input,
        reason,
        labels: pathLabels(result, path),
        surfaces: pathSurfaces(result, path)
      };
    })
    .filter((issue): issue is NonNullable<typeof issue> => Boolean(issue));
}

function bestHeadword(result: AnalysisResult, lexicon: ReturnType<typeof createLexiconIndex>) {
  const certaintyScore = {
    certain: 3,
    likely: 2,
    possible: 1
  } as const;
  const groups = new Map<
    string,
    {
      headword: string;
      bestScore: number;
      certainty: keyof typeof certaintyScore;
      priority: number;
    }
  >();

  for (const path of result.paths) {
    const rootNode = result.nodes.find((node) => node.id === path.nodeIds[0]);
    if (!rootNode) {
      continue;
    }

    const entry = rootNode.lemmaId ? lexicon.byId.get(rootNode.lemmaId) : undefined;
    const key = rootNode.lemmaId ?? rootNode.id;
    const existing = groups.get(key);
    const candidate = {
      headword: entry?.lemma ?? rootNode.surface,
      bestScore: path.score,
      certainty: path.certainty,
      priority: entry?.priority ?? 0
    };

    if (!existing) {
      groups.set(key, candidate);
      continue;
    }

    existing.bestScore = Math.max(existing.bestScore, candidate.bestScore);
    if (certaintyScore[candidate.certainty] > certaintyScore[existing.certainty]) {
      existing.certainty = candidate.certainty;
    }
    existing.priority = Math.max(existing.priority, candidate.priority);
  }

  return [...groups.values()]
    .sort((left, right) => {
      const certaintyDiff = certaintyScore[right.certainty] - certaintyScore[left.certainty];
      if (certaintyDiff !== 0) {
        return certaintyDiff;
      }

      if (right.bestScore !== left.bestScore) {
        return right.bestScore - left.bestScore;
      }

      if (right.priority !== left.priority) {
        return right.priority - left.priority;
      }

      return left.headword.localeCompare(right.headword, 'ja');
    })[0]?.headword;
}

const bundledTrickyCoverageCases = [
  {
    input: '食べさせられなかった',
    expectedPath: ['食べる', '食べさせる', '食べさせられる', '食べさせられない', '食べさせられなかった']
  },
  {
    input: '行かされていた',
    expectedPath: ['行く', '行かせる', '行かされる', '行かされて', '行かされている', '行かされていた']
  },
  {
    input: '読ませとけ',
    expectedPath: ['読む', '読ませる', '読ませて', '読ませておく', '読ませとく', '読ませとけ']
  },
  {
    input: 'やめさせられちゃった',
    expectedPath: [
      'やめる',
      'やめさせる',
      'やめさせられる',
      'やめさせられて',
      'やめさせられてしまう',
      'やめさせられちゃう',
      'やめさせられちゃった'
    ]
  },
  {
    input: '見られなくなってきた',
    expectedPath: ['見る', '見られる', '見られない', '見られなくなる', '見られなくなって', '見られなくなってくる', '見られなくなってきた']
  },
  {
    input: '行っておかなきゃ',
    expectedPath: ['行く', '行って', '行っておく', '行っておかない', '行っておかなければ', '行っておかなきゃ']
  },
  {
    input: '読んどいてくれ',
    expectedPath: ['読む', '読んで', '読んでおく', '読んどく', '読んどいて', '読んどいてくれ']
  },
  {
    input: '書かれたくなかった',
    expectedPath: ['書く', '書かれる', '書かれたい', '書かれたくない', '書かれたくなかった']
  },
  {
    input: '行けなくはない',
    expectedPath: ['行く', '行ける', '行けない', '行けなくはない']
  },
  {
    input: '食べないではいられない',
    expectedPath: ['食べる', '食べない', '食べないで', '食べないではいられない']
  },
  {
    input: '読まずにはいられなかった',
    expectedPath: ['読む', '読まず', '読まずにはいられない', '読まずにはいられなかった']
  },
  {
    input: '行かざるを得ない',
    expectedPath: ['行く', '行かざる', '行かざるを得ない']
  },
  {
    input: '見ないわけにはいかない',
    expectedPath: ['見る', '見ない', '見ないわけにはいかない']
  },
  {
    input: '行けないことはない',
    expectedPath: ['行く', '行ける', '行けない', '行けないことはない']
  },
  {
    input: '食べられなくもない',
    expectedPath: ['食べる', '食べられる', '食べられない', '食べられなくもない']
  },
  {
    input: '来させられる',
    expectedPath: ['来る', '来させる', '来させられる']
  },
  {
    input: 'しなければならなかった',
    expectedPath: ['する', 'しない', 'しなければ', 'しなければならない', 'しなければならなかった']
  },
  {
    input: 'させられっぱなし',
    expectedPath: ['する', 'させる', 'させられる', 'させられっぱなし']
  },
  {
    input: '飲まされかけた',
    expectedPath: ['飲む', '飲ませる', '飲まされる', '飲まされかける', '飲まされかけた']
  },
  {
    input: '忘れられちゃいそう',
    expectedPath: ['忘れる', '忘れられる', '忘れられて', '忘れられてしまう', '忘れられちゃう', '忘れられちゃいそう']
  },
  {
    input: 'しょうがなかった',
    expectedPath: ['しょうがない', 'しょうがなかった']
  },
  {
    input: 'みたいだった',
    expectedPath: ['みたいだ', 'みたいだった']
  },
  {
    input: 'いかなきゃ',
    expectedPath: ['いく', 'いかない', 'いかなければ', 'いかなきゃ']
  },
  {
    input: 'じゃなかった',
    expectedPath: ['だ', 'では', 'ではない', 'じゃない', 'じゃなかった']
  },
  {
    input: 'じゃなくて',
    expectedPath: ['だ', 'では', 'ではない', 'じゃない', 'じゃなくて']
  },
  {
    input: 'なくちゃいけない',
    expectedPath: ['ない', 'なくては', 'なくちゃ', 'なくちゃいけない']
  },
  {
    input: 'なくもない',
    expectedPath: ['ない', 'なく', 'なくもない']
  },
  {
    input: '食べさせといて',
    expectedPath: ['食べる', '食べさせる', '食べさせて', '食べさせておく', '食べさせとく', '食べさせといて']
  },
  {
    input: '行っとけばよかった',
    expectedPath: ['行く', '行って', '行っておく', '行っとく', '行っとけば', '行っとけばよい', '行っとけばよかった']
  },
  {
    input: '見ていられない',
    expectedPath: ['見る', '見て', '見ている', '見ていられる', '見ていられない']
  },
  {
    input: '食べたい',
    expectedPath: ['食べる', '食べたい']
  },
  {
    input: '差せられる',
    expectedPath: ['差す', '差させる', '差させられる', '差せられる']
  },
  {
    input: '差せられっぱなし',
    expectedPath: ['差す', '差させる', '差させられる', '差せられる', '差せられっぱなし']
  },
  {
    input: '高くなかった',
    expectedPath: ['高い', '高く', '高くない', '高くなかった']
  }
] as const;

function buildInvariantSweepInputs() {
  const godanRows = {
    u: { a: 'わ', e: 'え', te: 'って' },
    ku: { a: 'か', e: 'け', te: 'いて' },
    gu: { a: 'が', e: 'げ', te: 'いで' },
    su: { a: 'さ', e: 'せ', te: 'して' },
    tsu: { a: 'た', e: 'て', te: 'って' },
    nu: { a: 'な', e: 'ね', te: 'んで' },
    bu: { a: 'ば', e: 'べ', te: 'んで' },
    mu: { a: 'ま', e: 'め', te: 'んで' },
    ru: { a: 'ら', e: 'れ', te: 'って' },
    iku: { a: 'か', e: 'け', te: 'って' }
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

  const stripSuffix = (surface: string, suffix: string) =>
    surface.endsWith(suffix) ? surface.slice(0, -suffix.length) : surface;

  const representatives = [
    { surface: '買う', kind: 'godan', subtype: 'u' },
    { surface: '書く', kind: 'godan', subtype: 'ku' },
    { surface: '急ぐ', kind: 'godan', subtype: 'gu' },
    { surface: '話す', kind: 'godan', subtype: 'su' },
    { surface: '待つ', kind: 'godan', subtype: 'tsu' },
    { surface: '死ぬ', kind: 'godan', subtype: 'nu' },
    { surface: '遊ぶ', kind: 'godan', subtype: 'bu' },
    { surface: '読む', kind: 'godan', subtype: 'mu' },
    { surface: '帰る', kind: 'godan', subtype: 'ru' },
    { surface: '行く', kind: 'godan', subtype: 'iku' },
    { surface: '食べる', kind: 'ichidan' },
    { surface: '見る', kind: 'ichidan' },
    { surface: 'する', kind: 'suru' },
    { surface: '来る', kind: 'kuru' },
    { surface: '高い', kind: 'i-adjective' },
    { surface: 'だ', kind: 'copula' }
  ] as const;

  const inputs: string[] = [];

  for (const representative of representatives) {
    if (representative.kind === 'godan') {
      const dictionaryEnding = godanDictionaryEndings[representative.subtype];
      const stem = stripSuffix(representative.surface, dictionaryEnding);
      const row = godanRows[representative.subtype];

      inputs.push(
        representative.surface,
        `${stem}${row.a}ない`,
        `${stem}${row.e}る`,
        `${stem}${row.a}れる`,
        `${stem}${row.a}せる`,
        `${stem}${row.a}せられる`,
        `${stem}${row.te}`,
        `${stem}${row.te}いる`
      );

      if (representative.subtype === 'su') {
        inputs.push(`${stem}せられる`, `${stem}せられっぱなし`);
      }
    }

    if (representative.kind === 'ichidan') {
      const stem = stripSuffix(representative.surface, 'る');
      inputs.push(
        representative.surface,
        `${stem}ない`,
        `${stem}られる`,
        `${stem}させる`,
        `${stem}させられる`,
        `${stem}て`,
        `${stem}ている`
      );
    }

    if (representative.kind === 'suru') {
      inputs.push('しない', 'される', 'させる', 'させられる', 'して', 'している');
    }

    if (representative.kind === 'kuru') {
      inputs.push('こない', 'こられる', 'こさせる', 'こさせられる', 'きて', 'きている');
    }

    if (representative.kind === 'i-adjective') {
      const stem = stripSuffix(representative.surface, 'い');
      inputs.push(
        representative.surface,
        `${stem}くない`,
        `${stem}くなかった`,
        `${stem}くなければ`,
        `${stem}くなきゃいけない`
      );
    }

    if (representative.kind === 'copula') {
      inputs.push('ではない', 'ではなかった', 'ではありませんでした', 'じゃない', 'じゃなくて');
    }
  }

  return [...new Set(inputs)];
}

const generatedInvariantSweepInputs = buildInvariantSweepInputs();

function conditionalObligationCase(input: string, conditional: string) {
  return {
    input,
    expectedPath: ['いく', 'いかない', conditional, input],
    expectedLabels: ['negative', 'negative conditional', 'obligation']
  };
}

function conditionalObligationPastCase(input: string, conditional: string, obligation: string) {
  return {
    input,
    expectedPath: ['いく', 'いかない', conditional, obligation, input],
    expectedLabels: ['negative', 'negative conditional', 'obligation', 'past']
  };
}

function conditionalObligationPastPoliteCase(
  input: string,
  conditional: string,
  obligation: string,
  past: string
) {
  return {
    input,
    expectedPath: ['いく', 'いかない', conditional, obligation, past, input],
    expectedLabels: ['negative', 'negative conditional', 'obligation', 'past', 'polite']
  };
}

function contractedConditionalObligationCase(input: string, conditional: string, contracted: string, contractionLabel: string) {
  return {
    input,
    expectedPath: ['いく', 'いかない', conditional, contracted, input],
    expectedLabels: ['negative', 'negative conditional', contractionLabel, 'obligation']
  };
}

function contractedConditionalObligationPastCase(
  input: string,
  conditional: string,
  contracted: string,
  obligation: string,
  contractionLabel: string
) {
  return {
    input,
    expectedPath: ['いく', 'いかない', conditional, contracted, obligation, input],
    expectedLabels: ['negative', 'negative conditional', contractionLabel, 'obligation', 'past']
  };
}

function negativeObligationCase(input: string) {
  return {
    input,
    expectedPath: ['いく', 'いかない', input],
    expectedLabels: ['negative', 'obligation']
  };
}

function negativeObligationPastCase(input: string, obligation: string) {
  return {
    input,
    expectedPath: ['いく', 'いかない', obligation, input],
    expectedLabels: ['negative', 'obligation', 'past']
  };
}

function bekiCase(input: string) {
  return {
    input,
    expectedPath: ['いく', input],
    expectedLabels: ['obligation']
  };
}

function bekiPastCase(input: string, obligation: string) {
  return {
    input,
    expectedPath: ['いく', obligation, input],
    expectedLabels: ['obligation', 'past']
  };
}

describe('bundled lexicon', () => {
  it('ships a broad offline JMdict-derived snapshot', () => {
    const lexicon = bundledLexicon as LexiconBundle;
    expect(lexicon.metadata.entryCount).toBeGreaterThan(10000);
    expect(lexicon.entries.some((entry) => entry.surfaces.includes('やめる'))).toBe(true);
    expect(lexicon.entries.some((entry) => entry.surfaces.includes('読む'))).toBe(true);
  });

  it('keeps distinct JMdict entries when the same kanji headword has a different reading', () => {
    const lexicon = bundledLexicon as LexiconBundle;
    expect(
      lexicon.entries.some(
        (entry) => entry.id === 'jmdict:1310680' && entry.surfaces.includes('やめる') && entry.flags.includes('usually-kana')
      )
    ).toBe(true);
    expect(lexicon.entries.some((entry) => entry.id === 'jmdict:1310670' && entry.reading === 'とめる')).toBe(true);
  });
});

describe('bundled tricky coverage', () => {
  const bundledIndex = createLexiconIndex(bundledLexicon as LexiconBundle);

  it.each(bundledTrickyCoverageCases)('keeps the full input analyzable for $input', ({ input, expectedPath }) => {
    const result = analyzeInput(input, bundledIndex);

    expect(result.selectedChunk).toBe(input);
    expect(result.diagnostics.notes).not.toContain(expect.stringMatching(/right-anchored chunk/i));
    expect(result.paths.some((candidate) => pathContainsSequence(result, candidate, expectedPath))).toBe(true);
    expect(collectResultInvariantViolations(result, input, bundledIndex)).toEqual([]);
  });

  it.each([
    { input: '行っておかなきゃ', expectedHeadword: '行く' },
    { input: '行っとけばよかった', expectedHeadword: '行く' },
    { input: '忘れられちゃいそう', expectedHeadword: '忘れる' }
  ])('surfaces the most useful headword first for $input', ({ input, expectedHeadword }) => {
    const result = analyzeInput(input, bundledIndex);
    expect(bestHeadword(result, bundledIndex)).toBe(expectedHeadword);
  });

  it.each([
    {
      input: '差せられる',
      invalidPath: ['差す', '差せる', '差せられる'],
      invalidLabels: ['potential', 'passive']
    },
    {
      input: '差せられっぱなし',
      invalidPath: ['差す', '差せる', '差せられる', '差せられっぱなし'],
      invalidLabels: ['potential', 'passive', 'left as-is']
    }
  ])('does not build a cross-paradigm potential/passive chain for $input', ({ input, invalidPath, invalidLabels }) => {
    const result = analyzeInput(input, bundledIndex);

    expect(
      result.paths.some((path) => {
        if (!pathContainsSequence(result, path, invalidPath)) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) === JSON.stringify(invalidLabels);
      })
    ).toBe(false);
  });

  it.each([
    {
      input: '差せられる',
      expectedPath: ['差す', '差させる', '差させられる', '差せられる'],
      expectedLabels: ['causative', 'passive', 'contraction させられる → せられる']
    },
    {
      input: '差せられっぱなし',
      expectedPath: ['差す', '差させる', '差させられる', '差せられる', '差せられっぱなし'],
      expectedLabels: ['causative', 'passive', 'contraction させられる → せられる', 'left as-is']
    }
  ])('analyzes contracted godan-su causative-passive forms for $input', ({ input, expectedPath, expectedLabels }) => {
      const result = analyzeInput(input, bundledIndex);
      const path = result.paths.find((candidate) => pathContainsSequence(result, candidate, expectedPath));

      expect(result.selectedChunk).toBe(input);
      expect(result.leadingContext).toBe('');
      expect(result.trailingContext).toBe('');
      expect(result.diagnostics.notes).not.toContain(expect.stringMatching(/right-anchored chunk/i));
      expect(path).toBeTruthy();
      expect(pathLabels(result, path as AnalysisPath)).toEqual(expectedLabels);
  });

  it('does not derive 読んどいてくれ through auxiliary kuru plus a generic imperative', () => {
    const result = analyzeInput('読んどいてくれ', bundledIndex);

    expect(
      result.paths.some((path) => {
        if (
          !pathContainsSequence(result, path, [
            '読む',
            '読んで',
            '読んでおく',
            '読んどく',
            '読んどいて',
            '読んどいてくる',
            '読んどいてくれ'
          ])
        ) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) ===
          JSON.stringify(['te-form', 'auxiliary oku', 'contraction ておく → とく', 'te-form', 'auxiliary kuru', 'imperative']);
      })
    ).toBe(false);
  });

  it('does not treat 見ていられる as a passive layered on top of ている', () => {
    const result = analyzeInput('見ていられない', bundledIndex);

    expect(
      result.paths.some((path) => {
        if (!pathContainsSequence(result, path, ['見る', '見て', '見ている', '見ていられる', '見ていられない'])) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) ===
          JSON.stringify(['te-form', 'progressive/resultative', 'passive', 'negative']);
      })
    ).toBe(false);

    expect(
      result.paths.some((path) => {
        if (!pathContainsSequence(result, path, ['見る', '見て', '見ている', '見ていられる', '見ていられない'])) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) ===
          JSON.stringify(['te-form', 'progressive/resultative', 'potential', 'negative']);
      })
    ).toBe(true);
  });

  it('does not misread ordinary passives like 見せられる as contracted godan-su causative-passive forms', () => {
    const result = analyzeInput('見せられる', bundledIndex);

    expect(
      result.paths.some((path) => {
        if (!pathContainsSequence(result, path, ['見る', '見させる', '見させられる', '見せられる'])) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) ===
          JSON.stringify(['causative', 'passive', 'contraction させられる → せられる']);
      })
    ).toBe(false);
  });

  it('does not swallow past inside obligation chains when a separate past step exists', () => {
    const result = analyzeInput('言わなきゃいけなかった', bundledIndex);

    expect(
      result.paths.some((path) => {
        if (!pathContainsSequence(result, path, ['言う', '言わない', '言わなければ', '言わなきゃ', '言わなきゃいけなかった'])) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) ===
          JSON.stringify(['negative', 'negative conditional', 'contraction なければ → なきゃ', 'obligation']);
      })
    ).toBe(false);
  });

  it('does not swallow past inside regret chains when a separate past step exists', () => {
    const result = analyzeInput('行っとけばよかった', bundledIndex);

    expect(
      result.paths.some((path) => {
        if (!pathContainsSequence(result, path, ['行く', '行って', '行っておく', '行っとく', '行っとけば', '行っとけばよかった'])) {
          return false;
        }

        return JSON.stringify(pathLabels(result, path)) ===
          JSON.stringify(['te-form', 'auxiliary oku', 'contraction ておく → とく', 'conditional', 'adj. よい']);
      })
    ).toBe(false);
  });

  it('keeps a generated representative corpus free of invalid chain shapes', () => {
    const violations = generatedInvariantSweepInputs.flatMap((input) => {
      const result = analyzeInput(input, bundledIndex);
      const issues: Array<Record<string, unknown>> = [];

      if (result.selectedChunk !== input) {
        issues.push({
          input,
          reason: `selected chunk drifted to ${result.selectedChunk}`
        });
      }

      if (result.diagnostics.notes.some((note) => /right-anchored chunk/i.test(note))) {
        issues.push({
          input,
          reason: 'fell back to a right-anchored chunk'
        });
      }

      if (result.paths.length === 0) {
        issues.push({
          input,
          reason: 'no analysis path found'
        });
      }

      issues.push(...collectResultInvariantViolations(result, input, bundledIndex));
      return issues;
    });

    expect(violations).toEqual([]);
  });
});

describe('morphology engine', () => {
  const index = createLexiconIndex(testLexiconBundle);

  it.each(builtInExamples)('finds a seeded analysis path for %s', (example) => {
    const result = analyzeInput(example.input, index);
    expect(result.paths.length).toBeGreaterThan(0);
    expect(result.paths.some((path) => pathContainsSequence(result, path, example.expectedPath))).toBe(true);
  });

  it('verifies the flagship やめとけ chain and labels', () => {
    const result = analyzeInput('やめとけ', index);
    const path = result.paths.find((candidate) =>
      pathContainsSequence(result, candidate, ['やめる', 'やめて', 'やめておく', 'やめとく', 'やめとけ'])
    );

    expect(path).toBeTruthy();
    const labels = path?.edgeIds.map((edgeId) => result.edges.find((edge) => edge.id === edgeId)?.label);
    expect(labels).toEqual(['te-form', 'auxiliary oku', 'contraction ておく → とく', 'imperative']);
  });

  it('surfaces competing passive and potential parses', () => {
    const result = analyzeInput('食べられる', index);
    const labels = result.paths.map((path) =>
      path.edgeIds.map((edgeId) => result.edges.find((edge) => edge.id === edgeId)?.label).join(' > ')
    );

    expect(labels.some((label) => label.includes('passive'))).toBe(true);
    expect(labels.some((label) => label.includes('potential'))).toBe(true);
  });

  it('keeps distinct lemmas even when they share the same surface chain', () => {
    const result = analyzeInput('やめとけ', index);
    const rootLemmaIds = result.paths
      .map((path) => result.nodes.find((node) => node.id === path.nodeIds[0])?.lemmaId)
      .filter((lemmaId): lemmaId is string => Boolean(lemmaId));

    expect(rootLemmaIds).toContain('test:yamu-stop');
    expect(rootLemmaIds).toContain('test:yamu-sick');
    expect(rootLemmaIds).toContain('test:yameru-resign');
    expect(rootLemmaIds).toContain('test:yameteoku');
  });

  it('focuses on the rightmost analyzable chunk for a short phrase', () => {
    const result = analyzeInput('もうやめとけよ', index);
    expect(result.selectedChunk).toBe('やめとけ');
    expect(result.leadingContext).toBe('もう');
    expect(result.trailingContext).toBe('よ');
  });

  it('treats です as a polite copula form built from だ', () => {
    const result = analyzeInput('です', index);
    const path = result.paths.find((candidate) => pathContainsSequence(result, candidate, ['だ', 'です']));

    expect(path).toBeTruthy();
    expect(pathLabels(result, path as AnalysisPath)).toEqual(['polite']);
    expect(result.paths.some((candidate) => pathContainsSequence(result, candidate, ['です']))).toBe(false);
  });

  it('analyzes でした as polite past built from だ through です', () => {
    const result = analyzeInput('でした', index);
    const path = result.paths.find((candidate) => pathContainsSequence(result, candidate, ['だ', 'です', 'でした']));

    expect(path).toBeTruthy();
    expect(pathLabels(result, path as AnalysisPath)).toEqual(['polite', 'past']);
  });

  it('analyzes ではありませんでした as a full copula chain instead of truncating to でした', () => {
    const result = analyzeInput('ではありませんでした', index);
    const path = result.paths.find((candidate) =>
      pathContainsSequence(result, candidate, ['だ', 'では', 'ではありません', 'ではありませんでした'])
    );

    expect(result.selectedChunk).toBe('ではありませんでした');
    expect(result.leadingContext).toBe('');
    expect(result.trailingContext).toBe('');
    expect(result.diagnostics.notes).not.toContain(expect.stringMatching(/right-anchored chunk/i));
    expect(path).toBeTruthy();
    expect(pathLabels(result, path as AnalysisPath)).toEqual(['copula connective', 'negative', 'past']);
    expect(
      result.paths.some((candidate) =>
        pathContainsSequence(result, candidate, ['では', 'ではありません', 'ではありませんでした'])
      )
    ).toBe(false);
  });

  it('does not fall back to an unrelated bare suffix when the full input is not analyzable', () => {
    const result = analyzeInput('何か', index);
    expect(result.selectedChunk).toBe('何か');
    expect(result.paths).toHaveLength(0);
  });

  it.each([
    conditionalObligationCase('いかなければならない', 'いかなければ'),
    conditionalObligationCase('いかなければなりません', 'いかなければ'),
    conditionalObligationPastCase('いかなければならなかった', 'いかなければ', 'いかなければならない'),
    conditionalObligationPastPoliteCase(
      'いかなければならなかったです',
      'いかなければ',
      'いかなければならない',
      'いかなければならなかった'
    ),
    conditionalObligationCase('いかなくてはならない', 'いかなくては'),
    conditionalObligationCase('いかなくてはなりません', 'いかなくては'),
    conditionalObligationPastCase('いかなくてはならなかった', 'いかなくては', 'いかなくてはならない'),
    conditionalObligationCase('いかなければいけない', 'いかなければ'),
    conditionalObligationCase('いかなければいけません', 'いかなければ'),
    conditionalObligationPastCase('いかなければいけなかった', 'いかなければ', 'いかなければいけない'),
    conditionalObligationCase('いかなくてはいけない', 'いかなくては'),
    conditionalObligationCase('いかなくてはいけません', 'いかなくては'),
    conditionalObligationPastCase('いかなくてはいけなかった', 'いかなくては', 'いかなくてはいけない'),
    contractedConditionalObligationCase(
      'いかなきゃならない',
      'いかなければ',
      'いかなきゃ',
      'contraction なければ → なきゃ'
    ),
    contractedConditionalObligationPastCase(
      'いかなきゃならなかった',
      'いかなければ',
      'いかなきゃ',
      'いかなきゃならない',
      'contraction なければ → なきゃ'
    ),
    contractedConditionalObligationCase(
      'いかなくちゃならない',
      'いかなくては',
      'いかなくちゃ',
      'contraction なくては → なくちゃ'
    ),
    contractedConditionalObligationPastCase(
      'いかなくちゃならなかった',
      'いかなくては',
      'いかなくちゃ',
      'いかなくちゃならない',
      'contraction なくては → なくちゃ'
    ),
    contractedConditionalObligationCase(
      'いかなきゃいけない',
      'いかなければ',
      'いかなきゃ',
      'contraction なければ → なきゃ'
    ),
    contractedConditionalObligationPastCase(
      'いかなきゃいけなかった',
      'いかなければ',
      'いかなきゃ',
      'いかなきゃいけない',
      'contraction なければ → なきゃ'
    ),
    contractedConditionalObligationCase(
      'いかなくちゃいけない',
      'いかなくては',
      'いかなくちゃ',
      'contraction なくては → なくちゃ'
    ),
    contractedConditionalObligationPastCase(
      'いかなくちゃいけなかった',
      'いかなくては',
      'いかなくちゃ',
      'いかなくちゃいけない',
      'contraction なくては → なくちゃ'
    ),
    negativeObligationCase('いかないといけない'),
    negativeObligationCase('いかないといけません'),
    negativeObligationPastCase('いかないといけなかった', 'いかないといけない'),
    negativeObligationCase('いかないとだめ'),
    negativeObligationCase('いかないとダメ'),
    negativeObligationPastCase('いかないとだめだった', 'いかないとだめ'),
    {
      input: '高くなきゃいけない',
      expectedPath: ['高い', '高く', '高くない', '高くなければ', '高くなきゃ', '高くなきゃいけない'],
      expectedLabels: ['adverbial', 'negative', 'negative conditional', 'contraction なければ → なきゃ', 'obligation']
    },
    {
      input: 'じゃなくちゃならない',
      expectedPath: ['だ', 'では', 'ではない', 'じゃない', 'じゃなくては', 'じゃなくちゃ', 'じゃなくちゃならない'],
      expectedLabels: [
        'copula connective',
        'negative',
        'contraction ではない → じゃない',
        'negative conditional',
        'contraction なくては → なくちゃ',
        'obligation'
      ]
    },
    {
      input: 'じゃないとダメ',
      expectedPath: ['だ', 'では', 'ではない', 'じゃない', 'じゃないとダメ'],
      expectedLabels: ['copula connective', 'negative', 'contraction ではない → じゃない', 'obligation']
    },
    bekiCase('いくべきだ'),
    bekiCase('いくべきです'),
    bekiPastCase('いくべきだった', 'いくべきだ'),
    bekiCase('いくべきではない'),
    bekiCase('いくべきじゃない'),
    bekiPastCase('いくべきではなかった', 'いくべきではない'),
    bekiPastCase('いくべきじゃなかった', 'いくべきじゃない')
  ])('analyzes the full obligation expression for %s', ({ input, expectedPath, expectedLabels }) => {
    const result = analyzeInput(input, index);
    const path = result.paths.find((candidate) => pathContainsSequence(result, candidate, expectedPath));

    expect(result.selectedChunk).toBe(input);
    expect(result.leadingContext).toBe('');
    expect(result.trailingContext).toBe('');
    expect(result.diagnostics.notes).not.toContain(expect.stringMatching(/right-anchored chunk/i));
    expect(path).toBeTruthy();
    expect(pathLabels(result, path as AnalysisPath)).toEqual(expectedLabels);
  });
});
