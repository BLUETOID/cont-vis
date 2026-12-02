/**
 * Step-Synchronized Standard Output (stdout) Console
 */

import React, { useRef, useEffect } from 'react';
import { Trash2 } from 'lucide-react';

interface TerminalConsoleProps {
  stdout: string;
  onClear?: () => void;
}

export const TerminalConsole: React.FC<TerminalConsoleProps> = ({ stdout, onClear }) => {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [stdout]);

  return (
    <div className="panel-inner">
      <div className="panel-toolbar">
        <span className="panel-caption">Step-synchronized stdout (cout)</span>
        {onClear && (
          <button
            type="button"
            className="btn"
            style={{ height: '22px', padding: '0 7px', fontSize: '11px' }}
            onClick={onClear}
            title="Clear output"
          >
            <Trash2 size={11} />
            <span>Clear</span>
          </button>
        )}
      </div>

      <div className="stdout-box">
        {stdout ? (
          stdout
        ) : (
          <span className="empty-muted">No output printed up to this step.</span>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
};
