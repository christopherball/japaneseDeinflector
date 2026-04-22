import { startTransition, useEffect, useDeferredValue, useRef, useState } from 'react';
import { builtInExamples } from '../morphology/examples';
import { analyzeInput } from '../morphology/analysis';
import { loadLexiconIndex, type LexiconIndex } from '../morphology/lexicon';
import type { AnalysisResult } from '../morphology/types';
import { GraphView } from '../components/GraphView';
import { useLocalStorageState } from './useLocalStorageState';

function emptyResult(): AnalysisResult {
  return {
    input: '',
    selectedChunk: '',
    leadingContext: '',
    trailingContext: '',
    nodes: [],
    edges: [],
    paths: [],
    diagnostics: {
      exploredStates: 0,
      matchedLexiconEntries: 0,
      notes: ['Loading the offline lexicon.']
    }
  };
}

export function App() {
  const [input, setInput] = useLocalStorageState('morph-explorer-input', builtInExamples[0].input);
  const [lexiconIndex, setLexiconIndex] = useState<LexiconIndex | undefined>();
  const [analysis, setAnalysis] = useState<AnalysisResult>(emptyResult);
  const [loadingError, setLoadingError] = useState<string | undefined>();
  const [examplesOpen, setExamplesOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const examplePickerRef = useRef<HTMLDivElement>(null);
  const exampleTriggerRef = useRef<HTMLButtonElement>(null);
  const exampleApplyTimerRef = useRef<number | null>(null);
  const deferredInput = useDeferredValue(input);

  function applyExample(nextInput: string) {
    if (!nextInput) {
      return;
    }

    if (exampleApplyTimerRef.current !== null) {
      window.clearTimeout(exampleApplyTimerRef.current);
    }

    setInput('');
    exampleApplyTimerRef.current = window.setTimeout(() => {
      setInput(nextInput);
      inputRef.current?.focus();
      exampleApplyTimerRef.current = null;
    }, 0);
  }

  useEffect(() => {
    let cancelled = false;

    loadLexiconIndex()
      .then((index) => {
        if (cancelled) {
          return;
        }

        setLexiconIndex(index);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }

        setLoadingError(error instanceof Error ? error.message : 'Unknown lexicon load failure');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!lexiconIndex) {
      return;
    }

    startTransition(() => {
      const next = analyzeInput(deferredInput, lexiconIndex);
      setAnalysis(next);
    });
  }, [deferredInput, lexiconIndex]);

  useEffect(() => {
    return () => {
      if (exampleApplyTimerRef.current !== null) {
        window.clearTimeout(exampleApplyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!examplesOpen) {
      return;
    }

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }

      if (examplePickerRef.current?.contains(target)) {
        return;
      }

      setExamplesOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') {
        return;
      }

      setExamplesOpen(false);
      exampleTriggerRef.current?.focus();
    }

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [examplesOpen]);

  return (
    <div className="app-shell">
      <header className="topbar panel">
        <div className="topbar-row">
          <div className="topbar-brand">
            <p className="eyebrow">Japanese Deinflector</p>
            <p className="topbar-note">Used for reverse-engineering inflected forms.</p>
          </div>

          <div className="topbar-controls">
            <div className="example-picker" ref={examplePickerRef}>
              <div className="example-select-wrap">
                <button
                  ref={exampleTriggerRef}
                  type="button"
                  className="example-trigger"
                  aria-label="Examples"
                  aria-haspopup="listbox"
                  aria-expanded={examplesOpen}
                  aria-controls="examples-menu"
                  onClick={() => setExamplesOpen((current) => !current)}
                >
                  Examples
                </button>

                {examplesOpen ? (
                  <div id="examples-menu" className="example-menu" role="listbox" aria-label="Examples">
                    {builtInExamples.map((example) => (
                      <button
                        key={example.input}
                        type="button"
                        role="option"
                        aria-selected="false"
                        className="example-option"
                        onClick={() => {
                          setExamplesOpen(false);
                          applyExample(example.input);
                        }}
                      >
                        {example.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="compact-search">
              <label className="search-card">
                <input
                  ref={inputRef}
                  className="search-input"
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder="Type inflected form here"
                  aria-label="Type inflected form here"
                  autoFocus
                />
              </label>
              <button
                type="button"
                className="ghost-button search-clear"
                aria-label="Clear search"
                onClick={() => {
                  setInput('');
                  inputRef.current?.focus();
                }}
                disabled={input.length === 0}
              >
                ×
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="workspace">
        <section className="panel results-panel" aria-label="Analysis results">
          {loadingError ? (
            <div className="empty-graph">
              <p>Built-in data could not load.</p>
              <p>{loadingError}</p>
            </div>
          ) : !lexiconIndex ? (
            <div className="empty-graph">
              <p>Loading…</p>
            </div>
          ) : (
            <GraphView lexiconIndex={lexiconIndex} result={analysis} />
          )}
          {analysis.paths.length > 0 && analysis.diagnostics.notes.length > 0 ? (
            <p className="results-note">{analysis.diagnostics.notes.join(' ')}</p>
          ) : null}
        </section>
      </main>
    </div>
  );
}
