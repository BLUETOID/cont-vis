/**
 * Stack Visualizer Widget
 */

import React from 'react';
import type { StackVisualState } from '../../types/visualizer';

interface StackWidgetProps {
  state: StackVisualState;
}

export const StackWidget: React.FC<StackWidgetProps> = ({ state }) => {
  const { name, containerType, items, topIndex } = state;

  return (
    <div className="widget-card" style={{ minWidth: '190px' }}>
      <div className="widget-header">
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {containerType || 'stack'} [{items.length}]
          </span>
        </div>
      </div>

      <div className="stack-column">
        {items.length === 0 ? (
          <div style={{ margin: 'auto' }} className="empty-muted">
            (empty)
          </div>
        ) : (
          items.map((val, idx) => {
            const isTop = idx === topIndex;
            return (
              <div key={idx} className={`stack-item ${isTop ? 'stack-item-top' : ''}`}>
                <span>{Array.isArray(val) ? `{${val.join(',')}}` : String(val)}</span>
                <span className="panel-caption">{isTop ? 'TOP' : `[${idx}]`}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
