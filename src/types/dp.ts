/**
 * Dynamic Programming State & Visualization Type Definitions
 */

import type {
  ArrayVisualState,
  MapVisualState,
  MatrixVisualState,
  PointerVisualState,
  QueueVisualState,
  ScalarVariables,
  SetVisualState,
  StackVisualState,
  StepKind,
  Tensor3DVisualState,
  VariableWatchEntry,
} from './visualizer';

export interface DPPosition {
  row: number;
  col: number;
  label?: string;
}

export interface DPActiveCell {
  row: number;
  col: number;
  prevVal?: number | string | null;
  newVal: number | string;
  isBaseCase?: boolean;
}

export interface DPTableState {
  name: string;
  dimensions: 1 | 2;
  rows: number;
  cols: number;
  rowLabels: string[];
  colLabels: string[];
  rowHeaderTitle?: string;
  colHeaderTitle?: string;
  values: (number | string | null)[][];
  activeCell: DPActiveCell | null;
  readDependencies: DPPosition[];
  backtrackPath: DPPosition[];
}

export interface RecursionNode {
  id: string;
  name: string;
  args: Record<string, any>;
  returnValue?: any;
  status: 'active' | 'returning' | 'memo_hit' | 'done';
  cachedFromId?: string;
  parentId?: string;
  childIds: string[];
  depth: number;
  x?: number;
  y?: number;
  width?: number;
}

export interface RecursionTreeState {
  nodes: Record<string, RecursionNode>;
  rootId?: string;
  activeNodeId?: string;
}

export interface LiveFormula {
  template: string;
  substituted: string;
  decision?: string;
  resultValue?: number | string;
}

export interface BacktrackStep {
  currentCell: DPPosition;
  decisionExplanation: string;
  solutionItems: string[];
  runningMetric?: string | number;
}

export interface CallStackFrame {
  name: string;
  args: Record<string, any>;
  locals: Record<string, any>;
  line: number;
}

export type DPPhase = 'init' | 'compute' | 'memo_hit' | 'backtrack' | 'complete';

export interface DPTraceSnapshot {
  step: number;
  line: number;
  phase: DPPhase;
  stepKind?: StepKind;
  explanation: string;
  callStack: CallStackFrame[];
  dpTable: DPTableState | null;
  recursionTree: RecursionTreeState | null;
  formula: LiveFormula | null;
  backtrackStep: BacktrackStep | null;
  stdout: string;

  // Rich General-Purpose Visualizer components
  arrays?: Record<string, ArrayVisualState>;
  sets?: Record<string, SetVisualState>;
  matrices?: Record<string, MatrixVisualState>;
  tensors?: Record<string, Tensor3DVisualState>;
  stacks?: Record<string, StackVisualState>;
  queues?: Record<string, QueueVisualState>;
  maps?: Record<string, MapVisualState>;
  pointers?: Record<string, PointerVisualState>;
  scalars?: ScalarVariables;
  variables?: VariableWatchEntry[];
}

export interface DPExecutionResult {
  trace: DPTraceSnapshot[];
  stdout: string;
  finalAnswer?: number | string;
  error?: string;
  errorLine?: number;
}
