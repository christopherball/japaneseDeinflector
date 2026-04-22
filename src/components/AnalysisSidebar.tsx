import { useState } from 'react';
import type { AnalysisResult } from '../morphology/types';

interface AnalysisSidebarProps {
  result: AnalysisResult;
  selectedNodeId?: string;
  selectedPathId?: string;
  onSelectPath(pathId: string): void;
  onSelectNode(nodeId: string, pathId: string): void;
}

export function AnalysisSidebar({
  result,
  selectedNodeId,
  selectedPathId,
  onSelectPath,
  onSelectNode
}: AnalysisSidebarProps) {
  const selectedNode = result.nodes.find((node) => node.id === selectedNodeId) ?? result.nodes[0];
  const selectedPath =
    result.paths.find((path) => path.id === selectedPathId) ?? result.paths[0];
  const [copied, setCopied] = useState(false);

  const certaintyLabel = (certainty: string) => `${certainty.charAt(0).toUpperCase()}${certainty.slice(1)}`;

  const handleCopyTrace = async () => {
    if (!selectedPath || typeof navigator === 'undefined' || !navigator.clipboard) {
      return;
    }

    await navigator.clipboard.writeText(selectedPath.traceText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="sidebar-stack">
      <section className="panel">
        <div className="panel-heading">
          <h2>Form</h2>
          {selectedNode ? <span className="certainty-chip">{certaintyLabel(selectedNode.certainty)}</span> : null}
        </div>
        {selectedNode ? (
          <div className="inspector-details">
            <div className="inspector-surface">
              <strong>{selectedNode.surface}</strong>
              {selectedNode.reading ? <span>{selectedNode.reading}</span> : null}
            </div>
            <p className="muted">
              {selectedNode.pos} · {selectedNode.formLabel}
              {selectedNode.gloss ? ` · ${selectedNode.gloss}` : ''}
            </p>
            <p>{selectedNode.trace.why}</p>
            {selectedNode.trace.createdByRuleLabel ? (
              <p className="muted">
                Step: <strong>{selectedNode.trace.createdByRuleLabel}</strong>
              </p>
            ) : null}
            <div className="inspector-list">
              <h3>Other paths</h3>
              {selectedNode.trace.acceptedAlternatives.length > 0 ? (
                <ul>
                  {selectedNode.trace.acceptedAlternatives.map((alternative) => (
                    <li key={alternative}>{alternative}</li>
                  ))}
                </ul>
              ) : (
                <p className="muted">No other path here.</p>
              )}
            </div>
          </div>
        ) : (
          <p className="muted">Select a form to inspect it.</p>
        )}
      </section>

      <section className="panel">
        <div className="panel-heading">
          <h2>Other Paths</h2>
          <span className="panel-count">{result.paths.length}</span>
        </div>
        <div className="path-list">
          {result.paths.map((path) => (
            <button
              key={path.id}
              className={`path-card ${path.id === selectedPathId ? 'path-card-active' : ''}`}
              type="button"
              onClick={() => {
                onSelectPath(path.id);
                onSelectNode(path.nodeIds[path.nodeIds.length - 1], path.id);
              }}
            >
              <span className="path-card-meta">
                <strong>{certaintyLabel(path.certainty)}</strong>
                <span>{path.nodeIds.length} forms</span>
              </span>
              <span className="path-card-trace">{path.traceText}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Path Text</h2>
          </div>
          <button className="ghost-button" type="button" onClick={handleCopyTrace}>
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        {selectedPath ? (
          <div className="trace-panel">
            <code>{selectedPath.traceText}</code>
          </div>
        ) : (
          <p className="muted">No path yet.</p>
        )}
      </section>
    </div>
  );
}
