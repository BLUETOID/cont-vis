/**
 * Pinned Variables Watch Inspector
 * Displays ALL in-scope variables (including loop counters, iterators, pairs,
 * structs, and container summaries) with live prev -> next diffs and value history.
 */

import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, History } from 'lucide-react';
import type { DPTraceSnapshot } from '../../types/dp';
import type { VariableWatchEntry } from '../../types/visualizer';

interface VariablesInspectorProps {
  trace: DPTraceSnapshot[];
  currentStepIndex: number;
  onSelectStep: (stepIndex: number) => void;
}

const EMPTY_VARS: VariableWatchEntry[] = [];

export const VariablesInspector: React.FC<VariablesInspectorProps> = ({
  trace,
  currentStepIndex,
  onSelectStep,
}) => {
  const [filter, setFilter] = useState('');
  const [changedOnly, setChangedOnly] = useState(false);
  const [expandedVarKey, setExpandedVarKey] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  const snapshot = trace[currentStepIndex];
  const allVariables: VariableWatchEntry[] = snapshot?.variables ?? EMPTY_VARS;

  const filteredVariables = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return allVariables.filter((v) => {
      if (changedOnly && v.status === 'unchanged') return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        v.cppType.toLowerCase().includes(q) ||
        v.displayValue.toLowerCase().includes(q)
      );
    });
  }, [allVariables, filter, changedOnly]);

  const changedCount = useMemo(
    () => allVariables.filter((v) => v.status !== 'unchanged').length,
    [allVariables]
  );

  // Build value change timeline up to currentStepIndex for the expanded variable
  const expandedHistory = useMemo(() => {
    if (!expandedVarKey) return [];
    const [scopeName, varName] = expandedVarKey.split('::');
    const history: { stepIndex: number; stepNum: number; line: number; value: string }[] = [];
    for (let i = 0; i <= currentStepIndex && i < trace.length; i++) {
      const vars = trace[i].variables || [];
      const found = vars.find((v) => v.name === varName && v.scopeName === scopeName);
      if (found && (found.status === 'created' || found.status === 'changed')) {
        history.push({
          stepIndex: i,
          stepNum: trace[i].step,
          line: trace[i].line,
          value: found.displayValue,
        });
      }
    }
    return history;
  }, [expandedVarKey, trace, currentStepIndex]);

  return (
    <section className="vars-panel" aria-label="Variables Watch">
      <div className="vars-panel-header">
        <button
          type="button"
          className="vars-panel-title"
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
          <span>Variables</span>
          <span className="tab-count">{allVariables.length}</span>
          {changedCount > 0 && (
            <span className="step-tag step-tag-assign">{changedCount} updated</span>
          )}
        </button>

        {!collapsed && (
          <div className="vars-controls">
            <input
              type="text"
              className="vars-filter-input"
              placeholder="Filter name / type..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <button
              type="button"
              className={`segmented-btn ${changedOnly ? 'segmented-btn-active' : ''}`}
              style={{ border: '1px solid var(--border-subtle)' }}
              onClick={() => setChangedOnly((c) => !c)}
              title="Show only variables created or modified on this step"
            >
              Changed only
            </button>
          </div>
        )}
      </div>

      {!collapsed && (
        <div className="vars-table-wrap">
          {filteredVariables.length === 0 ? (
            <div style={{ padding: '10px 12px' }} className="empty-muted">
              {allVariables.length === 0
                ? 'No variables in scope on this step.'
                : 'No variables match the current filter.'}
            </div>
          ) : (
            <table className="vars-table">
              <thead>
                <tr>
                  <th style={{ width: '20%' }}>Name</th>
                  <th style={{ width: '22%' }}>Type</th>
                  <th style={{ width: '16%' }}>Scope</th>
                  <th>Value (click row for history)</th>
                </tr>
              </thead>
              <tbody>
                {filteredVariables.map((v) => {
                  const key = `${v.scopeName}::${v.name}`;
                  const isExpanded = expandedVarKey === key;
                  const rowClass =
                    v.status === 'changed'
                      ? 'vars-row vars-row-changed'
                      : v.status === 'created'
                        ? 'vars-row vars-row-created'
                        : 'vars-row';

                  return (
                    <React.Fragment key={key}>
                      <tr
                        className={rowClass}
                        onClick={() => setExpandedVarKey(isExpanded ? null : key)}
                      >
                        <td className="var-name-cell">
                          <span className={`var-status-dot dot-${v.status}`} />
                          {v.name}
                        </td>
                        <td className="var-type-cell">{v.cppType}</td>
                        <td className="var-scope-cell">{v.scopeName}</td>
                        <td className="var-value-cell">
                          {v.status === 'changed' && v.prevDisplayValue !== undefined && (
                            <>
                              <span className="var-prev-val">{v.prevDisplayValue}</span>
                              <span className="var-arrow">→</span>
                            </>
                          )}
                          <span>{v.displayValue}</span>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="var-history-row">
                          <td colSpan={4}>
                            <div className="var-history-strip">
                              <History size={12} />
                              <span>History ({expandedHistory.length}):</span>
                              {expandedHistory.map((h) => (
                                <button
                                  key={h.stepIndex}
                                  type="button"
                                  className="history-chip"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onSelectStep(h.stepIndex);
                                  }}
                                  title={`Jump to step ${h.stepNum} (line ${h.line})`}
                                >
                                  <span className="history-chip-step">#{h.stepNum}</span>
                                  {h.value}
                                </button>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
};
