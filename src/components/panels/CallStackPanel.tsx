/**
 * Call Stack & Frame Locals Inspector
 */

import React from 'react';
import type { CallStackFrame } from '../../types/dp';

interface CallStackPanelProps {
  callStack: CallStackFrame[];
}

export const CallStackPanel: React.FC<CallStackPanelProps> = ({ callStack }) => {
  return (
    <div className="panel-inner">
      <div className="panel-toolbar">
        <span className="panel-caption">Active call frames ({callStack.length})</span>
      </div>

      <div className="callstack-list">
        {callStack.length === 0 ? (
          <div style={{ padding: '10px' }} className="empty-muted">
            Call stack empty.
          </div>
        ) : (
          callStack
            .slice()
            .reverse()
            .map((frame, idx) => {
              const args = Object.entries(frame.args || {});
              const locals = Object.entries(frame.locals || {}).filter(
                ([k]) => !(k in (frame.args || {}))
              );

              return (
                <div
                  key={`${frame.name}-${idx}`}
                  className={`stack-frame-card ${idx === 0 ? 'stack-frame-top' : ''}`}
                >
                  <div className="stack-frame-head">
                    <span>
                      {frame.name}(
                      {args.map(([k, v]) => `${k}=${JSON.stringify(v)}`).join(', ')})
                    </span>
                    <span className="panel-caption">L{frame.line}</span>
                  </div>

                  {locals.length > 0 && (
                    <div className="stack-frame-kv">
                      {locals.map(([k, v]) => (
                        <span key={k}>
                          <span style={{ color: 'var(--text-muted)' }}>{k}:</span>{' '}
                          <span style={{ color: 'var(--text-primary)' }}>{String(v)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
        )}
      </div>
    </div>
  );
};
