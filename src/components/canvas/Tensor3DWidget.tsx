/**
 * 3D Tensor / 3D DP Slice Visualizer Widget
 * Displays layer tabs (auto-following active writes) and an optional side-by-side
 * Split Dependency view showing the active write slice next to the read dependency slice.
 */

import React, { useState } from 'react';
import type { Tensor3DVisualState } from '../../types/visualizer';

interface Tensor3DWidgetProps {
  state: Tensor3DVisualState;
}

export const Tensor3DWidget: React.FC<Tensor3DWidgetProps> = ({ state }) => {
  const { name, containerType, layers, rows, cols, values, activeCell, readCells = [] } = state;
  const [pinnedLayer, setPinnedLayer] = useState<number | null>(null);
  const [splitDeps, setSplitDeps] = useState<boolean>(true);

  const readLayers = Array.from(new Set(readCells.map((rc) => rc.layer))).sort((a, b) => a - b);

  // Determine which primary layer to show: user-pinned if valid, else active write layer, else first read layer, else 0
  const fallbackLayer =
    activeCell !== undefined
      ? activeCell.layer
      : readLayers.length > 0
        ? readLayers[0]
        : 0;
  const primaryLayer =
    pinnedLayer !== null && pinnedLayer < layers ? pinnedLayer : Math.min(fallbackLayer, Math.max(0, layers - 1));

  // Secondary dependency layer when reads occur in a different layer than the primary write layer
  const secondaryLayer =
    splitDeps
      ? readLayers.find((l) => l !== primaryLayer && l >= 0 && l < layers)
      : undefined;

  const renderSlice = (layerIdx: number, badgeLabel?: string) => {
    const slice = values[layerIdx] || [];
    const sliceActive = activeCell?.layer === layerIdx ? activeCell : undefined;
    const sliceReads = readCells.filter((rc) => rc.layer === layerIdx);

    return (
      <div key={layerIdx} className="tensor-slice-block">
        <div className="tensor-slice-label">
          <span>
            {name}[{layerIdx}]
          </span>
          {badgeLabel && <span className="widget-type-tag">{badgeLabel}</span>}
        </div>

        <div style={{ overflow: 'auto', maxHeight: '340px' }}>
          <table className="matrix-table">
            <thead>
              <tr>
                <th className="matrix-hdr">r\c</th>
                {Array.from({ length: cols }).map((_, c) => (
                  <th
                    key={c}
                    className={`matrix-hdr ${sliceActive?.c === c ? 'matrix-hdr-active' : ''}`}
                  >
                    [{c}]
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {Array.from({ length: rows }).map((_, r) => (
                <tr key={r}>
                  <th className={`matrix-hdr ${sliceActive?.r === r ? 'matrix-hdr-active' : ''}`}>
                    [{r}]
                  </th>
                  {Array.from({ length: cols }).map((_, c) => {
                    const val = slice[r]?.[c];
                    const isActive = sliceActive?.r === r && sliceActive?.c === c;
                    const isRead = sliceReads.some((rc) => rc.r === r && rc.c === c);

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

  return (
    <div className="widget-card" style={{ maxWidth: '100%' }}>
      <div className="widget-header" style={{ flexWrap: 'wrap' }}>
        <div className="widget-title-group">
          <span className="widget-name">{name}</span>
          <span className="widget-type-tag">
            {containerType || '3D tensor'} [{layers}×{rows}×{cols}]
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div className="tensor-layer-tabs" role="tablist" aria-label="3D tensor layers">
            {Array.from({ length: layers }).map((_, l) => {
              const isSelected = l === primaryLayer;
              const isWriteLayer = activeCell?.layer === l;
              const isReadLayer = readLayers.includes(l);

              return (
                <button
                  key={l}
                  type="button"
                  className={`tensor-layer-btn ${isSelected ? 'tensor-layer-btn-active' : ''}`}
                  onClick={() => setPinnedLayer(pinnedLayer === l ? null : l)}
                  title={
                    pinnedLayer === l
                      ? 'Click to resume auto-following active layer'
                      : `Pin layer ${name}[${l}]`
                  }
                >
                  <span>[{l}]</span>
                  {isWriteLayer && <span className="var-status-dot dot-changed" style={{ marginRight: 0 }} />}
                  {!isWriteLayer && isReadLayer && (
                    <span className="var-status-dot dot-created" style={{ marginRight: 0 }} />
                  )}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`segmented-btn ${splitDeps ? 'segmented-btn-active' : ''}`}
            style={{ border: '1px solid var(--border-subtle)' }}
            onClick={() => setSplitDeps((s) => !s)}
            title="Show dependency slice side-by-side when reading from another layer"
          >
            Split deps
          </button>

          {pinnedLayer !== null && (
            <button
              type="button"
              className="segmented-btn"
              style={{ border: '1px solid var(--border-subtle)' }}
              onClick={() => setPinnedLayer(null)}
              title="Resume auto-following the active layer"
            >
              Auto-follow
            </button>
          )}
        </div>
      </div>

      <div className="tensor-slices-row">
        {renderSlice(
          primaryLayer,
          activeCell?.layer === primaryLayer
            ? `write (${activeCell.r}, ${activeCell.c})`
            : pinnedLayer === primaryLayer
              ? 'pinned'
              : undefined
        )}
        {secondaryLayer !== undefined && renderSlice(secondaryLayer, 'read deps')}
      </div>
    </div>
  );
};
