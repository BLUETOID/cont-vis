/**
 * Utilitarian Top Navigation Bar
 */

import React from 'react';
import { BookOpen, Moon, Play, RotateCcw, Sun } from 'lucide-react';
import { CODE_TEMPLATES } from '../../presets/templates';

interface HeaderProps {
  currentTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
  onRunCode: () => void;
  onReset: () => void;
  onOpenGuide: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  isExecuting?: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTemplateId,
  onSelectTemplate,
  onRunCode,
  onReset,
  onOpenGuide,
  theme,
  onToggleTheme,
  isExecuting,
}) => {
  return (
    <header className="app-header">
      <div className="header-left">
        <div className="brand-mark" title="C++ Data Structure & DP Debugger">
          <span>dp-vis</span>
          <span className="brand-mark-tag">C++</span>
        </div>

        <div className="template-picker">
          <label htmlFor="template-select" className="template-label">
            Preset
          </label>
          <select
            id="template-select"
            className="select-input"
            value={currentTemplateId}
            onChange={(e) => onSelectTemplate(e.target.value)}
          >
            {CODE_TEMPLATES.map((tmpl) => (
              <option key={tmpl.id} value={tmpl.id}>
                {tmpl.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="header-right">
        <button
          type="button"
          className="btn btn-primary"
          onClick={onRunCode}
          disabled={isExecuting}
          title="Run and trace C++ code (Ctrl + Enter)"
        >
          <Play size={12} fill="currentColor" />
          <span>Run</span>
          <span className="kbd-hint">Ctrl+↵</span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={onReset}
          title="Jump back to step 1 (Home)"
        >
          <RotateCcw size={13} />
          <span>Reset</span>
        </button>

        <button
          type="button"
          className="btn"
          onClick={onOpenGuide}
          title="Open C++ & Visualizer Guide (?)"
        >
          <BookOpen size={13} />
          <span>Guide</span>
          <span className="kbd-hint">?</span>
        </button>

        <button
          type="button"
          className="btn btn-icon"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle color theme"
        >
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </button>
      </div>
    </header>
  );
};
