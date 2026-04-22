import { morphologyRules } from './rules';
import type {
  AnalysisEdge,
  AnalysisNode,
  AnalysisPath,
  AnalysisResult,
  AnalysisNodeTrace,
  Certainty,
  LexiconEntry,
  SearchState
} from './types';
import type { LexiconIndex } from './lexicon';

interface InternalPath {
  states: SearchState[];
  edges: Omit<AnalysisEdge, 'id' | 'fromNodeId' | 'toNodeId'>[];
  traces: AnalysisNodeTrace[];
  score: number;
  certainty: Certainty;
}

const CERTAINTY_SCORE: Record<Certainty, number> = {
  certain: 3,
  likely: 2,
  possible: 1
};

const JAPANESE_RUN_PATTERN = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー]+/gu;
const MAX_DEPTH = 6;
const MAX_PATHS_PER_STATE = 12;
const MAX_SURFACE_CANDIDATES = 8;
const TRAILING_PARTICLES = ['よ', 'ね', 'さ', 'ぞ', 'ぜ', 'わ', 'かな', 'か'];

function certaintyMin(left: Certainty, right: Certainty): Certainty {
  return CERTAINTY_SCORE[left] <= CERTAINTY_SCORE[right] ? left : right;
}

function comparePaths(left: InternalPath, right: InternalPath): number {
  const certaintyDiff = CERTAINTY_SCORE[right.certainty] - CERTAINTY_SCORE[left.certainty];
  if (certaintyDiff !== 0) {
    return certaintyDiff;
  }

  const leftStartsAtDictionary = left.states[0]?.formLabel === 'dictionary form';
  const rightStartsAtDictionary = right.states[0]?.formLabel === 'dictionary form';
  if (leftStartsAtDictionary !== rightStartsAtDictionary) {
    return Number(rightStartsAtDictionary) - Number(leftStartsAtDictionary);
  }

  if (right.edges.length !== left.edges.length) {
    return right.edges.length - left.edges.length;
  }

  return right.score - left.score;
}

function hasInvalidInflectionStack(path: InternalPath) {
  const rootState = path.states[0];

  if (
    path.edges.some((edge) => edge?.ruleId === 'verb-godan-su-contracted-causative-passive') &&
    rootState?.subtype !== 'godan-su'
  ) {
    return true;
  }

  for (let index = 0; index < path.edges.length - 1; index += 1) {
    const current = path.edges[index];
    const next = path.edges[index + 1];

    if (current?.label === 'potential' && (next?.label === 'passive' || next?.label === 'potential')) {
      return true;
    }

    if (current?.ruleId === 'verb-aux-kuru' && next?.ruleId === 'verb-godan-imperative') {
      return true;
    }

    if (current?.label === 'progressive/resultative' && next?.label === 'passive') {
      return true;
    }
  }

  return false;
}

function stateKey(state: SearchState, remainingDepth: number): string {
  return [
    remainingDepth,
    state.surface,
    state.pos,
    state.subtype ?? '',
    state.formLabel
  ].join('|');
}

function nodeKey(state: SearchState): string {
  return [state.surface, state.pos, state.subtype ?? '', state.formLabel, state.lemmaId ?? ''].join('|');
}

function applyReadingTransform(
  reading: string | undefined,
  from: string,
  to: string
): string | undefined {
  if (!reading) {
    return undefined;
  }

  if (from === '') {
    return `${reading}${to}`;
  }

  if (!reading.endsWith(from)) {
    return undefined;
  }

  return `${reading.slice(0, reading.length - from.length)}${to}`;
}

function formLabelForEntry(entry: LexiconEntry): string {
  if (entry.posClass === 'verb') {
    return 'dictionary form';
  }

  if (entry.posClass === 'copula') {
    return 'dictionary form';
  }

  return 'dictionary form';
}

function lexicalize(state: SearchState, index: LexiconIndex): SearchState[] {
  const matches = index.bySurface.get(state.surface) ?? [];
  return matches
    .filter((entry) => {
      if (state.pos !== 'unknown' && entry.posClass !== state.pos) {
        return false;
      }

      if (state.subtype && state.subtype !== 'unknown' && entry.subtype && state.subtype !== entry.subtype) {
        return false;
      }

      return true;
    })
    .map((entry) => ({
      surface: state.surface,
      pos: entry.posClass,
      subtype: entry.subtype,
      formLabel: formLabelForEntry(entry),
      lemmaId: entry.id,
      reading: entry.reading,
      gloss: entry.glosses[0],
      source: 'lexicon' as const,
      certainty: 'certain' as const
    }));
}

function phraseCandidates(input: string): Array<{ chunk: string; leading: string; trailing: string }> {
  const trimmed = input.trim();
  if (!trimmed) {
    return [];
  }

  const seen = new Set<string>();
  const candidates: Array<{ chunk: string; leading: string; trailing: string }> = [];

  candidates.push({ chunk: trimmed, leading: '', trailing: '' });
  seen.add(`|${trimmed}|`);

  const runs = [...trimmed.matchAll(JAPANESE_RUN_PATTERN)];
  if (runs.length === 0) {
    return candidates;
  }

  const last = runs[runs.length - 1];
  const run = last[0];
  const start = last.index ?? 0;
  const end = start + run.length;

  for (let offset = 0; offset < Math.min(run.length, MAX_SURFACE_CANDIDATES); offset += 1) {
    const chunk = run.slice(offset);
    if (!chunk) {
      continue;
    }

    const key = `${start + offset}|${chunk}|${trimmed.slice(end)}`;
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    candidates.push({
      chunk,
      leading: trimmed.slice(0, start + offset),
      trailing: trimmed.slice(end)
    });

    for (const particle of TRAILING_PARTICLES) {
      if (!chunk.endsWith(particle) || chunk.length <= particle.length) {
        continue;
      }

      const strippedChunk = chunk.slice(0, chunk.length - particle.length);
      const strippedKey = `${start + offset}|${strippedChunk}|${particle}${trimmed.slice(end)}`;
      if (seen.has(strippedKey)) {
        continue;
      }

      seen.add(strippedKey);
      candidates.push({
        chunk: strippedChunk,
        leading: trimmed.slice(0, start + offset),
        trailing: `${particle}${trimmed.slice(end)}`
      });
    }
  }

  return candidates;
}

function isSingleJapaneseRun(text: string) {
  const runs = [...text.matchAll(JAPANESE_RUN_PATTERN)];
  return runs.length === 1 && runs[0]?.[0] === text;
}

function selectChunkResult(
  input: string,
  index: LexiconIndex
): { chunk: string; leading: string; trailing: string; paths: InternalPath[]; notes: string[]; exploredStates: number; matchedLexiconEntries: number } {
  const diagnosticsNotes: string[] = [];
  let exploredStates = 0;
  let matchedLexiconEntries = 0;

  const candidates = phraseCandidates(input);
  let best:
    | { chunk: string; leading: string; trailing: string; paths: InternalPath[]; score: number }
    | undefined;
  let wholeInput:
    | { chunk: string; leading: string; trailing: string; paths: InternalPath[]; score: number }
    | undefined;

  for (const candidate of candidates) {
    const run = analyzeSurface(candidate.chunk, index, (stateCount, lexiconCount) => {
      exploredStates += stateCount;
      matchedLexiconEntries += lexiconCount;
    });

    if (run.length === 0) {
      continue;
    }

    const isWholeInputCandidate = candidate.chunk === input.trim() && !candidate.leading && !candidate.trailing;
    const topScore = run[0].score + candidate.chunk.length * 2;

    if (isWholeInputCandidate) {
      wholeInput = { ...candidate, paths: run, score: topScore };
      continue;
    }

    if (!isWholeInputCandidate && !run.some((path) => path.edges.length > 0)) {
      continue;
    }

    if (!best || topScore > best.score) {
      best = { ...candidate, paths: run, score: topScore };
    }
  }

  if (wholeInput) {
    return {
      chunk: wholeInput.chunk,
      leading: wholeInput.leading,
      trailing: wholeInput.trailing,
      paths: wholeInput.paths,
      notes: diagnosticsNotes,
      exploredStates,
      matchedLexiconEntries
    };
  }

  if (!best) {
    diagnosticsNotes.push('No supported deinflection path found for the selected input chunk.');
    return {
      chunk: input.trim(),
      leading: '',
      trailing: '',
      paths: [],
      notes: diagnosticsNotes,
      exploredStates,
      matchedLexiconEntries
    };
  }

  if (isSingleJapaneseRun(input.trim()) && best.leading.length === 1 && !best.trailing) {
    diagnosticsNotes.push('No supported deinflection path found for the selected input chunk.');
    return {
      chunk: input.trim(),
      leading: '',
      trailing: '',
      paths: [],
      notes: diagnosticsNotes,
      exploredStates,
      matchedLexiconEntries
    };
  }

  if (best.leading || best.trailing) {
    diagnosticsNotes.push(`Focused analysis on the right-anchored chunk “${best.chunk}”.`);
  }

  return {
    chunk: best.chunk,
    leading: best.leading,
    trailing: best.trailing,
    paths: best.paths,
    notes: diagnosticsNotes,
    exploredStates,
    matchedLexiconEntries
  };
}

function analyzeSurface(
  surface: string,
  index: LexiconIndex,
  onDiagnostics?: (exploredStates: number, matchedLexiconEntries: number) => void
): InternalPath[] {
  const memo = new Map<string, InternalPath[]>();
  let exploredStates = 0;
  let matchedLexiconEntries = 0;

  function explore(state: SearchState, remainingDepth: number): InternalPath[] {
    exploredStates += 1;
    const key = stateKey(state, remainingDepth);
    const cached = memo.get(key);
    if (cached) {
      return cached;
    }

    const results: InternalPath[] = [];
    const lexicalStates = lexicalize(state, index);
    matchedLexiconEntries += lexicalStates.length;

    for (const lexicalState of lexicalStates) {
      results.push({
        states: [lexicalState],
        edges: [],
        traces: [
          {
            why: 'Found in the lexicon.',
            acceptedAlternatives: lexicalStates
              .filter((candidate) => candidate.lemmaId !== lexicalState.lemmaId)
              .map((candidate) => `${candidate.surface} (${candidate.pos})`)
              .slice(0, 4),
            prunedCandidates: []
          }
        ],
        score: 12 + (index.byId.get(lexicalState.lemmaId ?? '')?.priority ?? 0),
        certainty: 'certain'
      });
    }

    if (remainingDepth > 0) {
      const candidateSteps = morphologyRules.flatMap((rule) => rule.reverseMatch(state));
      for (const candidate of candidateSteps) {
        const previousState: SearchState = {
          ...candidate.previous,
          source: candidate.previous.source ?? 'derived'
        };
        const currentState: SearchState = {
          ...candidate.current,
          source: candidate.current.source ?? 'derived'
        };

        const previousPaths = explore(previousState, remainingDepth - 1);
        const alternativeLabels = candidateSteps
          .filter(
            (alternative) =>
              alternative.previous.surface !== candidate.previous.surface ||
              alternative.edge.ruleId !== candidate.edge.ruleId
          )
          .map((alternative) => `${alternative.previous.surface} via ${alternative.edge.label}`)
          .slice(0, 4);

        for (const path of previousPaths) {
          const previousReading = path.states[path.states.length - 1]?.reading;
          const currentReading = candidate.readingTransform
            ? applyReadingTransform(
                previousReading,
                candidate.readingTransform.from,
                candidate.readingTransform.to
              )
            : undefined;

          results.push({
            states: [
              ...path.states,
              {
                ...currentState,
                lemmaId: path.states[0]?.lemmaId,
                reading: currentReading,
                gloss: currentState.gloss ?? path.states[0]?.gloss,
                source: 'derived',
                certainty: candidate.edge.certainty
              }
            ],
            edges: [...path.edges, candidate.edge],
            traces: [
              ...path.traces,
              {
                why: `${previousState.surface} + ${candidate.edge.label} -> ${currentState.surface}.`,
                createdByRuleId: candidate.edge.ruleId,
                createdByRuleLabel: candidate.edge.label,
                acceptedAlternatives: alternativeLabels,
                prunedCandidates: []
              }
            ],
            score: path.score + candidate.scoreDelta + CERTAINTY_SCORE[candidate.edge.certainty],
            certainty: certaintyMin(path.certainty, candidate.edge.certainty)
          });
        }
      }
    }

    const seenSignatures = new Set<string>();
    const pruned = results
      .filter((path) => !hasInvalidInflectionStack(path))
      .sort(comparePaths)
      .filter((path) => {
        const signature = `${path.states
          .map((state) => `${state.surface}:${state.formLabel}:${state.lemmaId ?? ''}`)
          .join('>')}|${path.edges.map((edge) => edge.ruleId).join('>')}`;
        if (seenSignatures.has(signature)) {
          return false;
        }

        seenSignatures.add(signature);
        return true;
      })
      .slice(0, MAX_PATHS_PER_STATE);

    memo.set(key, pruned);
    return pruned;
  }

  const initialState: SearchState = {
    surface,
    pos: 'unknown',
    formLabel: 'surface form',
    source: 'input',
    certainty: 'certain'
  };

  const paths = explore(initialState, MAX_DEPTH);
  onDiagnostics?.(exploredStates, matchedLexiconEntries);
  return paths.filter((path) => path.states.length > 0);
}

export function analyzeInput(input: string, index: LexiconIndex): AnalysisResult {
  const trimmed = input.trim();
  if (!trimmed) {
    return {
      input,
      selectedChunk: '',
      leadingContext: '',
      trailingContext: '',
      nodes: [],
      edges: [],
      paths: [],
      diagnostics: {
        exploredStates: 0,
        matchedLexiconEntries: 0,
        notes: ['Please type an inflected form or try out an example above.']
      }
    };
  }

  const selected = selectChunkResult(trimmed, index);
  const nodeMap = new Map<string, AnalysisNode>();
  const edgeMap = new Map<string, AnalysisEdge>();
  const pathResults: AnalysisPath[] = [];

  selected.paths.sort(comparePaths).forEach((path, pathIndex) => {
    const nodeIds = path.states.map((state, stateIndex) => {
      const id = nodeKey(state);
      if (!nodeMap.has(id)) {
        nodeMap.set(id, {
          id,
          surface: state.surface,
          reading: state.reading,
          pos: state.pos,
          formLabel: state.formLabel,
          lemmaId: state.lemmaId,
          source: state.source === 'lexicon' ? 'lexicon' : 'derived',
          certainty: state.certainty,
          gloss: state.gloss,
          trace: path.traces[stateIndex]
        });
      }

      return id;
    });

    const edgeIds = path.edges.map((edge, edgeIndex) => {
      const id = `${edge.ruleId}:${nodeIds[edgeIndex]}:${nodeIds[edgeIndex + 1]}`;
      if (!edgeMap.has(id)) {
        edgeMap.set(id, {
          id,
          fromNodeId: nodeIds[edgeIndex],
          toNodeId: nodeIds[edgeIndex + 1],
          ...edge
        });
      }

      return id;
    });

    const traceParts: string[] = [path.states[0]?.surface ?? ''];
    path.edges.forEach((edge, edgeIndex) => {
      traceParts.push(`→ ${path.states[edgeIndex + 1]?.surface} [${edge.label}]`);
    });

    pathResults.push({
      id: `path-${pathIndex}`,
      nodeIds,
      edgeIds,
      score: path.score,
      certainty: path.certainty,
      traceText: traceParts.join(' ')
    });
  });

  return {
    input,
    selectedChunk: selected.chunk,
    leadingContext: selected.leading,
    trailingContext: selected.trailing,
    nodes: [...nodeMap.values()],
    edges: [...edgeMap.values()],
    paths: pathResults,
    diagnostics: {
      exploredStates: selected.exploredStates,
      matchedLexiconEntries: selected.matchedLexiconEntries,
      notes: selected.notes
    }
  };
}
