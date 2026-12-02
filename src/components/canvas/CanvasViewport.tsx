/**
 * Pan & Zoom Viewport (used for wide spatial views like Recursion DAG)
 */

import React, { useState, useRef } from 'react';
import { ZoomIn, ZoomOut, Maximize2 } from 'lucide-react';

interface CanvasViewportProps {
  children: React.ReactNode;
}

export const CanvasViewport: React.FC<CanvasViewportProps> = ({ children }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 24, y: 24 });
  const [zoom, setZoom] = useState<number>(1.0);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX - pan.x, y: e.clientY - pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    setPan({
      x: e.clientX - dragStartRef.current.x,
      y: e.clientY - dragStartRef.current.y,
    });
  };

  const handleMouseUp = () => setIsDragging(false);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    if (!containerRef.current) return;
    const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(Math.max(zoom * zoomFactor, 0.35), 2.2);
    const rect = containerRef.current.getBoundingClientRect();
    const cursorX = e.clientX - rect.left;
    const cursorY = e.clientY - rect.top;
    setPan({
      x: cursorX - (cursorX - pan.x) * (newZoom / zoom),
      y: cursorY - (cursorY - pan.y) * (newZoom / zoom),
    });
    setZoom(newZoom);
  };

  const handleResetView = () => {
    setPan({ x: 24, y: 24 });
    setZoom(1.0);
  };

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onWheel={handleWheel}
      style={{
        flex: 1,
        position: 'relative',
        overflow: 'hidden',
        background: 'var(--bg-canvas)',
        cursor: isDragging ? 'grabbing' : 'grab',
        userSelect: 'none',
      }}
    >
      <div
        style={{
          position: 'absolute',
          bottom: '12px',
          right: '12px',
          zIndex: 20,
          display: 'flex',
          alignItems: 'center',
          gap: '4px',
          background: 'var(--bg-surface)',
          padding: '4px',
          borderRadius: '6px',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => setZoom((z) => Math.min(z * 1.15, 2.2))}
          title="Zoom in"
        >
          <ZoomIn size={13} />
        </button>
        <span className="panel-caption" style={{ fontFamily: 'var(--font-mono)', minWidth: '38px', textAlign: 'center' }}>
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => setZoom((z) => Math.max(z * 0.85, 0.35))}
          title="Zoom out"
        >
          <ZoomOut size={13} />
        </button>
        <button
          type="button"
          className="btn btn-icon"
          onClick={handleResetView}
          title="Reset pan & zoom"
        >
          <Maximize2 size={13} />
        </button>
      </div>

      <div
        style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: '0 0',
          position: 'absolute',
          top: 0,
          left: 0,
        }}
      >
        {children}
      </div>
    </div>
  );
};
