/**
 * 1D Array / Vector Visualizer Widget
 */

import React from 'react';
import type { ArrayVisualState, PointerVisualState } from '../../types/visualizer';

interface ArrayWidgetProps {
  state: ArrayVisualState;
  pointers?: Record<string, PointerVisualState>;
}

export const ArrayWidget: React.FC<ArrayWidgetProps> = ({ state, pointers = {} }) => {
  const { name, containerType, values, activeIndices, readIndices, iteratorPointers = [] } = state;

  const getPointersForIndex = (idx: number) =>
    Object.values(pointers).filter((p) => p.value === idx);

  const getItersForIndex = (idx: number) =>
    iteratorPointers.filter((p) => !p.isEnd && p.index === idx);

  const endIters = iteratorPointers.filter((p) => p.isEnd);
  const typeLabel = containerType || 'vector';

  return (
    <div className="widget-card">
      <div className="widget-header">
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {typeLabel} [{values.length}]
          </span>
        </div>
      </div>

      {values.length === 0 ? (
        <div className="widget-empty">(empty)</div>
      ) : (
        <div className="strip-scroll">
          {values.map((val, idx) => {
            const isActive = activeIndices.includes(idx);
            const isRead = readIndices.includes(idx);
            const idxPointers = getPointersForIndex(idx);
            const iters = getItersForIndex(idx);

            let boxClass = 'cell-box';
            if (isActive) boxClass += ' cell-box-write';
            else if (isRead) boxClass += ' cell-box-read';
            else if (iters.length > 0) boxClass += ' cell-box-iter';

            return (
              <div key={idx} className="cell-col">
                {(idxPointers.length > 0 || iters.length > 0) && (
                  <div className="pointer-stack">
                    {idxPointers.map((p) => (
                      <span key={p.name} className="pointer-badge">
                        {p.name} ▼
                      </span>
                    ))}
                    {iters.map((it) => (
                      <span key={it.name} className="pointer-badge pointer-badge-iter">
                        {it.name} ▼
                      </span>
                    ))}
                  </div>
                )}

                <div className={boxClass}>
                  {val === null || val === undefined
                    ? '—'
                    : Array.isArray(val)
                      ? `{${val.join(',')}}`
                      : String(val)}
                </div>

                <div className={`cell-index ${isActive ? 'cell-index-active' : ''}`}>
                  [{idx}]
                </div>
              </div>
            );
          })}

          {endIters.length > 0 && (
            <div className="cell-col">
              <div className="pointer-stack">
                {endIters.map((it) => (
                  <span key={it.name} className="pointer-badge pointer-badge-iter">
                    {it.name} ▼
                  </span>
                ))}
              </div>
              <div className="cell-box cell-box-sentinel cell-box-sentinel-active">end()</div>
              <div className="cell-index">—</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
