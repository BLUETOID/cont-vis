/**
 * Time-Travel Playback Controls, Timeline Scrubber, and Step Granularity Toggle
 */

import React, { useEffect } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { DPTraceSnapshot } from '../../types/dp';
import type { StepKind } from '../../types/visualizer';

export type StepGranularity = 'detailed' | 'mutations';

interface ControlsProps {
  visibleIndices: number[];
  trace: DPTraceSnapshot[];
  currentStepIndex: number;
  onSelectStep: (index: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  playbackSpeed: number;
  onChangeSpeed: (speed: number) => void;
  granularity: StepGranularity;
  onChangeGranularity: (mode: StepGranularity) => void;
}

const STEP_LABELS: Record<StepKind, string> = {
  decl: 'DECL',
  assign: 'WRITE',
  branch: 'BRANCH',
  loop_cond: 'LOOP',
  loop_update: 'STEP',
  container: 'STL',
  io: 'IO',
  call: 'CALL',
  return: 'RET',
  control: 'CTRL',
  complete: 'EXIT',
};

export const Controls: React.FC<ControlsProps> = ({
  visibleIndices,
  trace,
  currentStepIndex,
  onSelectStep,
  isPlaying,
  onTogglePlay,
  playbackSpeed,
  onChangeSpeed,
  granularity,
  onChangeGranularity,
}) => {
  const totalVisible = visibleIndices.length;
  const currentPos = Math.max(
    0,
    visibleIndices.findIndex((idx) => idx >= currentStepIndex)
  );
  const clampedPos = totalVisible > 0 ? Math.min(currentPos, totalVisible - 1) : 0;
  const currentSnapshot = trace[currentStepIndex];

  useEffect(() => {
    if (!isPlaying) return;
    if (totalVisible === 0 || clampedPos >= totalVisible - 1) {
      onTogglePlay();
      return;
    }

    const interval = setInterval(() => {
      const nextPos = Math.min(clampedPos + 1, totalVisible - 1);
      onSelectStep(visibleIndices[nextPos]);
    }, 520 / playbackSpeed);

    return () => clearInterval(interval);
  }, [isPlaying, clampedPos, totalVisible, playbackSpeed, onTogglePlay, onSelectStep, visibleIndices]);

  const jumpToPos = (pos: number) => {
    if (totalVisible === 0) return;
    const bounded = Math.max(0, Math.min(pos, totalVisible - 1));
    onSelectStep(visibleIndices[bounded]);
  };

  const stepKind: StepKind = currentSnapshot?.stepKind ?? 'assign';
  const badgeText =
    currentSnapshot?.phase === 'memo_hit' ? 'MEMO' : STEP_LABELS[stepKind] ?? 'STEP';
  const badgeClass =
    currentSnapshot?.phase === 'memo_hit' ? 'step-tag-memo_hit' : `step-tag-${stepKind}`;

  return (
    <footer className="controls-footer">
      <div className="controls-transport">
        <button
          type="button"
          className="btn btn-icon"
          onClick={() => jumpToPos(0)}
          disabled={clampedPos === 0 || totalVisible === 0}
          title="First step (Home)"
          aria-label="First step"
        >
          <SkipBack size={14} />
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={() => jumpToPos(clampedPos - 1)}
          disabled={clampedPos === 0 || totalVisible === 0}
          title="Previous step (Left Arrow)"
          aria-label="Previous step"
        >
          <ChevronLeft size={15} />
        </button>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onTogglePlay}
          disabled={totalVisible === 0}
          style={{ minWidth: '76px' }}
          title="Play / Pause (Space)"
        >
          {isPlaying ? <Pause size={13} /> : <Play size={13} fill="currentColor" />}
          <span>{isPlaying ? 'Pause' : 'Play'}</span>
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={() => jumpToPos(clampedPos + 1)}
          disabled={clampedPos >= totalVisible - 1 || totalVisible === 0}
          title="Next step (Right Arrow)"
          aria-label="Next step"
        >
          <ChevronRight size={15} />
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={() => jumpToPos(totalVisible - 1)}
          disabled={clampedPos >= totalVisible - 1 || totalVisible === 0}
          title="Final step (End)"
          aria-label="Final step"
        >
          <SkipForward size={14} />
        </button>
      </div>

      <div className="controls-scrubber">
        <div className="scrubber-meta">
          <div className="scrubber-meta-left">
            <span className="step-counter">
              Step {totalVisible > 0 ? clampedPos + 1 : 0} / {totalVisible}
            </span>
            {currentSnapshot && (
              <>
                <span className={`step-tag ${badgeClass}`}>{badgeText}</span>
                <span className="panel-caption">L{currentSnapshot.line}</span>
              </>
            )}
          </div>
          <span className="scrubber-explanation" title={currentSnapshot?.explanation}>
            {currentSnapshot?.explanation || 'Ready'}
          </span>
        </div>

        <input
          type="range"
          className="timeline-slider"
          min={0}
          max={Math.max(0, totalVisible - 1)}
          value={clampedPos}
          onChange={(e) => jumpToPos(Number(e.target.value))}
          disabled={totalVisible <= 1}
          aria-label="Execution timeline"
        />
      </div>

      <div className="controls-right">
        <div className="segmented" role="group" aria-label="Step granularity">
          <button
            type="button"
            className={`segmented-btn ${granularity === 'detailed' ? 'segmented-btn-active' : ''}`}
            onClick={() => onChangeGranularity('detailed')}
            title="Show every line: branches, loop conditions, increments, mutations, and I/O"
          >
            Detailed
          </button>
          <button
            type="button"
            className={`segmented-btn ${granularity === 'mutations' ? 'segmented-btn-active' : ''}`}
            onClick={() => onChangeGranularity('mutations')}
            title="Skip loop condition checks; jump between assignments, STL ops, and I/O"
          >
            Mutations
          </button>
        </div>

        <select
          className="select-input"
          value={playbackSpeed}
          onChange={(e) => onChangeSpeed(Number(e.target.value))}
          aria-label="Playback speed"
        >
          <option value={0.5}>0.5x</option>
          <option value={1}>1.0x</option>
          <option value={1.5}>1.5x</option>
          <option value={2}>2.0x</option>
          <option value={4}>4.0x</option>
        </select>
      </div>
    </footer>
  );
};
