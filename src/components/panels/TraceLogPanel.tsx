/**
 * Chronological Execution Trace Log Panel
 * Lists every executed step with line number, step kind, and explanation.
 */

import React, { useEffect, useRef } from 'react';
import type { DPTraceSnapshot } from '../../types/dp';
import type { StepKind } from '../../types/visualizer';

interface TraceLogPanelProps {
  trace: DPTraceSnapshot[];
  visibleIndices: number[];
  currentStepIndex: number;
  onSelectStep: (stepIndex: number) => void;
}

const SHORT_KIND: Record<StepKind, string> = {
  decl: 'DECL',
  assign: 'WRITE',
  branch: 'BRANCH',
  loop_cond: 'LOOP',
  loop_update: 'STEP',
  container: 'STL',
  io: 'IO',
  call: 'CALL',
  return: 'RET',
  control: 'CTRL',
  complete: 'EXIT',
};

export const TraceLogPanel: React.FC<TraceLogPanelProps> = ({
  trace,
  visibleIndices,
  currentStepIndex,
  onSelectStep,
}) => {
  const activeRowRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: 'nearest' });
  }, [currentStepIndex]);

  return (
    <div className="panel-inner">
      <div className="panel-toolbar">
        <span className="panel-caption">
          Click any step to jump directly to that line and memory state ({visibleIndices.length} steps)
        </span>
      </div>

      <div className="trace-list" role="listbox" aria-label="Execution trace">
        {visibleIndices.length === 0 ? (
          <div style={{ padding: '12px' }} className="empty-muted">
            Run code to inspect step-by-step execution trace.
          </div>
        ) : (
          visibleIndices.map((idx, pos) => {
            const snap = trace[idx];
            if (!snap) return null;
            const isActive = idx === currentStepIndex;
            const kind: StepKind = snap.stepKind ?? 'assign';

            return (
              <button
                key={snap.step}
                ref={isActive ? activeRowRef : null}
                type="button"
                role="option"
                aria-selected={isActive}
                className={`trace-row ${isActive ? 'trace-row-active' : ''}`}
                onClick={() => onSelectStep(idx)}
              >
                <span className="trace-step-num">#{pos + 1}</span>
                <span className="trace-line-num">L{snap.line}</span>
                <span className={`step-tag step-tag-${kind}`}>{SHORT_KIND[kind]}</span>
                <span className="trace-desc" title={snap.explanation}>
                  {snap.explanation}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
