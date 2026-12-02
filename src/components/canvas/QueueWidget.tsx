/**
 * Queue / Deque / Priority Queue Visualizer Widget
 */

import React from 'react';
import type { QueueVisualState } from '../../types/visualizer';

interface QueueWidgetProps {
  state: QueueVisualState;
}

export const QueueWidget: React.FC<QueueWidgetProps> = ({ state }) => {
  const { name, containerType, items } = state;
  const isPq = (containerType || '').includes('priority_queue');

  return (
    <div className="widget-card">
      <div className="widget-header">
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {containerType || 'queue'} [{items.length}]
          </span>
        </div>
      </div>

      <div className="queue-pipe">
        <span className="queue-cap">{isPq ? 'TOP' : 'FRONT'}</span>

        {items.length === 0 ? (
          <div style={{ margin: 'auto' }} className="empty-muted">
            (empty)
          </div>
        ) : (
          items.map((val, idx) => (
            <div
              key={idx}
              className={`cell-box ${idx === 0 ? 'cell-box-iter' : ''}`}
              style={{ flexShrink: 0 }}
            >
              {Array.isArray(val) ? `{${val.join(',')}}` : String(val)}
            </div>
          ))
        )}

        <span className="queue-cap">{isPq ? 'TAIL' : 'BACK'}</span>
      </div>
    </div>
  );
};
