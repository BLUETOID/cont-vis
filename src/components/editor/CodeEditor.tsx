/**
 * Monaco Code Editor Integration with Theme Sync, Executing Line Highlight,
 * and Inline Error Banner with Jump-to-Line.
 */

import React, { useRef, useEffect } from 'react';
import Editor, { type OnMount } from '@monaco-editor/react';
import { AlertCircle, X } from 'lucide-react';

interface CodeEditorProps {
  code: string;
  onChangeCode: (newCode: string) => void;
  activeLine?: number;
  errorMessage?: string;
  errorLine?: number;
  onDismissError?: () => void;
  theme: 'dark' | 'light';
  onRun: () => void;
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  code,
  onChangeCode,
  activeLine,
  errorMessage,
  errorLine,
  onDismissError,
  theme,
  onRun,
}) => {
  const editorRef = useRef<any>(null);
  const decorationsRef = useRef<string[]>([]);
  const onRunRef = useRef(onRun);

  useEffect(() => {
    onRunRef.current = onRun;
  }, [onRun]);

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current();
    });
  };

  useEffect(() => {
    if (!editorRef.current) return;
    const editor = editorRef.current;

    if (activeLine && activeLine > 0) {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, [
        {
          range: {
            startLineNumber: activeLine,
            startColumn: 1,
            endLineNumber: activeLine,
            endColumn: 1,
          },
          options: {
            isWholeLine: true,
            className: 'monaco-executing-line',
            glyphMarginClassName: 'monaco-executing-glyph',
          },
        },
      ]);
      editor.revealLineInCenterIfOutsideViewport(activeLine);
    } else {
      decorationsRef.current = editor.deltaDecorations(decorationsRef.current, []);
    }
  }, [activeLine]);

  const jumpToErrorLine = () => {
    if (!editorRef.current || !errorLine) return;
    editorRef.current.revealLineInCenter(errorLine);
    editorRef.current.setPosition({ lineNumber: errorLine, column: 1 });
    editorRef.current.focus();
  };

  return (
    <div className="editor-container">
      <div className="pane-header">
        <div className="pane-header-title">
          <span>solution.cpp</span>
          {activeLine && activeLine > 0 && (
            <span className="line-indicator">Line {activeLine}</span>
          )}
        </div>
        <span className="panel-caption">C++17 · Client-Side VM</span>
      </div>

      {errorMessage && (
        <div className="error-banner" role="alert">
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
            <AlertCircle size={14} style={{ flexShrink: 0 }} />
            <span className="error-banner-text" title={errorMessage}>
              {errorMessage}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            {errorLine && (
              <button
                type="button"
                className="btn"
                style={{ height: '22px', fontSize: '11px', padding: '0 7px' }}
                onClick={jumpToErrorLine}
              >
                Go to L{errorLine}
              </button>
            )}
            {onDismissError && (
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss error"
                style={{ color: 'inherit', display: 'flex' }}
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      )}

      <div style={{ flex: 1, minHeight: 0, position: 'relative' }}>
        <Editor
          height="100%"
          defaultLanguage="cpp"
          language="cpp"
          value={code}
          onChange={(val) => onChangeCode(val || '')}
          theme={theme === 'dark' ? 'vs-dark' : 'vs'}
          onMount={handleEditorDidMount}
          options={{
            fontSize: 13,
            fontFamily: 'var(--font-mono)',
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 4,
            glyphMargin: true,
            lineNumbersMinChars: 3,
            padding: { top: 8, bottom: 8 },
            renderLineHighlight: 'none',
          }}
        />
      </div>
    </div>
  );
};
