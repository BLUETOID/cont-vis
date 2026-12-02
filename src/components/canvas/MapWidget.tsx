/**
 * Map / Unordered Map Visualizer Widget
 */

import React from 'react';
import type { MapVisualState } from '../../types/visualizer';

interface MapWidgetProps {
  state: MapVisualState;
}

export const MapWidget: React.FC<MapWidgetProps> = ({ state }) => {
  const { name, containerType, entries, activeKey, iteratorPointers = [] } = state;
  const endIters = iteratorPointers.filter((p) => p.isEnd);

  return (
    <div className="widget-card" style={{ minWidth: '260px' }}>
      <div className="widget-header">
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {containerType || 'map'} [{entries.length}]
          </span>
        </div>
        {endIters.length > 0 && (
          <div style={{ display: 'flex', gap: '4px' }}>
            {endIters.map((it) => (
              <span key={it.name} className="pointer-badge pointer-badge-iter">
                {it.name} = end()
              </span>
            ))}
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="widget-empty">(empty)</div>
      ) : (
        <div className="map-grid">
          {entries.map(([key, val], idx) => {
            const isActive = activeKey !== undefined && activeKey === key;
            const iters = iteratorPointers.filter((p) => !p.isEnd && p.index === idx);
            return (
              <div
                key={idx}
                className={`map-entry ${isActive ? 'map-entry-active' : ''}`}
              >
                <div>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
                    {String(key)}
                  </span>
                  {iters.map((it) => (
                    <span
                      key={it.name}
                      className="pointer-badge pointer-badge-iter"
                      style={{ marginLeft: '6px' }}
                    >
                      {it.name}
                    </span>
                  ))}
                </div>
                <span style={{ color: 'var(--text-muted)' }}>→</span>
                <span style={{ color: 'var(--accent-text)', fontWeight: 600 }}>
                  {Array.isArray(val) ? `{${val.join(',')}}` : String(val)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
