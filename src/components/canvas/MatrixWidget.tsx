/**
 * 2D Matrix / Grid Visualizer Widget
 */

import React from 'react';
import type { MatrixVisualState } from '../../types/visualizer';

interface MatrixWidgetProps {
  state: MatrixVisualState;
}

export const MatrixWidget: React.FC<MatrixWidgetProps> = ({ state }) => {
  const { name, containerType, rows, cols, values, activeCell, readCells = [] } = state;

  return (
    <div className="widget-card">
      <div className="widget-header">
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {containerType || 'matrix'} [{rows}×{cols}]
          </span>
        </div>
      </div>

      <div style={{ overflow: 'auto', maxHeight: '380px' }}>
        <table className="matrix-table">
          <thead>
            <tr>
              <th className="matrix-hdr">r\c</th>
              {Array.from({ length: cols }).map((_, c) => (
                <th
                  key={c}
                  className={`matrix-hdr ${activeCell?.c === c ? 'matrix-hdr-active' : ''}`}
                >
                  [{c}]
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }).map((_, r) => (
              <tr key={r}>
                <th className={`matrix-hdr ${activeCell?.r === r ? 'matrix-hdr-active' : ''}`}>
                  [{r}]
                </th>
                {Array.from({ length: cols }).map((_, c) => {
                  const val = values[r]?.[c];
                  const isActive = activeCell?.r === r && activeCell?.c === c;
                  const isRead = readCells.some((rc) => rc.r === r && rc.c === c);

                  let cellClass = 'matrix-cell';
                  if (isActive) cellClass += ' matrix-cell-write';
                  else if (isRead) cellClass += ' matrix-cell-read';

                  return (
                    <td key={c} className={cellClass}>
                      {val !== null && val !== undefined ? String(val) : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
