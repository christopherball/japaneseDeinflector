export type Certainty = 'certain' | 'likely' | 'possible';

export type MorphRuleKind = 'inflection' | 'auxiliary' | 'contraction' | 'copula';

export type MorphRuleCategory =
  | 'verb'
  | 'adjective'
  | 'copula'
  | 'auxiliary'
  | 'contraction'
  | 'evidential';

export type PosClass =
  | 'verb'
  | 'i-adjective'
  | 'na-adjective'
  | 'copula'
  | 'auxiliary'
  | 'expression'
  | 'unknown';

export type LexiconSource = 'jmdict' | 'supplement';
export type VerbValency = 'transitive' | 'intransitive' | 'ambitransitive';

export interface LexiconEntry {
  id: string;
  lemma: string;
  surfaces: string[];
  reading?: string;
  posClass: PosClass;
  subtype?: string;
  verbValency?: VerbValency;
  senses?: string[][];
  glosses: string[];
  priority: number;
  flags: string[];
  source: LexiconSource;
}

export interface LexiconBundle {
  metadata: {
    generatedAt: string;
    sourceName: string;
    sourceUrl: string;
    licenseUrl: string;
    entryCount: number;
  };
  entries: LexiconEntry[];
}

export interface SearchState {
  surface: string;
  pos: PosClass;
  subtype?: string;
  formLabel: string;
  lemmaId?: string;
  reading?: string;
  gloss?: string;
  source: 'input' | 'lexicon' | 'derived';
  certainty: Certainty;
}

export interface AnalysisNodeTrace {
  why: string;
  createdByRuleId?: string;
  createdByRuleLabel?: string;
  acceptedAlternatives: string[];
  prunedCandidates: string[];
}

export interface AnalysisNode {
  id: string;
  surface: string;
  reading?: string;
  pos: PosClass;
  formLabel: string;
  lemmaId?: string;
  source: 'lexicon' | 'derived';
  certainty: Certainty;
  gloss?: string;
  trace: AnalysisNodeTrace;
}

export interface AnalysisEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  ruleId: string;
  label: string;
  kind: MorphRuleKind;
  certainty: Certainty;
  explanation: string;
}

export interface AnalysisPath {
  id: string;
  nodeIds: string[];
  edgeIds: string[];
  score: number;
  certainty: Certainty;
  traceText: string;
}

export interface AnalysisResult {
  input: string;
  selectedChunk: string;
  leadingContext: string;
  trailingContext: string;
  nodes: AnalysisNode[];
  edges: AnalysisEdge[];
  paths: AnalysisPath[];
  diagnostics: {
    exploredStates: number;
    matchedLexiconEntries: number;
    notes: string[];
  };
}

export interface ReadingTransform {
  from: string;
  to: string;
}

export interface RuleMatch {
  previous: Omit<SearchState, 'source'> & { source?: 'lexicon' | 'derived' };
  current: Omit<SearchState, 'source'> & { source?: 'lexicon' | 'derived' };
  edge: Omit<AnalysisEdge, 'id' | 'fromNodeId' | 'toNodeId'>;
  scoreDelta: number;
  readingTransform?: ReadingTransform;
}

export interface MorphRule {
  id: string;
  label: string;
  kind: MorphRuleKind;
  category: MorphRuleCategory;
  fromPos: PosClass[];
  toPos: PosClass[];
  certainty: Certainty;
  explanation: string;
  reverseMatch(state: SearchState): RuleMatch[];
}

export interface ExampleCase {
  label: string;
  input: string;
  description: string;
  expectedPath: string[];
  expectedLabels?: string[];
}
