import { Fragment, useEffect, useState } from 'react';
import type { LexiconIndex } from '../morphology/lexicon';
import { nodeTooltipForPath } from '../morphology/tooltips';
import { formatEdgeLabel } from '../morphology/pathLabels';
import type {
  AnalysisEdge,
  AnalysisNode,
  AnalysisPath,
  AnalysisResult,
  Certainty,
  LexiconEntry
} from '../morphology/types';

interface GraphViewProps {
  lexiconIndex: LexiconIndex;
  result: AnalysisResult;
}

interface PathSequence {
  path: AnalysisPath;
  nodes: AnalysisNode[];
  edges: AnalysisEdge[];
}

interface VisiblePathSequence extends PathSequence {
  pathIds: string[];
}

interface EntryGroup {
  id: string;
  rootNode: AnalysisNode;
  entry?: LexiconEntry;
  paths: PathSequence[];
  certainty: Certainty;
  bestScore: number;
}

interface RubySegment {
  text: string;
  reading?: string;
}

interface DiffParts {
  prefix: string;
  changed: string;
  suffix: string;
}

interface SurfaceChangeParts {
  prefix: string;
  changed: string;
}

const CERTAINTY_SCORE: Record<Certainty, number> = {
  certain: 3,
  likely: 2,
  possible: 1
};

const KANA_PATTERN = /^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u;

function isKana(text: string) {
  return KANA_PATTERN.test(text);
}

function formatSubtype(subtype?: string) {
  if (!subtype) {
    return undefined;
  }

  if (subtype === 'ichidan') {
    return '一';
  }

  if (subtype.startsWith('godan-')) {
    return '五';
  }

  if (subtype === 'suru') {
    return 'サ変';
  }

  if (subtype === 'kuru') {
    return 'カ変';
  }

  return subtype.replaceAll('-', ' ');
}

function formatValency(valency?: LexiconEntry['verbValency']) {
  switch (valency) {
    case 'transitive':
      return '他';
    case 'intransitive':
      return '自';
    case 'ambitransitive':
      return '自他';
    default:
      return '';
  }
}

function posLabel(entry: LexiconEntry | undefined, node: AnalysisNode) {
  const pos = entry?.posClass ?? node.pos;
  const subtype = formatSubtype(entry?.subtype);
  const valency = formatValency(entry?.verbValency);

  switch (pos) {
    case 'verb':
      return [valency, '動', subtype].filter(Boolean).join('');
    case 'i-adjective':
      return '形';
    case 'na-adjective':
      return '形動';
    case 'copula':
      return '助動';
    case 'auxiliary':
      return '助動';
    case 'expression':
      return '表現';
    default:
      return '不明';
  }
}

function entryReading(entry: LexiconEntry | undefined, node: AnalysisNode) {
  return entry?.reading ?? node.reading ?? entry?.lemma ?? node.surface;
}

function kanaHeadword(entry: LexiconEntry | undefined, node: AnalysisNode) {
  if (!entry) {
    return isKana(node.surface) ? node.surface : undefined;
  }

  return [node.surface, ...entry.surfaces].find((surface) => isKana(surface));
}

function hasKanjiHeadwordOption(entry: LexiconEntry | undefined, node: AnalysisNode) {
  return [entry?.lemma, node.surface, ...(entry?.surfaces ?? [])].some(
    (surface) => typeof surface === 'string' && !isKana(surface)
  );
}

function displayHeadword(
  entry: LexiconEntry | undefined,
  node: AnalysisNode,
  options?: { readingGroupCount?: number }
) {
  const kana = kanaHeadword(entry, node);

  if (entry?.flags.includes('usually-kana') && kana) {
    if (entry.subtype === 'suru') {
      return kana;
    }

    const readingGroupCount = options?.readingGroupCount ?? 1;
    if (!hasKanjiHeadwordOption(entry, node) || readingGroupCount > 1) {
      return kana;
    }
  }

  return entry?.lemma ?? node.surface;
}

function alternateSpellings(entry: LexiconEntry | undefined, node: AnalysisNode, headword: string) {
  const surfaces = entry?.surfaces ?? [node.surface];
  const deduped = [...new Set(surfaces.filter((surface) => surface !== headword))];

  if (!deduped.includes(node.surface) && node.surface !== headword) {
    deduped.unshift(node.surface);
  }

  return deduped.slice(0, 6);
}

function senseLines(entry: LexiconEntry | undefined, node: AnalysisNode) {
  if (entry?.senses?.length) {
    return entry.senses.map((sense) => sense.join('; '));
  }

  if (entry?.glosses.length) {
    return entry.glosses;
  }

  return node.gloss ? [node.gloss] : [];
}

function surfaceRuns(surface: string) {
  const chars = Array.from(surface);
  const runs: Array<{ text: string; kana: boolean }> = [];

  for (const char of chars) {
    const kana = isKana(char);
    const previous = runs[runs.length - 1];

    if (previous && previous.kana === kana) {
      previous.text += char;
      continue;
    }

    runs.push({ text: char, kana });
  }

  return runs;
}

function buildRubySegments(surface: string, reading?: string): RubySegment[] {
  if (!reading || reading === surface || isKana(surface)) {
    return [{ text: surface }];
  }

  const runs = surfaceRuns(surface);
  const segments: RubySegment[] = [];
  let pendingNonKana = '';
  let readingIndex = 0;

  for (const run of runs) {
    if (!run.kana) {
      pendingNonKana += run.text;
      continue;
    }

    if (pendingNonKana) {
      const nextIndex = reading.indexOf(run.text, readingIndex);
      if (nextIndex === -1) {
        return [{ text: surface }];
      }

      const rubyReading = reading.slice(readingIndex, nextIndex);
      if (!rubyReading) {
        return [{ text: surface }];
      }

      segments.push({ text: pendingNonKana, reading: rubyReading });
      pendingNonKana = '';
      readingIndex = nextIndex;
    }

    if (!reading.startsWith(run.text, readingIndex)) {
      return [{ text: surface }];
    }

    segments.push({ text: run.text });
    readingIndex += run.text.length;
  }

  if (pendingNonKana) {
    const rubyReading = reading.slice(readingIndex);
    if (!rubyReading) {
      return [{ text: surface }];
    }

    segments.push({ text: pendingNonKana, reading: rubyReading });
    readingIndex = reading.length;
  }

  if (readingIndex !== reading.length) {
    return [{ text: surface }];
  }

  return segments;
}

function renderRuby(surface: string, reading?: string) {
  const segments = buildRubySegments(surface, reading);

  return segments.map((segment, index) =>
    segment.reading ? (
      <ruby key={`${surface}:${segment.text}:${index}`} className="headword-ruby">
        {segment.text}
        <rt>{segment.reading}</rt>
      </ruby>
    ) : (
      <span key={`${surface}:${segment.text}:${index}`}>{segment.text}</span>
    )
  );
}

function compareJapaneseText(left: string, right: string) {
  return left.localeCompare(right, 'ja');
}

function isCommonPath(certainty: Certainty) {
  return certainty !== 'possible';
}

function diffParts(previous: string | undefined, current: string): DiffParts | undefined {
  if (!previous || previous === current) {
    return undefined;
  }

  const previousChars = Array.from(previous);
  const currentChars = Array.from(current);
  const maxPrefix = Math.min(previousChars.length, currentChars.length);
  let prefixLength = 0;

  while (prefixLength < maxPrefix && previousChars[prefixLength] === currentChars[prefixLength]) {
    prefixLength += 1;
  }

  let suffixLength = 0;
  while (
    suffixLength < previousChars.length - prefixLength &&
    suffixLength < currentChars.length - prefixLength &&
    previousChars[previousChars.length - 1 - suffixLength] === currentChars[currentChars.length - 1 - suffixLength]
  ) {
    suffixLength += 1;
  }

  const prefix = currentChars.slice(0, prefixLength).join('');
  const changed = currentChars.slice(prefixLength, currentChars.length - suffixLength).join('');
  const suffix = currentChars.slice(currentChars.length - suffixLength).join('');

  if (!changed) {
    return undefined;
  }

  return { prefix, changed, suffix };
}

function surfaceChangeParts(previous: string | undefined, current: string): SurfaceChangeParts | undefined {
  if (!previous || previous === current) {
    return undefined;
  }

  const previousChars = Array.from(previous);
  const currentChars = Array.from(current);
  const maxPrefix = Math.min(previousChars.length, currentChars.length);
  let prefixLength = 0;

  while (prefixLength < maxPrefix && previousChars[prefixLength] === currentChars[prefixLength]) {
    prefixLength += 1;
  }

  const prefix = currentChars.slice(0, prefixLength).join('');
  const changed = currentChars.slice(prefixLength).join('');

  if (!changed) {
    return undefined;
  }

  return { prefix, changed };
}

function renderSurfaceChange(previous: string | undefined, current: string) {
  const parts = surfaceChangeParts(previous, current);

  if (!parts) {
    return current;
  }

  return (
    <>
      {parts.prefix}
      <span className="surface-change">{parts.changed}</span>
    </>
  );
}

function displayPrefixAtReadingOffset(surface: string, reading: string, readingOffset: number) {
  if (readingOffset < 0 || readingOffset > reading.length) {
    return undefined;
  }

  if (readingOffset === 0) {
    return '';
  }

  const segments = buildRubySegments(surface, reading);
  if (segments.length === 1 && !segments[0].reading && surface !== reading && !isKana(surface)) {
    return undefined;
  }

  let consumedReading = 0;
  let displayPrefix = '';

  for (const segment of segments) {
    const segmentReading = segment.reading ?? segment.text;
    const nextReading = consumedReading + segmentReading.length;

    if (nextReading < readingOffset) {
      displayPrefix += segment.text;
      consumedReading = nextReading;
      continue;
    }

    if (nextReading === readingOffset) {
      displayPrefix += segment.text;
      return displayPrefix;
    }

    if (segment.reading) {
      return undefined;
    }

    displayPrefix += segment.text.slice(0, readingOffset - consumedReading);
    return displayPrefix;
  }

  return readingOffset === reading.length ? displayPrefix : undefined;
}

function projectDisplaySurface(previousDisplay: string, previousReading: string, currentReading: string) {
  if (previousReading === currentReading) {
    return previousDisplay;
  }

  if (isKana(previousDisplay)) {
    return currentReading;
  }

  const parts = diffParts(previousReading, currentReading);
  if (!parts) {
    return previousDisplay;
  }

  const prefixDisplay = displayPrefixAtReadingOffset(previousDisplay, previousReading, parts.prefix.length);
  const beforeSuffixDisplay = displayPrefixAtReadingOffset(
    previousDisplay,
    previousReading,
    previousReading.length - parts.suffix.length
  );

  if (prefixDisplay === undefined || beforeSuffixDisplay === undefined) {
    return undefined;
  }

  const suffixDisplay = previousDisplay.slice(beforeSuffixDisplay.length);
  return `${prefixDisplay}${parts.changed}${suffixDisplay}`;
}

function displayPathSurfaces(nodes: AnalysisNode[], headword: string) {
  if (nodes.length === 0) {
    return [];
  }

  const surfaces = [headword];

  for (let index = 1; index < nodes.length; index += 1) {
    const previousReading = nodes[index - 1]?.reading ?? nodes[index - 1]?.surface;
    const currentReading = nodes[index]?.reading ?? nodes[index]?.surface;
    const previousDisplay = surfaces[index - 1];
    const projected = projectDisplaySurface(previousDisplay, previousReading, currentReading);

    surfaces.push(projected ?? nodes[index].surface);
  }

  return surfaces;
}

function nodeLabel(index: number, edges: AnalysisEdge[]) {
  if (index === 0) {
    return 'Base';
  }

  return edges[index - 1] ? formatEdgeLabel(edges[index - 1].label) : undefined;
}

function visiblePathSignature(nodes: AnalysisNode[], edges: AnalysisEdge[]) {
  return nodes
    .map((node, index) => {
      const edge = edges[index];
      return edge ? `${node.surface}=>${formatEdgeLabel(edge.label)}` : node.surface;
    })
    .join('|');
}

function collapseVisiblePaths(paths: PathSequence[]): VisiblePathSequence[] {
  const deduped = new Map<string, VisiblePathSequence>();

  for (const candidate of paths) {
    const signature = visiblePathSignature(candidate.nodes, candidate.edges);
    const existing = deduped.get(signature);

    if (existing) {
      existing.pathIds.push(candidate.path.id);

      if (candidate.path.score > existing.path.score) {
        existing.path = candidate.path;
      }

      continue;
    }

    deduped.set(signature, {
      ...candidate,
      pathIds: [candidate.path.id]
    });
  }

  return [...deduped.values()];
}

function updateTooltipAlignment(container: HTMLElement) {
  const tooltip = container.querySelector<HTMLElement>('[role="tooltip"]');
  if (!tooltip) {
    return;
  }

  tooltip.style.maxWidth = '';
  tooltip.dataset.align = 'center';

  const tooltipRect = tooltip.getBoundingClientRect();
  const containerRect = container.getBoundingClientRect();
  const viewportWidth = window.innerWidth;
  const safeMargin = 12;
  const centeredLeft = containerRect.left + containerRect.width / 2 - tooltipRect.width / 2;
  const centeredRight = centeredLeft + tooltipRect.width;

  if (centeredLeft >= safeMargin && centeredRight <= viewportWidth - safeMargin) {
    return;
  }

  const rightwardSpace = Math.max(0, viewportWidth - safeMargin - containerRect.left);
  const leftwardSpace = Math.max(0, containerRect.right - safeMargin);

  if (rightwardSpace >= leftwardSpace) {
    tooltip.dataset.align = 'left';
    tooltip.style.maxWidth = `${Math.floor(rightwardSpace)}px`;
  } else {
    tooltip.dataset.align = 'right';
    tooltip.style.maxWidth = `${Math.floor(leftwardSpace)}px`;
  }
}

function shouldToggleTooltipOnPointer(pointerType: string) {
  if (pointerType === 'touch' || pointerType === 'pen') {
    return true;
  }

  if (pointerType === 'mouse') {
    return false;
  }

  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }

  return !window.matchMedia('(hover: hover) and (pointer: fine)').matches;
}

function groupPaths(result: AnalysisResult, lexiconIndex: LexiconIndex): EntryGroup[] {
  const nodesById = new Map(result.nodes.map((node) => [node.id, node]));
  const edgesById = new Map(result.edges.map((edge) => [edge.id, edge]));
  const groups = new Map<string, EntryGroup>();

  for (const path of result.paths) {
    const nodes = path.nodeIds
      .map((nodeId) => nodesById.get(nodeId))
      .filter((node): node is AnalysisNode => Boolean(node));
    const edges = path.edgeIds
      .map((edgeId) => edgesById.get(edgeId))
      .filter((edge): edge is AnalysisEdge => Boolean(edge));
    const rootNode = nodes[0];

    if (!rootNode) {
      continue;
    }

    const entry = rootNode.lemmaId ? lexiconIndex.byId.get(rootNode.lemmaId) : undefined;
    const key = rootNode.lemmaId ?? rootNode.id;
    const existing = groups.get(key);

    if (existing) {
      existing.paths.push({ path, nodes, edges });
      if (CERTAINTY_SCORE[path.certainty] > CERTAINTY_SCORE[existing.certainty]) {
        existing.certainty = path.certainty;
      }
      existing.bestScore = Math.max(existing.bestScore, path.score);
      continue;
    }

    groups.set(key, {
      id: key,
      rootNode,
      entry,
      paths: [{ path, nodes, edges }],
      certainty: path.certainty,
      bestScore: path.score
    });
  }

  return [...groups.values()].sort((left, right) => {
    const certaintyDiff = CERTAINTY_SCORE[right.certainty] - CERTAINTY_SCORE[left.certainty];
    if (certaintyDiff !== 0) {
      return certaintyDiff;
    }

    if (right.bestScore !== left.bestScore) {
      return right.bestScore - left.bestScore;
    }

    const rightPriority = right.entry?.priority ?? 0;
    const leftPriority = left.entry?.priority ?? 0;
    if (rightPriority !== leftPriority) {
      return rightPriority - leftPriority;
    }

    const leftHeadword = displayHeadword(left.entry, left.rootNode);
    const rightHeadword = displayHeadword(right.entry, right.rootNode);
    const leftReading = left.entry?.reading ?? left.rootNode.reading ?? leftHeadword;
    const rightReading = right.entry?.reading ?? right.rootNode.reading ?? rightHeadword;
    const readingDiff = compareJapaneseText(leftReading, rightReading);
    if (readingDiff !== 0) {
      return readingDiff;
    }

    const headwordDiff = compareJapaneseText(leftHeadword, rightHeadword);
    if (headwordDiff !== 0) {
      return headwordDiff;
    }

    return compareJapaneseText(left.id, right.id);
  });
}

export function GraphView({ lexiconIndex, result }: GraphViewProps) {
  const [openTooltipId, setOpenTooltipId] = useState<string | null>(null);

  useEffect(() => {
    setOpenTooltipId(null);
  }, [result.input, result.paths.length]);

  useEffect(() => {
    if (!openTooltipId) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }

      if (target.closest('.tooltip-anchor, .path-common-badge-wrap')) {
        return;
      }

      if (
        document.activeElement instanceof HTMLElement &&
        (document.activeElement.classList.contains('node-chip') ||
          document.activeElement.classList.contains('path-common-badge'))
      ) {
        document.activeElement.blur();
      }

      setOpenTooltipId(null);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openTooltipId]);

  if (result.paths.length === 0) {
    const note = result.diagnostics.notes[0];
    const trimmedInput = result.input.trim();

    if (!trimmedInput) {
      return (
        <div className="empty-graph">
          <p>{note ?? 'Please type an inflected form or try out an example above.'}</p>
        </div>
      );
    }

    return (
      <div className="empty-graph">
        <p>No deinflection path found.</p>
      </div>
    );
  }

  const groups = groupPaths(result, lexiconIndex);
  const readingGroupCounts = new Map<string, number>();

  for (const group of groups) {
    const reading = entryReading(group.entry, group.rootNode);
    readingGroupCounts.set(reading, (readingGroupCounts.get(reading) ?? 0) + 1);
  }

  function toggleTooltip(container: HTMLElement, tooltipId: string, pointerType: string) {
    if (!shouldToggleTooltipOnPointer(pointerType)) {
      return;
    }

    updateTooltipAlignment(container);

    setOpenTooltipId((current) => (current === tooltipId ? null : tooltipId));
  }

  return (
    <div className="analysis-list">
      {groups.map((group) => {
        const entryReadingValue = entryReading(group.entry, group.rootNode);
        const readingGroupCount = readingGroupCounts.get(entryReadingValue) ?? 1;
        const visiblePaths = collapseVisiblePaths(group.paths);
        const headword = displayHeadword(group.entry, group.rootNode, { readingGroupCount });
        const reading =
          group.entry?.reading && group.entry.reading !== headword
            ? group.entry.reading
            : group.rootNode.reading && group.rootNode.reading !== headword
              ? group.rootNode.reading
              : undefined;
        const senses = senseLines(group.entry, group.rootNode);
        const variants = alternateSpellings(group.entry, group.rootNode, headword);

        return (
          <article key={group.id} className="entry-card">
            <header className="entry-header">
              <div className="entry-title">
                <h3 className="entry-headword">{renderRuby(headword, reading)}</h3>
                {variants.length > 0 ? (
                  <div className="variant-strip">
                    {variants.map((variant) => (
                      <span key={variant} className="variant-text">
                        {variant}
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className="entry-grammar">{posLabel(group.entry, group.rootNode)}</p>
              </div>
            </header>

            <div className="path-stack">
              {visiblePaths.map(({ path, nodes, edges }) => {
                const displaySurfaces = displayPathSurfaces(nodes, headword);
                const commonPath = isCommonPath(path.certainty);

                return (
                  <section key={path.id} className={`path-row ${commonPath ? 'path-row-common' : ''}`}>
                    {commonPath ? (
                      <span
                        className="path-common-badge-wrap"
                        data-open={openTooltipId === `${path.id}:common-parse-tooltip` ? 'true' : undefined}
                        onMouseEnter={(event) => updateTooltipAlignment(event.currentTarget)}
                        onFocus={(event) => updateTooltipAlignment(event.currentTarget)}
                        onTouchStart={(event) => updateTooltipAlignment(event.currentTarget)}
                      >
                        <span
                          className="path-common-badge"
                          role="img"
                          aria-label="Common parse"
                          aria-describedby={`${path.id}:common-parse-tooltip`}
                          tabIndex={0}
                          onPointerDown={(event) => {
                            if (shouldToggleTooltipOnPointer(event.pointerType)) {
                              event.preventDefault();
                            }
                          }}
                          onPointerUp={(event) =>
                            toggleTooltip(
                              event.currentTarget.parentElement ?? event.currentTarget,
                              `${path.id}:common-parse-tooltip`,
                              event.pointerType
                            )
                          }
                        >
                          ★
                        </span>
                        <span
                          id={`${path.id}:common-parse-tooltip`}
                          role="tooltip"
                          className="node-tooltip node-tooltip-right"
                          data-align="right"
                        >
                          <span className="node-tooltip-title">Common parse</span>
                          <span className="node-tooltip-body">
                            Higher-confidence path. This is one of the more standard or likely parses for the input.
                          </span>
                        </span>
                      </span>
                    ) : null}
                    <div className="path-flow">
                      {nodes.map((node, index) => {
                        const edge = edges[index];
                        const previousSurface = displaySurfaces[index - 1];
                        const currentSurface = displaySurfaces[index] ?? node.surface;
                        const label = nodeLabel(index, edges);
                        const tooltip = nodeTooltipForPath(group.entry, nodes, edges, index);
                        const tooltipId = `${path.id}:${node.id}:${index}:tooltip`;

                        return (
                          <Fragment key={`${path.id}:${node.id}:${index}`}>
                            <div className="path-step">
                              <span
                                className="tooltip-anchor"
                                data-open={openTooltipId === tooltipId ? 'true' : undefined}
                                onMouseEnter={(event) => updateTooltipAlignment(event.currentTarget)}
                                onFocus={(event) => updateTooltipAlignment(event.currentTarget)}
                                onTouchStart={(event) => updateTooltipAlignment(event.currentTarget)}
                              >
                                <span
                                  className="node-chip"
                                  tabIndex={0}
                                  aria-describedby={tooltip ? tooltipId : undefined}
                                  onPointerDown={(event) => {
                                    if (shouldToggleTooltipOnPointer(event.pointerType)) {
                                      event.preventDefault();
                                    }
                                  }}
                                  onPointerUp={(event) =>
                                    toggleTooltip(
                                      event.currentTarget.parentElement ?? event.currentTarget,
                                      tooltipId,
                                      event.pointerType
                                    )
                                  }
                                >
                                  {renderSurfaceChange(previousSurface, currentSurface)}
                                </span>

                                {tooltip ? (
                                  <span id={tooltipId} role="tooltip" className="node-tooltip" data-align="center">
                                    <span className="node-tooltip-title">{tooltip.title}</span>
                                    <span className="node-tooltip-body">{tooltip.description}</span>
                                  </span>
                                ) : null}
                              </span>

                              {label ? <span className="edge-label">{label}</span> : null}
                            </div>

                            {edge ? (
                              <span className="edge-arrow" aria-hidden="true">
                                →
                              </span>
                            ) : null}
                          </Fragment>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </div>

            {senses.length > 0 ? (
              <ol className="sense-list">
                {senses.map((sense) => (
                  <li key={sense}>{sense}</li>
                ))}
              </ol>
            ) : null}
          </article>
        );
      })}
    </div>
  );
}
