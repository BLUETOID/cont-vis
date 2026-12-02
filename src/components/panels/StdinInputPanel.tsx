/**
 * Standard Input (stdin) Panel for cin >> and getline()
 */

import React from 'react';
import { CornerDownLeft } from 'lucide-react';

interface StdinInputPanelProps {
  stdin: string;
  onChangeStdin: (val: string) => void;
  onApply: () => void;
}

export const StdinInputPanel: React.FC<StdinInputPanelProps> = ({
  stdin,
  onChangeStdin,
  onApply,
}) => {
  return (
    <div className="panel-inner">
      <div className="panel-toolbar">
        <span className="panel-caption">
          Tokens read sequentially by <span className="inline-mono">cin &gt;&gt;</span> /{' '}
          <span className="inline-mono">getline()</span>
        </span>
        <button
          type="button"
          className="btn btn-primary"
          style={{ height: '24px', fontSize: '11px', padding: '0 9px' }}
          onClick={onApply}
          title="Apply stdin and re-run code"
        >
          <CornerDownLeft size={11} />
          <span>Apply &amp; Run</span>
        </button>
      </div>

      <textarea
        className="stdin-textarea"
        value={stdin}
        onChange={(e) => onChangeStdin(e.target.value)}
        placeholder="Enter space or newline-separated input values..."
      />
    </div>
  );
};
