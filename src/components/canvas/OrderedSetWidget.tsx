/**
 * Ordered Set / Multiset / Unordered Set Visualizer Widget
 * Displays sorted elements, live iterator markers (e.g. it), and explicit end() sentinel.
 */

import React from 'react';
import type { SetVisualState } from '../../types/visualizer';

interface OrderedSetWidgetProps {
  state: SetVisualState;
}

export const OrderedSetWidget: React.FC<OrderedSetWidgetProps> = ({ state }) => {
  const { name, kind, values, activeIndex, iteratorPointers = [] } = state;

  const endPointers = iteratorPointers.filter((p) => p.isEnd);
  const getIteratorsAt = (idx: number) =>
    iteratorPointers.filter((p) => !p.isEnd && p.index === idx);

  return (
    <div className="widget-card">
      <div className="widget-header">
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {kind} [{values.length}]
          </span>
        </div>
      </div>

      <div className="strip-scroll">
        {values.map((val, idx) => {
          const iters = getIteratorsAt(idx);
          const isIterTarget = iters.length > 0;
          const isActive = activeIndex === idx;

          const boxClass = isIterTarget
            ? 'cell-box cell-box-iter'
            : isActive
              ? 'cell-box cell-box-write'
              : 'cell-box';

          return (
            <div key={idx} className="cell-col">
              {iters.length > 0 && (
                <div className="pointer-stack">
                  {iters.map((it) => (
                    <span key={it.name} className="pointer-badge pointer-badge-iter">
                      {it.name} ▼
                    </span>
                  ))}
                </div>
              )}

              <div className={boxClass}>
                {Array.isArray(val) ? `{${val.join(',')}}` : String(val)}
              </div>
              <div className={`cell-index ${isActive || isIterTarget ? 'cell-index-active' : ''}`}>
                [{idx}]
              </div>
            </div>
          );
        })}

        {/* Explicit end() sentinel slot so it == mset.end() is unmistakable */}
        <div className="cell-col">
          {endPointers.length > 0 && (
            <div className="pointer-stack">
              {endPointers.map((it) => (
                <span key={it.name} className="pointer-badge pointer-badge-iter">
                  {it.name} ▼
                </span>
              ))}
            </div>
          )}
          <div
            className={`cell-box cell-box-sentinel ${
              endPointers.length > 0 ? 'cell-box-sentinel-active' : ''
            }`}
          >
            end()
          </div>
          <div className="cell-index">—</div>
        </div>
      </div>
    </div>
  );
};
