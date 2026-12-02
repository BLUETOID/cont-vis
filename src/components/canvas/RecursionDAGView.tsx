/**
 * Interactive Top-Down Recursion DAG & Call Tree View
 */

import React, { useMemo } from 'react';
import type { RecursionTreeState } from '../../types/dp';
import { computeRecursionTreeLayout } from '../../core/dp/recursionLayout';

interface RecursionDAGViewProps {
  tree: RecursionTreeState | null;
}

export const RecursionDAGView: React.FC<RecursionDAGViewProps> = ({ tree }) => {
  const { nodes, bounds } = useMemo(
    () =>
      tree && Object.keys(tree.nodes).length > 0
        ? computeRecursionTreeLayout(tree)
        : { nodes: {} as RecursionTreeState['nodes'], bounds: { width: 0, height: 0 } },
    [tree]
  );

  if (!tree || Object.keys(tree.nodes).length === 0) {
    return (
      <div className="empty-state-box">
        <h3>No recursion tree</h3>
        <p>Run a recursive function to inspect its call graph and memoized cache hits.</p>
      </div>
    );
  }

  const nodeIds = Object.keys(nodes);
  const activeNodeId = tree.activeNodeId;

  return (
    <div
      style={{
        position: 'relative',
        width: `${bounds.width}px`,
        height: `${bounds.height}px`,
        padding: '20px',
      }}
    >
      <svg
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          overflow: 'visible',
        }}
      >
        <defs>
          <marker
            id="tree-arrow"
            viewBox="0 0 10 10"
            refX="6"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto"
          >
            <path d="M 0 2 L 8 5 L 0 8 z" fill="var(--border-strong)" />
          </marker>
        </defs>

        {nodeIds.map((id) => {
          const node = nodes[id];
          if (!node.parentId || !nodes[node.parentId]) return null;
          const parent = nodes[node.parentId];

          const startX = parent.x ?? 0;
          const startY = (parent.y ?? 0) + 22;
          const endX = node.x ?? 0;
          const endY = (node.y ?? 0) - 22;
          const dy = (endY - startY) * 0.5;

          const isMemoHit = node.status === 'memo_hit';

          return (
            <path
              key={`edge-${id}`}
              d={`M ${startX} ${startY} C ${startX} ${startY + dy}, ${endX} ${endY - dy}, ${endX} ${endY}`}
              fill="none"
              stroke={isMemoHit ? 'var(--read)' : 'var(--border-strong)'}
              strokeWidth={isMemoHit ? 1.8 : 1.4}
              strokeDasharray={isMemoHit ? '4 3' : 'none'}
              markerEnd="url(#tree-arrow)"
            />
          );
        })}
      </svg>

      {nodeIds.map((id) => {
        const node = nodes[id];
        const x = node.x ?? 0;
        const y = node.y ?? 0;
        const isActive = activeNodeId === id;
        const isMemoHit = node.status === 'memo_hit';
        const hasReturn = node.returnValue !== undefined;

        const argsStr = Object.values(node.args)
          .map((v) => (typeof v === 'object' ? '...' : String(v)))
          .join(', ');

        return (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: `${x}px`,
              top: `${y}px`,
              transform: 'translate(-50%, -50%)',
              zIndex: isActive ? 30 : 15,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            <div
              style={{
                padding: '5px 11px',
                borderRadius: '5px',
                background: isMemoHit
                  ? 'var(--read-bg)'
                  : isActive
                    ? 'var(--accent-bg)'
                    : 'var(--bg-surface)',
                border: isMemoHit
                  ? '1.5px solid var(--read)'
                  : isActive
                    ? '1.5px solid var(--accent)'
                    : '1px solid var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontFamily: 'var(--font-mono)',
                fontSize: '12px',
                fontWeight: 600,
                color: isMemoHit
                  ? 'var(--read-text)'
                  : isActive
                    ? 'var(--accent-text)'
                    : 'var(--text-primary)',
                whiteSpace: 'nowrap',
              }}
            >
              <span>
                {node.name}({argsStr})
              </span>
              {hasReturn && (
                <span className="widget-type-tag" style={{ color: 'var(--read-text)' }}>
                  → {String(node.returnValue)}
                </span>
              )}
            </div>

            {isMemoHit && <span className="step-tag step-tag-memo_hit">MEMO</span>}
          </div>
        );
      })}
    </div>
  );
};
