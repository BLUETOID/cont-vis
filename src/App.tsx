/**
 * dp-vis: Client-Side C++ Data Structure & DP Debugger
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import { GitFork, LayoutGrid } from 'lucide-react';
import { Header } from './components/common/Header';
import { Controls, type StepGranularity } from './components/common/Controls';
import { CanvasViewport } from './components/canvas/CanvasViewport';
import { DataStructureCanvas } from './components/canvas/DataStructureCanvas';
import { RecursionDAGView } from './components/canvas/RecursionDAGView';
import { VariablesInspector } from './components/panels/VariablesInspector';
import { TraceLogPanel } from './components/panels/TraceLogPanel';
import { CallStackPanel } from './components/panels/CallStackPanel';
import { TerminalConsole } from './components/panels/TerminalConsole';
import { StdinInputPanel } from './components/panels/StdinInputPanel';
import { GuideModal } from './components/panels/GuideModal';
import { CodeEditor } from './components/editor/CodeEditor';

import { CODE_TEMPLATES, getTemplateById } from './presets/templates';
import type { DPTraceSnapshot } from './types/dp';
import type { StepKind } from './types/visualizer';
import { runCppDPInterpreter } from './core/interpreter';

const THEME_STORAGE_KEY = 'dpvis_theme';

function readInitialTheme(): 'dark' | 'light' {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore storage errors
  }
  return 'dark';
}

export function App() {
  const defaultTemplate = CODE_TEMPLATES[0];
  const [currentTemplateId, setCurrentTemplateId] = useState<string>(defaultTemplate.id);
  const [code, setCode] = useState<string>(defaultTemplate.code);
  const [stdin, setStdin] = useState<string>(defaultTemplate.defaultStdin || '');

  const [theme, setTheme] = useState<'dark' | 'light'>(readInitialTheme);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  // Execution & Trace State
  const [trace, setTrace] = useState<DPTraceSnapshot[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(0);
  const [stdout, setStdout] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | undefined>(undefined);
  const [errorLine, setErrorLine] = useState<number | undefined>(undefined);
  const [isExecuting, setIsExecuting] = useState<boolean>(false);

  // Playback, Granularity & Tabs
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [granularity, setGranularity] = useState<StepGranularity>('detailed');
  const [activeLeftTab, setActiveLeftTab] = useState<'input' | 'terminal' | 'trace' | 'callstack'>('trace');
  const [activeCanvasView, setActiveCanvasView] = useState<'structures' | 'recursion'>('structures');

  // Resizable Split Pane
  const [leftWidth, setLeftWidth] = useState<number>(43);
  const [isDraggingDivider, setIsDraggingDivider] = useState<boolean>(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    if (!isDraggingDivider) return;
    const handleMouseMove = (e: MouseEvent) => {
      const next = (e.clientX / window.innerWidth) * 100;
      if (next >= 22 && next <= 72) setLeftWidth(next);
    };
    const handleMouseUp = () => setIsDraggingDivider(false);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDraggingDivider]);

  const hasRecursion = useMemo(
    () => trace.some((s) => s.recursionTree && Object.keys(s.recursionTree.nodes).length > 1),
    [trace]
  );

  const hasCin = useMemo(
    () => /\bcin\s*>>/.test(code) || /\bgetline\s*\(/.test(code),
    [code]
  );

  const visibleIndices = useMemo(() => {
    if (granularity === 'detailed') {
      return trace.map((_, idx) => idx);
    }
    const indices: number[] = [];
    for (let i = 0; i < trace.length; i++) {
      const kind = trace[i].stepKind;
      if (kind !== 'loop_cond') {
        indices.push(i);
      }
    }
    return indices.length > 0 ? indices : trace.map((_, idx) => idx);
  }, [trace, granularity]);

  const runWith = useCallback((sourceCode: string, inputText: string) => {
    setIsExecuting(true);
    setIsPlaying(false);
    setErrorMessage(undefined);
    setErrorLine(undefined);

    try {
      const result = runCppDPInterpreter(sourceCode, { stdin: inputText });
      setTrace(result.trace);
      setStdout(result.stdout);
      setCurrentStepIndex(0);

      if (result.error) {
        setErrorMessage(result.error);
        setErrorLine(result.errorLine);
      }
    } finally {
      setIsExecuting(false);
    }
  }, []);

  const executeCode = useCallback(() => {
    runWith(code, stdin);
  }, [code, stdin, runWith]);

  const handleSelectTemplate = (templateId: string) => {
    setCurrentTemplateId(templateId);
    const tmpl = getTemplateById(templateId);
    if (tmpl) {
      const nextStdin = tmpl.defaultStdin ?? '';
      setCode(tmpl.code);
      setStdin(nextStdin);
      setActiveCanvasView('structures');
      runWith(tmpl.code, nextStdin);
    }
  };

  const handleLoadGuideSnippet = (snippetCode: string, snippetStdin?: string) => {
    const nextStdin = snippetStdin ?? '';
    setCode(snippetCode);
    setStdin(nextStdin);
    setActiveCanvasView('structures');
    runWith(snippetCode, nextStdin);
  };

  // Run initial preset once on mount
  useEffect(() => {
    runWith(defaultTemplate.code, defaultTemplate.defaultStdin || '');
  }, [runWith, defaultTemplate.code, defaultTemplate.defaultStdin]);

  // Global keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.closest('.monaco-editor') !== null;

      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        executeCode();
        return;
      }

      if (isTextField) return;

      if (e.key === '?') {
        e.preventDefault();
        setGuideOpen((o) => !o);
        return;
      }

      if (guideOpen) return;

      const curPos = Math.max(
        0,
        visibleIndices.findIndex((idx) => idx >= currentStepIndex)
      );

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        if (visibleIndices.length > 0) {
          setCurrentStepIndex(visibleIndices[Math.max(0, curPos - 1)]);
        }
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        if (visibleIndices.length > 0) {
          setCurrentStepIndex(visibleIndices[Math.min(visibleIndices.length - 1, curPos + 1)]);
        }
      } else if (e.code === 'Home') {
        e.preventDefault();
        if (visibleIndices.length > 0) setCurrentStepIndex(visibleIndices[0]);
      } else if (e.code === 'End') {
        e.preventDefault();
        if (visibleIndices.length > 0) {
          setCurrentStepIndex(visibleIndices[visibleIndices.length - 1]);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [executeCode, guideOpen, visibleIndices, currentStepIndex]);

  const currentSnapshot: DPTraceSnapshot | null = trace[currentStepIndex] || null;
  const currentStepStdout = currentSnapshot ? currentSnapshot.stdout : stdout;
  const currentStepKind: StepKind = currentSnapshot?.stepKind ?? 'assign';

  return (
    <div className="app-shell">
      <Header
        currentTemplateId={currentTemplateId}
        onSelectTemplate={handleSelectTemplate}
        onRunCode={executeCode}
        onReset={() => {
          setIsPlaying(false);
          setCurrentStepIndex(0);
        }}
        onOpenGuide={() => setGuideOpen(true)}
        theme={theme}
        onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
        isExecuting={isExecuting}
      />

      <div className="workspace-split">
        {/* Left Pane: Code Editor + Tool Tabs */}
        <div className="left-pane" style={{ width: `${leftWidth}%` }}>
          <div className="editor-pane">
            <CodeEditor
              code={code}
              onChangeCode={setCode}
              activeLine={currentSnapshot?.line}
              errorMessage={errorMessage}
              errorLine={errorLine}
              onDismissError={() => setErrorMessage(undefined)}
              theme={theme}
              onRun={executeCode}
            />
          </div>

          <div className="bottom-tools-pane">
            <div className="pane-tabs" role="tablist">
              <button
                type="button"
                className={`pane-tab ${activeLeftTab === 'input' ? 'pane-tab-active' : ''}`}
                onClick={() => setActiveLeftTab('input')}
              >
                <span>Input (cin)</span>
                {hasCin && <span className="tab-dot" title="Code reads from stdin" />}
              </button>

              <button
                type="button"
                className={`pane-tab ${activeLeftTab === 'terminal' ? 'pane-tab-active' : ''}`}
                onClick={() => setActiveLeftTab('terminal')}
              >
                <span>Output</span>
              </button>

              <button
                type="button"
                className={`pane-tab ${activeLeftTab === 'trace' ? 'pane-tab-active' : ''}`}
                onClick={() => setActiveLeftTab('trace')}
              >
                <span>Trace</span>
                <span className="tab-count">{visibleIndices.length}</span>
              </button>

              <button
                type="button"
                className={`pane-tab ${activeLeftTab === 'callstack' ? 'pane-tab-active' : ''}`}
                onClick={() => setActiveLeftTab('callstack')}
              >
                <span>Call Stack</span>
                <span className="tab-count">{currentSnapshot?.callStack.length || 0}</span>
              </button>
            </div>

            <div className="pane-tab-content">
              {activeLeftTab === 'input' && (
                <StdinInputPanel stdin={stdin} onChangeStdin={setStdin} onApply={executeCode} />
              )}
              {activeLeftTab === 'terminal' && (
                <TerminalConsole stdout={currentStepStdout} onClear={() => setStdout('')} />
              )}
              {activeLeftTab === 'trace' && (
                <TraceLogPanel
                  trace={trace}
                  visibleIndices={visibleIndices}
                  currentStepIndex={currentStepIndex}
                  onSelectStep={(idx) => {
                    setIsPlaying(false);
                    setCurrentStepIndex(idx);
                  }}
                />
              )}
              {activeLeftTab === 'callstack' && (
                <CallStackPanel callStack={currentSnapshot?.callStack || []} />
              )}
            </div>
          </div>
        </div>

        {/* Splitter */}
        <div
          className={`pane-divider ${isDraggingDivider ? 'pane-divider-active' : ''}`}
          onMouseDown={() => setIsDraggingDivider(true)}
          title="Drag to resize panes"
        />

        {/* Right Pane: Debugger State (Pinned Variables + Containers / Recursion Tree) */}
        <div className="right-pane">
          <div className="right-topbar">
            <div className="step-banner-inline">
              {currentSnapshot ? (
                <>
                  <span className={`step-tag step-tag-${currentStepKind}`}>
                    L{currentSnapshot.line}
                  </span>
                  <span className="step-banner-desc" title={currentSnapshot.explanation}>
                    {currentSnapshot.explanation}
                  </span>
                </>
              ) : (
                <span className="panel-caption">Execution State</span>
              )}
            </div>

            {hasRecursion && (
              <div className="segmented" role="tablist">
                <button
                  type="button"
                  className={`segmented-btn ${
                    activeCanvasView === 'structures' ? 'segmented-btn-active' : ''
                  }`}
                  onClick={() => setActiveCanvasView('structures')}
                >
                  <LayoutGrid size={12} />
                  <span>Memory</span>
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${
                    activeCanvasView === 'recursion' ? 'segmented-btn-active' : ''
                  }`}
                  onClick={() => setActiveCanvasView('recursion')}
                >
                  <GitFork size={12} />
                  <span>Recursion Tree</span>
                </button>
              </div>
            )}
          </div>

          {activeCanvasView === 'recursion' && hasRecursion ? (
            <CanvasViewport>
              <div style={{ padding: '20px' }}>
                <RecursionDAGView tree={currentSnapshot?.recursionTree || null} />
              </div>
            </CanvasViewport>
          ) : (
            <div className="right-content-scroll">
              <VariablesInspector
                trace={trace}
                currentStepIndex={currentStepIndex}
                onSelectStep={(idx) => {
                  setIsPlaying(false);
                  setCurrentStepIndex(idx);
                }}
              />
              <DataStructureCanvas snapshot={currentSnapshot || undefined} />
            </div>
          )}
        </div>
      </div>

      <Controls
        visibleIndices={visibleIndices}
        trace={trace}
        currentStepIndex={currentStepIndex}
        onSelectStep={setCurrentStepIndex}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        playbackSpeed={playbackSpeed}
        onChangeSpeed={setPlaybackSpeed}
        granularity={granularity}
        onChangeGranularity={setGranularity}
      />

      <GuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        onLoadSnippet={handleLoadGuideSnippet}
      />
    </div>
  );
}

export default App;
