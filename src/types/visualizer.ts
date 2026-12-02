/**
 * Pure Code Data Structure Visualizer Type Definitions
 * Supports 1D Arrays, 2D Matrices, Ordered Sets/Multisets, Stacks, Queues, Maps,
 * Iterators, Full Variable Watch with Change Diffs, and Recursion Trees.
 */

import type {
  CallStackFrame,
  DPTableState,
  RecursionTreeState,
  LiveFormula,
  BacktrackStep,
  DPPhase,
} from './dp';

export type StepKind =
  | 'decl'
  | 'assign'
  | 'branch'
  | 'loop_cond'
  | 'loop_update'
  | 'container'
  | 'io'
  | 'call'
  | 'return'
  | 'control'
  | 'complete';

export interface VariableWatchEntry {
  name: string;
  cppType: string;
  scopeName: string;
  kind: 'scalar' | 'iterator' | 'pair' | 'container' | 'struct';
  displayValue: string;
  prevDisplayValue?: string;
  status: 'created' | 'changed' | 'unchanged';
}

export interface IteratorPointerMarker {
  name: string;
  index: number;
  isEnd: boolean;
  isReverse?: boolean;
}

export interface ArrayVisualState {
  name: string;
  containerType?: string;
  values: any[];
  activeIndices: number[];
  readIndices: number[];
  iteratorPointers?: IteratorPointerMarker[];
}

export interface SetVisualState {
  name: string;
  kind: 'set' | 'multiset' | 'unordered_set';
  values: any[];
  activeIndex?: number;
  lastAction?: 'insert' | 'erase' | 'find' | 'idle';
  iteratorPointers: IteratorPointerMarker[];
}

export interface MatrixVisualState {
  name: string;
  containerType?: string;
  rows: number;
  cols: number;
  values: any[][];
  activeCell?: { r: number; c: number };
  readCells?: { r: number; c: number }[];
}

export interface Tensor3DCellPos {
  layer: number;
  r: number;
  c: number;
}

export interface Tensor3DVisualState {
  name: string;
  containerType?: string;
  layers: number;
  rows: number;
  cols: number;
  values: any[][][];
  activeCell?: Tensor3DCellPos;
  readCells?: Tensor3DCellPos[];
}

export interface StackVisualState {
  name: string;
  containerType?: string;
  items: any[];
  topIndex: number;
  lastAction?: 'push' | 'pop' | 'top' | 'idle';
}

export interface QueueVisualState {
  name: string;
  containerType?: string;
  items: any[];
  lastAction?: 'push' | 'pop' | 'front' | 'top' | 'idle';
}

export interface MapVisualState {
  name: string;
  containerType?: string;
  entries: [any, any][];
  activeKey?: any;
  iteratorPointers?: IteratorPointerMarker[];
}

export interface PointerVisualState {
  name: string;
  value: number;
  targetDataStructure?: string;
}

export type ScalarVariables = Record<string, string | number | boolean>;

export interface ExecutionSnapshot {
  step: number;
  line: number;
  phase: DPPhase;
  stepKind: StepKind;
  explanation: string;
  callStack: CallStackFrame[];
  dpTable: DPTableState | null;
  recursionTree: RecursionTreeState | null;
  formula: LiveFormula | null;
  backtrackStep: BacktrackStep | null;
  stdout: string;

  // Visualizer Components
  arrays: Record<string, ArrayVisualState>;
  sets: Record<string, SetVisualState>;
  matrices: Record<string, MatrixVisualState>;
  tensors: Record<string, Tensor3DVisualState>;
  stacks: Record<string, StackVisualState>;
  queues: Record<string, QueueVisualState>;
  maps: Record<string, MapVisualState>;
  pointers: Record<string, PointerVisualState>;
  scalars: ScalarVariables;
  variables: VariableWatchEntry[];
}

export interface ExecutionResult {
  trace: ExecutionSnapshot[];
  stdout: string;
  finalAnswer?: any;
  error?: string;
  errorLine?: number;
}
