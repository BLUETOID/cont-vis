/**
 * Virtual Machine Evaluator with Full Step Tracing, Unified STL Iterators,
 * Lexical Scoping, Pass-by-Reference Bindings, and Variable Change Tracking.
 */

import type {
  BaseASTNode,
  ProgramNode,
  FunctionDeclNode,
  StructDeclNode,
  VariableDeclNode,
  IfStatementNode,
  SwitchStatementNode,
  WhileStatementNode,
  DoWhileStatementNode,
  ForStatementNode,
  RangeForStatementNode,
  ReturnStatementNode,
  AssignmentStatementNode,
  CompoundAssignmentStatementNode,
  IndexAssignmentStatementNode,
  MemberAssignmentStatementNode,
  TieAssignmentStatementNode,
  ExpressionStatementNode,
  BlockStatementNode,
  BinaryExpressionNode,
  UnaryExpressionNode,
  UpdateExpressionNode,
  CallExpressionNode,
  MemberCallExpressionNode,
  MemberAccessExpressionNode,
  IndexAccessExpressionNode,
  ConditionalExpressionNode,
  TypeCastExpressionNode,
  SequenceExpressionNode,
  LambdaExpressionNode,
  IdentifierNode,
  LiteralNode,
  ArrayLiteralNode,
} from './ast';

import type {
  DPTraceSnapshot,
  DPTableState,
  RecursionNode,
  DPPosition,
  CallStackFrame,
  LiveFormula,
  DPPhase,
} from '../../types/dp';

import type {
  ArrayVisualState,
  IteratorPointerMarker,
  MapVisualState,
  MatrixVisualState,
  PointerVisualState,
  QueueVisualState,
  ScalarVariables,
  SetVisualState,
  StackVisualState,
  StepKind,
  Tensor3DCellPos,
  Tensor3DVisualState,
  VariableWatchEntry,
} from '../../types/visualizer';

import {
  CppDeque,
  CppIterator,
  CppMap,
  CppPriorityQueue,
  CppQueue,
  CppRef,
  CppSet,
  CppStack,
  compareValues,
  formatCompactValue,
  unwrapRef,
} from './containers';
import type { CppLambda } from './containers';

export {
  CppStack,
  CppQueue,
  CppMap,
  CppPriorityQueue,
  CppDeque,
  CppSet,
  CppIterator,
  CppRef,
};

class ReturnValue {
  public value: any;
  constructor(value: any) {
    this.value = value;
  }
}

class BreakSignal {}
class ContinueSignal {}

interface CinStreamState {
  readonly __isCin: true;
  ok: boolean;
}

function isCinStream(v: any): v is CinStreamState {
  return Boolean(v && typeof v === 'object' && v.__isCin === true);
}

function gcd(a: number, b: number): number {
  a = Math.abs(Math.trunc(a));
  b = Math.abs(Math.trunc(b));
  while (b) {
    const t = b;
    b = a % b;
    a = t;
  }
  return a;
}

function lcm(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return Math.abs(a * b) / gcd(a, b);
}

function popcount(x: number): number {
  let count = 0;
  let n = BigInt(Math.trunc(x));
  if (n < 0n) n = BigInt.asUintN(64, n);
  while (n > 0n) {
    if (n & 1n) count++;
    n >>= 1n;
  }
  return count;
}

function inferCppType(declaredType: string, val: any): string {
  const clean = declaredType.replace(/\b(const|constexpr|static|inline)\b/g, '').trim();
  if (clean && !clean.startsWith('auto')) return clean;

  const actual = unwrapRef(val);
  if (actual instanceof CppIterator) {
    return `${actual.containerName}::iterator`;
  }
  if (actual instanceof CppSet) return actual.kind;
  if (actual instanceof CppMap) return actual.isOrdered ? 'map' : 'unordered_map';
  if (actual instanceof CppStack) return 'stack';
  if (actual instanceof CppQueue) return 'queue';
  if (actual instanceof CppDeque) return 'deque';
  if (actual instanceof CppPriorityQueue) return actual.isMinHeap ? 'priority_queue (min)' : 'priority_queue (max)';
  if (typeof actual === 'boolean') return 'bool';
  if (typeof actual === 'number') return Number.isInteger(actual) ? 'int' : 'double';
  if (typeof actual === 'bigint') return 'long long';
  if (typeof actual === 'string') return actual.length === 1 ? 'char' : 'string';
  if (Array.isArray(actual)) {
    if (actual.length === 2 && !Array.isArray(actual[0])) return 'pair';
    if (actual.length > 0 && Array.isArray(actual[0])) return 'vector<vector>';
    return 'vector';
  }
  if (actual && typeof actual === 'object') {
    if (actual.__isLambda) return 'lambda';
    if (actual.__structName) return actual.__structName;
  }
  return clean || 'auto';
}

function classifyWatchKind(val: any, cppType: string): VariableWatchEntry['kind'] {
  const actual = unwrapRef(val);
  if (actual instanceof CppIterator) return 'iterator';
  if (
    actual instanceof CppSet ||
    actual instanceof CppMap ||
    actual instanceof CppStack ||
    actual instanceof CppQueue ||
    actual instanceof CppDeque ||
    actual instanceof CppPriorityQueue
  ) {
    return 'container';
  }
  if (Array.isArray(actual)) {
    if (cppType.startsWith('pair')) return 'pair';
    return 'container';
  }
  if (actual && typeof actual === 'object' && actual.__structName) {
    return 'struct';
  }
  return 'scalar';
}

function isCharNumeric(v: any): boolean {
  return typeof v === 'string' && v.length === 1;
}

function toNumericOperand(v: any): number | bigint {
  if (typeof v === 'bigint') return v;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (isCharNumeric(v)) return v.charCodeAt(0);
  return Number(v);
}

interface ScopeEntry {
  value: any;
  cppType: string;
  scopeName: string;
}

export class Scope {
  public values: Map<string, any> = new Map();
  public types: Map<string, string> = new Map();
  public parent?: Scope;
  public name: string;

  constructor(parent?: Scope, name: string = 'block') {
    this.parent = parent;
    this.name = name;
  }

  public has(name: string): boolean {
    if (this.values.has(name)) return true;
    return this.parent ? this.parent.has(name) : false;
  }

  public getRaw(name: string): any {
    if (this.values.has(name)) return this.values.get(name);
    return this.parent ? this.parent.getRaw(name) : undefined;
  }

  public get(name: string): any {
    if (name === 'endl') return '\n';
    if (name === 'cout') return 'cout';
    if (name === 'cin') return { __isCin: true, ok: true } as CinStreamState;
    if (name === 'npos') return -1;
    if (this.values.has(name)) return unwrapRef(this.values.get(name));
    return this.parent ? this.parent.get(name) : undefined;
  }

  public set(name: string, val: any): void {
    if (this.values.has(name)) {
      const existing = this.values.get(name);
      if (existing instanceof CppRef) {
        existing.set(val);
        return;
      }
      this.values.set(name, val);
      return;
    }
    if (this.parent && this.parent.has(name)) {
      this.parent.set(name, val);
      return;
    }
    this.values.set(name, val);
  }

  public declare(name: string, val: any, cppType: string = 'auto'): void {
    this.values.set(name, val);
    this.types.set(name, inferCppType(cppType, val));
  }

  public getAllEntries(): Map<string, ScopeEntry> {
    const map = new Map<string, ScopeEntry>();
    if (this.parent) {
      const parentEntries = this.parent.getAllEntries();
      for (const [k, v] of parentEntries.entries()) {
        map.set(k, v);
      }
    }
    for (const [k, v] of this.values.entries()) {
      const unwrapped = unwrapRef(v);
      const declaredType = this.types.get(k) || 'auto';
      map.set(k, {
        value: unwrapped,
        cppType: inferCppType(declaredType, unwrapped),
        scopeName: this.name,
      });
    }
    return map;
  }

  public getAllVariables(): Map<string, any> {
    const map = new Map<string, any>();
    for (const [k, entry] of this.getAllEntries().entries()) {
      map.set(k, entry.value);
    }
    return map;
  }

  public getLocalSummary(): Record<string, any> {
    const out: Record<string, any> = {};
    for (const [k, v] of this.values.entries()) {
      if (['cout', 'cin', 'endl'].includes(k)) continue;
      out[k] = formatCompactValue(unwrapRef(v));
    }
    return out;
  }
}

export interface EvaluatorOptions {
  rowLabels?: string[];
  colLabels?: string[];
  rowHeaderTitle?: string;
  colHeaderTitle?: string;
  formulaTemplate?: string;
  stdin?: string;
}

const POINTER_NAMES = new Set([
  'i',
  'j',
  'k',
  'p',
  'idx',
  'index',
  'left',
  'right',
  'mid',
  'low',
  'high',
  'l',
  'r',
  'top',
  'front',
  'start',
  'end',
  'cur',
  'curr',
]);

export class Evaluator {
  private program: ProgramNode;
  private functions: Map<string, FunctionDeclNode> = new Map();
  private structs: Map<string, StructDeclNode> = new Map();
  private globalScope: Scope = new Scope(undefined, 'global');
  private activeScope?: Scope;
  private callStack: { frame: CallStackFrame; scope: Scope }[] = [];

  // DP State tracking
  private dpTableName: string = 'dp';
  private dpDimensions: 1 | 2 = 2;
  private dpTableValues: (number | string | null)[][] = [];
  private currentReadDependencies: DPPosition[] = [];
  private currentActiveTargetName?: string;
  private currentActiveCell3D?: { tableName: string; layer: number; r: number; c: number };
  private currentReadDeps3D: Map<string, Tensor3DCellPos[]> = new Map();
  private memoLookupHistory: Map<string, string> = new Map();

  // Recursion Tree tracking
  private recursionNodes: Record<string, RecursionNode> = {};
  private recursionIdCounter: number = 1;
  private currentRecursionNodeId?: string;

  // Stdin & Execution Trace
  private stdinTokens: string[] = [];
  private stdinLines: string[] = [];
  private stdinIndex: number = 0;
  private stdinLineIndex: number = 0;
  private trace: DPTraceSnapshot[] = [];
  private stdout: string = '';
  private stepCount: number = 0;
  private readonly MAX_STEPS: number = 40000;
  private prevVariableValues: Map<string, string> = new Map();

  // Display Options
  private rowLabels: string[] = [];
  private colLabels: string[] = [];
  private rowHeaderTitle?: string;
  private colHeaderTitle?: string;
  private formulaTemplate: string = '';

  constructor(program: ProgramNode, options: EvaluatorOptions = {}) {
    this.program = program;
    this.rowLabels = options.rowLabels || [];
    this.colLabels = options.colLabels || [];
    this.rowHeaderTitle = options.rowHeaderTitle;
    this.colHeaderTitle = options.colHeaderTitle;
    this.formulaTemplate = options.formulaTemplate || '';
    if (options.stdin !== undefined) {
      this.stdinLines = options.stdin.replace(/\r\n/g, '\n').split('\n');
      this.stdinTokens = options.stdin.trim().split(/\s+/).filter(Boolean);
    }
  }

  private readNextStdin(targetType?: string): { ok: boolean; value: any } {
    if (this.stdinIndex >= this.stdinTokens.length) {
      return { ok: false, value: 0 };
    }
    const token = this.stdinTokens[this.stdinIndex++];
    if (targetType && (targetType.startsWith('string') || targetType === 'char')) {
      return { ok: true, value: targetType === 'char' ? token[0] || '' : token };
    }
    const num = Number(token);
    return { ok: true, value: isNaN(num) ? token : num };
  }

  public run(): { trace: DPTraceSnapshot[]; stdout: string; finalAnswer?: any; error?: string; errorLine?: number } {
    try {
      this.activeScope = this.globalScope;

      // Step 1: Hoist functions and structs
      for (const node of this.program.body) {
        if (node.type === 'FunctionDeclaration') {
          const fn = node as FunctionDeclNode;
          this.functions.set(fn.name, fn);
        } else if (node.type === 'StructDeclaration') {
          const st = node as StructDeclNode;
          this.structs.set(st.name, st);
        }
      }

      // Step 2: Run global statements
      for (const node of this.program.body) {
        if (node.type !== 'FunctionDeclaration' && node.type !== 'StructDeclaration') {
          this.executeStatement(node, this.globalScope);
        }
      }

      // Step 3: Invoke main() or first declared function
      const mainFn = this.functions.get('main');
      let finalAnswer: any;

      if (mainFn) {
        finalAnswer = this.invokeFunction(mainFn, [], null, undefined, true);
      } else {
        const otherFns = Array.from(this.functions.values());
        if (otherFns.length > 0) {
          finalAnswer = this.invokeFunction(otherFns[0], [], null, undefined, true);
        }
      }

      return {
        trace: this.trace,
        stdout: this.stdout,
        finalAnswer,
      };
    } catch (e: any) {
      const msg = e.message || String(e);
      const lineMatch = msg.match(/line\s+(\d+)/i);
      return {
        trace: this.trace,
        stdout: this.stdout,
        error: msg,
        errorLine: lineMatch ? Number(lineMatch[1]) : undefined,
      };
    }
  }

  private recordStep(
    line: number,
    phase: DPPhase,
    explanation: string,
    activeCell: { row: number; col: number; prevVal?: any; newVal: any; isBaseCase?: boolean } | null = null,
    formula: LiveFormula | null = null,
    stepKind: StepKind = 'assign'
  ) {
    if (this.stepCount >= this.MAX_STEPS) {
      throw new Error(
        `Execution step limit exceeded (${this.MAX_STEPS} steps). Check for infinite loops or reduce input size.`
      );
    }

    const allEntries = this.activeScope
      ? this.activeScope.getAllEntries()
      : this.globalScope.getAllEntries();

    const arrays: Record<string, ArrayVisualState> = {};
    const sets: Record<string, SetVisualState> = {};
    const matrices: Record<string, MatrixVisualState> = {};
    const tensors: Record<string, Tensor3DVisualState> = {};
    const stacks: Record<string, StackVisualState> = {};
    const queues: Record<string, QueueVisualState> = {};
    const maps: Record<string, MapVisualState> = {};
    const pointers: Record<string, PointerVisualState> = {};
    const scalars: ScalarVariables = {};
    const variables: VariableWatchEntry[] = [];

    // First pass: collect active iterator pointers by container object identity
    const iteratorsByContainer = new Map<any, IteratorPointerMarker[]>();
    for (const [varName, entry] of allEntries.entries()) {
      if (entry.value instanceof CppIterator) {
        const it = entry.value;
        const list = iteratorsByContainer.get(it.container) || [];
        list.push({
          name: varName,
          index: it.isEnd() ? it.size() : it.getLogicalIndex(),
          isEnd: it.isEnd(),
          isReverse: it.isReverse,
        });
        iteratorsByContainer.set(it.container, list);
      }
    }

    const nextVarValues = new Map<string, string>();

    for (const [varName, entry] of allEntries.entries()) {
      const val = entry.value;
      if (['cout', 'cin', 'endl', 'npos'].includes(varName) || val === undefined) continue;
      if (val && typeof val === 'object' && val.__isLambda) continue;

      const displayValue = formatCompactValue(val);
      const diffKey = `${entry.scopeName}::${varName}`;
      const prevVal = this.prevVariableValues.get(diffKey);
      const status: VariableWatchEntry['status'] =
        prevVal === undefined ? 'created' : prevVal !== displayValue ? 'changed' : 'unchanged';

      nextVarValues.set(diffKey, displayValue);

      variables.push({
        name: varName,
        cppType: entry.cppType,
        scopeName: entry.scopeName,
        kind: classifyWatchKind(val, entry.cppType),
        displayValue,
        prevDisplayValue: status === 'changed' ? prevVal : undefined,
        status,
      });

      if (val instanceof CppPriorityQueue) {
        queues[varName] = {
          name: varName,
          containerType: val.isMinHeap ? 'priority_queue (min)' : 'priority_queue (max)',
          items: [...val.items],
          lastAction: val.lastAction,
        };
      } else if (val instanceof CppStack) {
        stacks[varName] = {
          name: varName,
          containerType: entry.cppType.startsWith('stack') ? entry.cppType : 'stack',
          items: [...val.items],
          topIndex: val.items.length - 1,
          lastAction: val.lastAction,
        };
      } else if (val instanceof CppDeque) {
        queues[varName] = {
          name: varName,
          containerType: entry.cppType.startsWith('deque') ? entry.cppType : 'deque',
          items: [...val.items],
          lastAction: (val.lastAction.includes('front') ? 'front' : 'push') as any,
        };
      } else if (val instanceof CppQueue) {
        queues[varName] = {
          name: varName,
          containerType: entry.cppType.startsWith('queue') ? entry.cppType : 'queue',
          items: [...val.items],
          lastAction: val.lastAction,
        };
      } else if (val instanceof CppSet) {
        sets[varName] = {
          name: varName,
          kind: val.kind,
          values: val.toArray(),
          activeIndex: val.lastActiveIndex,
          lastAction: val.lastAction,
          iteratorPointers: iteratorsByContainer.get(val) || [],
        };
      } else if (val instanceof CppMap) {
        maps[varName] = {
          name: varName,
          containerType: val.isOrdered ? 'map' : 'unordered_map',
          entries: val.entries(),
          activeKey: val.activeKey,
          iteratorPointers: iteratorsByContainer.get(val) || [],
        };
      } else if (Array.isArray(val)) {
        const isTarget = !this.currentActiveTargetName || this.currentActiveTargetName === varName;
        if (entry.cppType.startsWith('pair')) {
          // Pair variables stay in Variables Inspector without cluttering the array strip
          scalars[varName] = `{${val.map((x) => formatCompactValue(x)).join(', ')}}`;
        } else if (
          val.length > 0 &&
          Array.isArray(val[0]) &&
          val[0].length > 0 &&
          Array.isArray(val[0][0])
        ) {
          // 3D Tensor (e.g. vector<vector<vector<int>>>)
          const layers = val.length;
          const rows = val[0].length;
          const cols = val[0][0]?.length || 0;
          const active3D =
            this.currentActiveCell3D && this.currentActiveCell3D.tableName === varName
              ? {
                  layer: this.currentActiveCell3D.layer,
                  r: this.currentActiveCell3D.r,
                  c: this.currentActiveCell3D.c,
                }
              : undefined;
          const reads3D = this.currentReadDeps3D.get(varName);
          tensors[varName] = {
            name: varName,
            containerType: entry.cppType || 'vector<vector<vector>>',
            layers,
            rows,
            cols,
            values: val.map((layer) =>
              Array.isArray(layer)
                ? layer.map((row) => (Array.isArray(row) ? [...row] : [row]))
                : [[layer]]
            ),
            activeCell: active3D,
            readCells: reads3D ? reads3D.map((d) => ({ ...d })) : [],
          };
        } else if (val.length > 0 && Array.isArray(val[0])) {
          const rows = val.length;
          const cols = val[0]?.length || 0;
          matrices[varName] = {
            name: varName,
            containerType: entry.cppType || 'vector<vector>',
            rows,
            cols,
            values: val.map((row) => (Array.isArray(row) ? [...row] : [row])),
            activeCell: isTarget && activeCell ? { r: activeCell.row, c: activeCell.col } : undefined,
            readCells: isTarget ? this.currentReadDependencies.map((d) => ({ r: d.row, c: d.col })) : [],
          };
        } else {
          const actIdxs = isTarget && activeCell ? [activeCell.col] : [];
          const rdIdxs = isTarget ? this.currentReadDependencies.map((d) => d.col) : [];
          arrays[varName] = {
            name: varName,
            containerType: entry.cppType || 'vector',
            values: [...val],
            activeIndices: actIdxs,
            readIndices: rdIdxs,
            iteratorPointers: iteratorsByContainer.get(val) || [],
          };
        }
      } else if (typeof val === 'number') {
        scalars[varName] = val;
        if (POINTER_NAMES.has(varName.toLowerCase())) {
          pointers[varName] = {
            name: varName,
            value: val,
          };
        }
      } else if (typeof val === 'bigint') {
        scalars[varName] = val.toString();
      } else if (typeof val === 'string' || typeof val === 'boolean') {
        scalars[varName] = val;
      } else if (val instanceof CppIterator) {
        scalars[varName] = val.format();
      }
    }

    this.prevVariableValues = nextVarValues;

    // Ensure DP table is populated if present
    let dpTableState: DPTableState | null = null;
    if (this.dpTableValues.length > 0) {
      const rows = this.dpTableValues.length;
      const cols = rows > 0 ? (Array.isArray(this.dpTableValues[0]) ? this.dpTableValues[0].length : 1) : 0;

      const actualRowLabels = [...this.rowLabels];
      while (actualRowLabels.length < rows) {
        actualRowLabels.push(`i = ${actualRowLabels.length}`);
      }
      const actualColLabels = [...this.colLabels];
      while (actualColLabels.length < cols) {
        actualColLabels.push(`j = ${actualColLabels.length}`);
      }

      dpTableState = {
        name: this.dpTableName,
        dimensions: this.dpDimensions,
        rows,
        cols,
        rowLabels: actualRowLabels.slice(0, rows),
        colLabels: actualColLabels.slice(0, cols),
        rowHeaderTitle: this.rowHeaderTitle,
        colHeaderTitle: this.colHeaderTitle,
        values: this.dpTableValues.map((row) => (Array.isArray(row) ? [...row] : [row])),
        activeCell,
        readDependencies: [...this.currentReadDependencies],
        backtrackPath: [],
      };
    } else if (Object.keys(matrices).length > 0) {
      const firstMatrix = Object.values(matrices)[0];
      dpTableState = {
        name: firstMatrix.name,
        dimensions: 2,
        rows: firstMatrix.rows,
        cols: firstMatrix.cols,
        rowLabels: Array.from({ length: firstMatrix.rows }, (_, idx) => `i = ${idx}`),
        colLabels: Array.from({ length: firstMatrix.cols }, (_, idx) => `j = ${idx}`),
        values: firstMatrix.values,
        activeCell,
        readDependencies: [...this.currentReadDependencies],
        backtrackPath: [],
      };
    } else if (Object.keys(arrays).length > 0) {
      const firstArray = Object.values(arrays)[0];
      dpTableState = {
        name: firstArray.name,
        dimensions: 1,
        rows: 1,
        cols: firstArray.values.length,
        rowLabels: ['dp'],
        colLabels: Array.from({ length: firstArray.values.length }, (_, idx) => `${idx}`),
        values: [firstArray.values],
        activeCell,
        readDependencies: [...this.currentReadDependencies],
        backtrackPath: [],
      };
    }

    const snapshot: DPTraceSnapshot = {
      step: ++this.stepCount,
      line,
      phase,
      stepKind,
      explanation,
      callStack: this.cloneCallStack(),
      dpTable: dpTableState,
      recursionTree: {
        nodes: JSON.parse(JSON.stringify(this.recursionNodes)),
        activeNodeId: this.currentRecursionNodeId,
      },
      formula,
      backtrackStep: null,
      stdout: this.stdout,
      arrays,
      sets,
      matrices,
      tensors,
      stacks,
      queues,
      maps,
      pointers,
      scalars,
      variables,
    };

    this.currentActiveTargetName = undefined;
    this.currentActiveCell3D = undefined;
    this.trace.push(snapshot);
  }

  private cloneCallStack(): CallStackFrame[] {
    return this.callStack.map(({ frame, scope }) => ({
      name: frame.name,
      args: { ...frame.args },
      locals: scope.getLocalSummary(),
      line: frame.line,
    }));
  }

  private createStructInstance(structName: string, initValues?: any[]): Record<string, any> {
    const def = this.structs.get(structName);
    const obj: Record<string, any> = { __structName: structName };
    if (def) {
      def.members.forEach((m, idx) => {
        if (initValues && idx < initValues.length) {
          obj[m.name] = initValues[idx];
        } else if (m.defaultValue) {
          obj[m.name] = this.evaluateExpression(m.defaultValue, this.globalScope);
        } else {
          obj[m.name] = m.type.startsWith('string') ? '' : m.type.startsWith('bool') ? false : 0;
        }
      });
    }
    return obj;
  }

  private executeOrEvaluate(node: BaseASTNode, scope: Scope): any {
    const STATEMENT_TYPES = new Set([
      'AssignmentStatement',
      'CompoundAssignmentStatement',
      'IndexAssignmentStatement',
      'MemberAssignmentStatement',
      'VariableDeclaration',
      'ExpressionStatement',
      'IfStatement',
      'SwitchStatement',
      'WhileStatement',
      'DoWhileStatement',
      'ForStatement',
      'RangeForStatement',
      'ReturnStatement',
      'BreakStatement',
      'ContinueStatement',
    ]);

    if (node.type === 'SequenceExpression') {
      const seq = node as SequenceExpressionNode;
      let lastVal: any = null;
      for (const e of seq.expressions) {
        lastVal = this.executeOrEvaluate(e, scope);
      }
      return lastVal;
    }

    if (STATEMENT_TYPES.has(node.type)) {
      this.executeStatement(node, scope);
      return null;
    }

    return this.evaluateExpression(node, scope);
  }

  private executeStatement(stmt: BaseASTNode, scope: Scope): void {
    this.activeScope = scope;

    switch (stmt.type) {
      case 'EmptyStatement':
        break;

      case 'StructDeclaration': {
        const st = stmt as StructDeclNode;
        this.structs.set(st.name, st);
        break;
      }

      case 'BlockStatement': {
        const block = stmt as BlockStatementNode;
        const innerScope = new Scope(scope, scope.name);
        for (const s of block.body) {
          this.executeStatement(s, innerScope);
        }
        break;
      }

      case 'VariableDeclaration': {
        const decl = stmt as VariableDeclNode;
        const varType = decl.varType || '';

        if (decl.bindings && decl.bindings.length > 0) {
          const initVal = decl.initializer ? this.evaluateExpression(decl.initializer, scope) : null;
          if (Array.isArray(initVal)) {
            decl.bindings.forEach((bName, idx) => {
              scope.declare(bName, initVal[idx], 'auto');
            });
            this.recordStep(
              stmt.line,
              'init',
              `auto [${decl.bindings.join(', ')}] = ${formatCompactValue(initVal)}`,
              null,
              null,
              'decl'
            );
          }
          break;
        }

        for (const item of decl.declarations || [decl]) {
          let initVal: any = null;
          const cleanType = varType.replace(/\b(const|constexpr|static|inline)\b/g, '').trim();

          if (cleanType.startsWith('stack')) {
            initVal = new CppStack();
          } else if (cleanType.startsWith('priority_queue')) {
            initVal = new CppPriorityQueue(cleanType.includes('greater'));
          } else if (cleanType.startsWith('deque')) {
            initVal = new CppDeque();
            if (item.initializer) {
              const vals = this.evaluateExpression(item.initializer, scope);
              if (Array.isArray(vals)) vals.forEach((v) => initVal.push_back(v));
            }
          } else if (cleanType.startsWith('queue')) {
            initVal = new CppQueue();
          } else if (
            cleanType.startsWith('multiset') ||
            cleanType.startsWith('unordered_set') ||
            cleanType.startsWith('set')
          ) {
            const kind = cleanType.startsWith('multiset')
              ? 'multiset'
              : cleanType.startsWith('unordered_set')
                ? 'unordered_set'
                : 'set';
            initVal = new CppSet(kind, cleanType.includes('greater'));
            if (item.initializer) {
              const vals = this.evaluateExpression(item.initializer, scope);
              if (Array.isArray(vals)) vals.forEach((v) => initVal.insert(v, item.name));
            } else if (item.constructorArgs && item.constructorArgs.length === 2) {
              // e.g. multiset<int> s(v.begin(), v.end());
              const first = this.evaluateExpression(item.constructorArgs[0], scope);
              const last = this.evaluateExpression(item.constructorArgs[1], scope);
              if (first instanceof CppIterator && last instanceof CppIterator) {
                const it = first.clone();
                while (!it.equals(last) && !it.isEnd()) {
                  initVal.insert(it.deref(), item.name);
                  it.advance(1);
                }
              }
            }
          } else if (cleanType.startsWith('map') || cleanType.startsWith('unordered_map')) {
            initVal = new CppMap(cleanType.startsWith('map'), cleanType.includes('greater'));
            if (item.initializer) {
              const entries = this.evaluateExpression(item.initializer, scope);
              if (Array.isArray(entries)) {
                for (const pair of entries) {
                  if (Array.isArray(pair) && pair.length >= 2) {
                    initVal.set(pair[0], pair[1]);
                  }
                }
              }
            }
          } else if (this.structs.has(cleanType)) {
            const rawInit = item.initializer
              ? this.evaluateExpression(item.initializer, scope)
              : item.constructorArgs
                ? item.constructorArgs.map((a) => this.evaluateExpression(a, scope))
                : undefined;
            if (rawInit && typeof rawInit === 'object' && !Array.isArray(rawInit) && rawInit.__structName) {
              initVal = { ...rawInit };
            } else {
              initVal = this.createStructInstance(cleanType, Array.isArray(rawInit) ? rawInit : undefined);
            }
          } else if (cleanType.startsWith('pair')) {
            if (item.initializer) {
              initVal = this.evaluateExpression(item.initializer, scope);
            } else if (item.constructorArgs && item.constructorArgs.length >= 2) {
              initVal = [
                this.evaluateExpression(item.constructorArgs[0], scope),
                this.evaluateExpression(item.constructorArgs[1], scope),
              ];
            } else {
              initVal = [0, 0];
            }
          } else if (cleanType.startsWith('array<')) {
            const sizeMatch = cleanType.match(/,\s*(\d+)\s*>/);
            const arrSize = sizeMatch ? Number(sizeMatch[1]) : 0;
            if (item.initializer) {
              const vals = this.evaluateExpression(item.initializer, scope);
              initVal = Array.isArray(vals) ? [...vals] : [];
              while (initVal.length < arrSize) initVal.push(0);
            } else {
              initVal = Array.from({ length: arrSize }, () => 0);
            }
          } else if (item.initializer) {
            initVal = this.evaluateExpression(item.initializer, scope);
            if (initVal instanceof CppIterator) {
              initVal = initVal.clone();
            } else if (cleanType.startsWith('vector<') && Array.isArray(initVal)) {
              const innerType = cleanType.slice(7, -1).trim();
              if (this.structs.has(innerType)) {
                initVal = initVal.map((el: any) =>
                  Array.isArray(el) ? this.createStructInstance(innerType, el) : el
                );
              }
            } else if (item.dimSizes && item.dimSizes.length > 0 && Array.isArray(initVal)) {
              const dim1 = Number(this.evaluateExpression(item.dimSizes[0], scope));
              while (initVal.length < dim1) {
                initVal.push(0);
              }
            }
          } else if (item.constructorArgs && item.constructorArgs.length > 0) {
            if (cleanType.startsWith('vector')) {
              const arg0 = this.evaluateExpression(item.constructorArgs[0], scope);
              if (arg0 instanceof CppIterator && item.constructorArgs.length === 2) {
                const last = this.evaluateExpression(item.constructorArgs[1], scope);
                initVal = [];
                if (last instanceof CppIterator) {
                  const it = arg0.clone();
                  while (!it.equals(last) && !it.isEnd()) {
                    initVal.push(it.deref());
                    it.advance(1);
                  }
                }
              } else {
                const size = Number(arg0);
                const defaultElem =
                  item.constructorArgs.length > 1
                    ? this.evaluateExpression(item.constructorArgs[1], scope)
                    : 0;
                if (Array.isArray(defaultElem)) {
                  initVal = Array.from({ length: size }, () => JSON.parse(JSON.stringify(defaultElem)));
                } else {
                  initVal = Array.from({ length: size }, () => defaultElem);
                }
              }
            } else if (cleanType.startsWith('string')) {
              if (item.constructorArgs.length >= 2) {
                const count = Number(this.evaluateExpression(item.constructorArgs[0], scope));
                const ch = String(this.evaluateExpression(item.constructorArgs[1], scope));
                initVal = ch.repeat(count);
              } else {
                initVal = String(this.evaluateExpression(item.constructorArgs[0], scope));
              }
            } else {
              const rawVal = this.evaluateExpression(item.constructorArgs[0], scope);
              if (cleanType.startsWith('bool')) {
                initVal = Boolean(rawVal);
              } else if (cleanType.startsWith('double') || cleanType.startsWith('float')) {
                initVal = Number(rawVal);
              } else {
                initVal = Math.trunc(Number(rawVal));
              }
            }
          } else if (item.dimSizes && item.dimSizes.length > 0) {
            const dims = item.dimSizes.map((dExpr) => Number(this.evaluateExpression(dExpr, scope)));
            const buildZeroND = (dIdx: number): any => {
              const len = dims[dIdx];
              if (dIdx === dims.length - 1) return Array.from({ length: len }, () => 0);
              return Array.from({ length: len }, () => buildZeroND(dIdx + 1));
            };
            initVal = buildZeroND(0);
          } else if (item.isArray || cleanType.startsWith('vector')) {
            initVal = [];
          } else {
            if (cleanType.startsWith('bool')) initVal = false;
            else if (cleanType.startsWith('string')) initVal = '';
            else if (cleanType.startsWith('char')) initVal = '\0';
            else initVal = 0;
          }

          scope.declare(item.name, initVal, cleanType || varType);

          const isDpName = ['dp', 'memo', 'table', 'opt'].includes(item.name.toLowerCase());
          const is3DArray =
            Array.isArray(initVal) &&
            initVal.length > 0 &&
            Array.isArray(initVal[0]) &&
            initVal[0].length > 0 &&
            Array.isArray(initVal[0][0]);
          if (isDpName && Array.isArray(initVal) && !is3DArray) {
            this.dpTableName = item.name;
            if (initVal.length > 0 && Array.isArray(initVal[0])) {
              this.dpDimensions = 2;
              this.dpTableValues = initVal.map((row) => [...row]);
            } else {
              this.dpDimensions = 1;
              this.dpTableValues = [initVal.map((v) => v)];
            }
          }

          this.recordStep(
            stmt.line,
            'init',
            `${inferCppType(cleanType, initVal)} ${item.name} = ${formatCompactValue(initVal)}`,
            null,
            null,
            'decl'
          );
        }
        break;
      }

      case 'AssignmentStatement': {
        const assign = stmt as AssignmentStatementNode;
        const prevVal = scope.get(assign.target);
        let val = this.evaluateExpression(assign.value, scope);
        if (val instanceof CppIterator) val = val.clone();
        scope.set(assign.target, val);

        const isDpName = ['dp', 'memo', 'table', 'opt'].includes(assign.target.toLowerCase());
        if (isDpName && Array.isArray(val)) {
          this.dpTableName = assign.target;
          if (val.length > 0 && Array.isArray(val[0])) {
            this.dpDimensions = 2;
            this.dpTableValues = val.map((row) => [...row]);
          } else {
            this.dpDimensions = 1;
            this.dpTableValues = [val.map((v) => v)];
          }
        }

        this.recordStep(
          stmt.line,
          'compute',
          `${assign.target} = ${formatCompactValue(val)}${prevVal !== undefined ? ` (was ${formatCompactValue(prevVal)})` : ''}`,
          null,
          null,
          'assign'
        );
        break;
      }

      case 'CompoundAssignmentStatement': {
        const compound = stmt as CompoundAssignmentStatementNode;
        const rightVal = this.evaluateExpression(compound.value, scope);
        const binOp = compound.operator.replace(/=$/, '');

        if (compound.target.type === 'Identifier') {
          const varName = (compound.target as IdentifierNode).name;
          const currentVal = scope.get(varName);
          const newVal =
            compound.operator === '=' ? rightVal : this.applyBinaryOp(binOp, currentVal, rightVal);
          scope.set(varName, newVal);

          this.recordStep(
            stmt.line,
            'compute',
            `${varName} ${compound.operator} ${formatCompactValue(rightVal)} (${formatCompactValue(currentVal)} -> ${formatCompactValue(newVal)})`,
            null,
            null,
            'assign'
          );
        } else if (compound.target.type === 'UnaryExpression' && (compound.target as UnaryExpressionNode).operator === '*') {
          const iterObj = this.evaluateExpression((compound.target as UnaryExpressionNode).argument, scope);
          if (iterObj instanceof CppIterator) {
            const cur = iterObj.deref();
            const nextVal = compound.operator === '=' ? rightVal : this.applyBinaryOp(binOp, cur, rightVal);
            iterObj.setDeref(nextVal);
            this.recordStep(
              stmt.line,
              'compute',
              `*${iterObj.containerName}[${iterObj.getLogicalIndex()}] ${compound.operator} ${formatCompactValue(rightVal)} -> ${formatCompactValue(nextVal)}`,
              null,
              null,
              'assign'
            );
          }
        } else if (compound.target.type === 'MemberAccessExpression') {
          const mem = compound.target as MemberAccessExpressionNode;
          const rawObj = this.evaluateExpression(mem.object, scope);
          const obj = rawObj instanceof CppIterator ? rawObj.deref() : rawObj;
          const objName = this.extractIdentifierName(mem.object) || 'obj';
          if (Array.isArray(obj) && (mem.property === 'first' || mem.property === 'second')) {
            const idx = mem.property === 'first' ? 0 : 1;
            const currentVal = obj[idx];
            const newVal = this.applyBinaryOp(binOp, currentVal, rightVal);
            obj[idx] = newVal;
            this.recordStep(
              stmt.line,
              'compute',
              `${objName}.${mem.property} ${compound.operator} ${rightVal} -> ${newVal}`,
              null,
              null,
              'assign'
            );
          } else if (obj && typeof obj === 'object') {
            const currentVal = obj[mem.property];
            const newVal = this.applyBinaryOp(binOp, currentVal, rightVal);
            obj[mem.property] = newVal;
            this.recordStep(
              stmt.line,
              'compute',
              `${objName}.${mem.property} ${compound.operator} ${rightVal} -> ${newVal}`,
              null,
              null,
              'assign'
            );
          }
        } else if (compound.target.type === 'IndexAccessExpression') {
          const indices: BaseASTNode[] = [];
          let curr: BaseASTNode = compound.target;
          while (curr.type === 'IndexAccessExpression') {
            const idxAccess = curr as IndexAccessExpressionNode;
            indices.unshift(idxAccess.index);
            curr = idxAccess.array;
          }
          const arrayTarget = this.evaluateExpression(curr, scope);
          const arrayName = curr.type === 'Identifier' ? (curr as IdentifierNode).name : 'arr';

          if (arrayTarget instanceof CppMap) {
            const key = this.evaluateExpression(indices[0], scope);
            const curVal = arrayTarget.get(key);
            const newVal = this.applyBinaryOp(binOp, curVal, rightVal);
            arrayTarget.set(key, newVal);
            this.recordStep(
              stmt.line,
              'compute',
              `${arrayName}[${formatCompactValue(key)}] ${compound.operator} ${rightVal} -> ${newVal}`,
              null,
              null,
              'assign'
            );
            break;
          }

          const evaluatedIndices = indices.map((idxExpr) =>
            Number(this.evaluateExpression(idxExpr, scope))
          );

          if (evaluatedIndices.length === 1) {
            const idx = evaluatedIndices[0];
            const currentVal = arrayTarget[idx];
            const newVal = this.applyBinaryOp(binOp, currentVal, rightVal);
            arrayTarget[idx] = newVal;
            this.currentActiveTargetName = arrayName;
            this.recordStep(
              stmt.line,
              'compute',
              `${arrayName}[${idx}] ${compound.operator} ${rightVal} -> ${newVal}`,
              { row: 0, col: idx, prevVal: currentVal, newVal },
              null,
              'assign'
            );
          } else if (evaluatedIndices.length === 2) {
            const [row, col] = evaluatedIndices;
            if (!arrayTarget[row]) arrayTarget[row] = [];
            const currentVal = arrayTarget[row][col];
            const newVal = this.applyBinaryOp(binOp, currentVal, rightVal);
            arrayTarget[row][col] = newVal;
            this.currentActiveTargetName = arrayName;
            this.recordStep(
              stmt.line,
              'compute',
              `${arrayName}[${row}][${col}] ${compound.operator} ${rightVal} -> ${newVal}`,
              { row, col, prevVal: currentVal, newVal },
              null,
              'assign'
            );
          } else if (evaluatedIndices.length >= 3) {
            let container = arrayTarget;
            for (let d = 0; d < evaluatedIndices.length - 1; d++) {
              const i = evaluatedIndices[d];
              if (!container[i]) container[i] = [];
              container = container[i];
            }
            const lastIdx = evaluatedIndices[evaluatedIndices.length - 1];
            const currentVal = container[lastIdx];
            const newVal = this.applyBinaryOp(binOp, currentVal, rightVal);
            container[lastIdx] = newVal;
            const idxStr = evaluatedIndices.map((i) => `[${i}]`).join('');
            this.currentActiveTargetName = arrayName;
            if (evaluatedIndices.length === 3) {
              this.currentActiveCell3D = {
                tableName: arrayName,
                layer: evaluatedIndices[0],
                r: evaluatedIndices[1],
                c: evaluatedIndices[2],
              };
            }
            this.recordStep(
              stmt.line,
              'compute',
              `${arrayName}${idxStr} ${compound.operator} ${rightVal} -> ${newVal}`,
              null,
              null,
              'assign'
            );
            this.currentReadDeps3D.delete(arrayName);
          }
        }
        break;
      }

      case 'IndexAssignmentStatement': {
        const idxStmt = stmt as IndexAssignmentStatementNode;
        const arrayTarget = this.evaluateExpression(idxStmt.array, scope);
        const arrayName = idxStmt.array.type === 'Identifier' ? (idxStmt.array as IdentifierNode).name : 'arr';

        this.currentReadDependencies = [];
        const rightVal = this.evaluateExpression(idxStmt.value, scope);

        if (arrayTarget instanceof CppMap) {
          const key = this.evaluateExpression(idxStmt.indices[0], scope);
          const prevVal = arrayTarget.get(key);
          const finalVal =
            idxStmt.operator && idxStmt.operator !== '='
              ? this.applyBinaryOp(idxStmt.operator.replace('=', ''), prevVal, rightVal)
              : rightVal;
          arrayTarget.set(key, finalVal);
          this.recordStep(
            stmt.line,
            'compute',
            `${arrayName}[${formatCompactValue(key)}] = ${formatCompactValue(finalVal)}`,
            null,
            null,
            'assign'
          );
          return;
        }

        // Mutable string character assignment: s[i] = 'x'
        if (typeof arrayTarget === 'string' && idxStmt.array.type === 'Identifier') {
          const idx = Number(this.evaluateExpression(idxStmt.indices[0], scope));
          const ch = typeof rightVal === 'number' ? String.fromCharCode(rightVal) : String(rightVal)[0] || '';
          const updated = arrayTarget.slice(0, idx) + ch + arrayTarget.slice(idx + 1);
          scope.set(arrayName, updated);
          this.recordStep(
            stmt.line,
            'compute',
            `${arrayName}[${idx}] = '${ch}' -> "${updated}"`,
            null,
            null,
            'assign'
          );
          return;
        }

        const evaluatedIndices = idxStmt.indices.map((idxExpr) =>
          Number(this.evaluateExpression(idxExpr, scope))
        );

        const targetContainer = arrayTarget instanceof CppDeque ? arrayTarget.items : arrayTarget;

        if (evaluatedIndices.length === 1) {
          const idx = evaluatedIndices[0];
          const prevVal = targetContainer[idx];
          const finalVal =
            idxStmt.operator && idxStmt.operator !== '='
              ? this.applyBinaryOp(idxStmt.operator.replace('=', ''), prevVal, rightVal)
              : rightVal;

          targetContainer[idx] = finalVal;

          if (this.isMatchingDpTable(arrayName)) {
            if (this.dpDimensions === 1) {
              if (!this.dpTableValues[0]) this.dpTableValues[0] = [];
              this.dpTableValues[0][idx] = finalVal;
            } else {
              if (!this.dpTableValues[idx]) this.dpTableValues[idx] = [];
              this.dpTableValues[idx][0] = finalVal;
            }
          }

          const formulaObj = this.generateLiveFormula(
            arrayName,
            [idx],
            finalVal,
            this.currentReadDependencies
          );

          this.currentActiveTargetName = arrayName;
          this.recordStep(
            stmt.line,
            'compute',
            `${arrayName}[${idx}] = ${formatCompactValue(finalVal)}`,
            { row: this.dpDimensions === 1 ? 0 : idx, col: this.dpDimensions === 1 ? idx : 0, prevVal, newVal: finalVal },
            formulaObj,
            'assign'
          );
        } else if (evaluatedIndices.length === 2) {
          const [row, col] = evaluatedIndices;
          if (!targetContainer[row]) targetContainer[row] = [];
          const prevVal = targetContainer[row][col];
          const finalVal =
            idxStmt.operator && idxStmt.operator !== '='
              ? this.applyBinaryOp(idxStmt.operator.replace('=', ''), prevVal, rightVal)
              : rightVal;

          targetContainer[row][col] = finalVal;

          if (this.isMatchingDpTable(arrayName)) {
            if (!this.dpTableValues[row]) this.dpTableValues[row] = [];
            this.dpTableValues[row][col] = finalVal;
          }

          const formulaObj = this.generateLiveFormula(
            arrayName,
            [row, col],
            finalVal,
            this.currentReadDependencies
          );

          this.currentActiveTargetName = arrayName;
          this.recordStep(
            stmt.line,
            'compute',
            `${arrayName}[${row}][${col}] = ${formatCompactValue(finalVal)}`,
            { row, col, prevVal, newVal: finalVal },
            formulaObj,
            'assign'
          );
        } else if (evaluatedIndices.length >= 3) {
          let container = targetContainer;
          for (let d = 0; d < evaluatedIndices.length - 1; d++) {
            const i = evaluatedIndices[d];
            if (!container[i]) container[i] = [];
            container = container[i];
          }
          const lastIdx = evaluatedIndices[evaluatedIndices.length - 1];
          const prevVal = container[lastIdx];
          const finalVal =
            idxStmt.operator && idxStmt.operator !== '='
              ? this.applyBinaryOp(idxStmt.operator.replace('=', ''), prevVal, rightVal)
              : rightVal;

          container[lastIdx] = finalVal;

          const idxStr = evaluatedIndices.map((i) => `[${i}]`).join('');
          this.currentActiveTargetName = arrayName;
          if (evaluatedIndices.length === 3) {
            this.currentActiveCell3D = {
              tableName: arrayName,
              layer: evaluatedIndices[0],
              r: evaluatedIndices[1],
              c: evaluatedIndices[2],
            };
          }
          this.recordStep(
            stmt.line,
            'compute',
            `${arrayName}${idxStr} = ${formatCompactValue(finalVal)}`,
            null,
            null,
            'assign'
          );
          this.currentReadDeps3D.delete(arrayName);
        }
        break;
      }

      case 'MemberAssignmentStatement': {
        const memStmt = stmt as MemberAssignmentStatementNode;
        const rawObj = this.evaluateExpression(memStmt.object, scope);
        const obj = rawObj instanceof CppIterator ? rawObj.deref() : rawObj;
        const rightVal = this.evaluateExpression(memStmt.value, scope);
        const objName = this.extractIdentifierName(memStmt.object) || 'obj';
        if (Array.isArray(obj) && (memStmt.property === 'first' || memStmt.property === 'second')) {
          const idx = memStmt.property === 'first' ? 0 : 1;
          obj[idx] = rightVal;
        } else if (obj && typeof obj === 'object') {
          obj[memStmt.property] = rightVal;
        }
        this.recordStep(
          stmt.line,
          'compute',
          `${objName}.${memStmt.property} = ${formatCompactValue(rightVal)}`,
          null,
          null,
          'assign'
        );
        break;
      }

      case 'TieAssignmentStatement': {
        const tieStmt = stmt as TieAssignmentStatementNode;
        const val = this.evaluateExpression(tieStmt.value, scope);
        if (Array.isArray(val)) {
          tieStmt.variables.forEach((varName: string, idx: number) => {
            if (varName && varName !== 'ignore') {
              scope.set(varName, val[idx]);
            }
          });
          this.recordStep(
            stmt.line,
            'compute',
            `tie(${tieStmt.variables.join(', ')}) = ${formatCompactValue(val)}`,
            null,
            null,
            'assign'
          );
        }
        break;
      }

      case 'IfStatement': {
        const ifStmt = stmt as IfStatementNode;
        const cond = Boolean(this.evaluateExpression(ifStmt.condition, scope));
        this.recordStep(
          ifStmt.line,
          'compute',
          `if condition -> ${cond ? 'true (enter branch)' : ifStmt.alternate ? 'false (enter else)' : 'false (skip)'}`,
          null,
          null,
          'branch'
        );
        if (cond) {
          this.executeStatement(ifStmt.consequent, scope);
        } else if (ifStmt.alternate) {
          this.executeStatement(ifStmt.alternate, scope);
        }
        break;
      }

      case 'SwitchStatement': {
        const sw = stmt as SwitchStatementNode;
        const disc = this.evaluateExpression(sw.discriminant, scope);
        this.recordStep(sw.line, 'compute', `switch (${formatCompactValue(disc)})`, null, null, 'branch');

        let matched = false;
        let defaultIndex = -1;
        for (let i = 0; i < sw.cases.length; i++) {
          const c = sw.cases[i];
          if (c.test === null) {
            defaultIndex = i;
            continue;
          }
          const testVal = this.evaluateExpression(c.test, scope);
          if (compareValues(disc, testVal) === 0) {
            matched = true;
            try {
              for (let j = i; j < sw.cases.length; j++) {
                for (const s of sw.cases[j].consequent) {
                  this.executeStatement(s, scope);
                }
              }
            } catch (e) {
              if (!(e instanceof BreakSignal)) throw e;
            }
            break;
          }
        }
        if (!matched && defaultIndex !== -1) {
          try {
            for (let j = defaultIndex; j < sw.cases.length; j++) {
              for (const s of sw.cases[j].consequent) {
                this.executeStatement(s, scope);
              }
            }
          } catch (e) {
            if (!(e instanceof BreakSignal)) throw e;
          }
        }
        break;
      }

      case 'WhileStatement': {
        const whileStmt = stmt as WhileStatementNode;
        let iters = 0;
        while (true) {
          this.activeScope = scope;
          const condRaw = this.evaluateExpression(whileStmt.condition, scope);
          const cond = isCinStream(condRaw) ? condRaw.ok : Boolean(condRaw);
          this.recordStep(
            whileStmt.line,
            'compute',
            `while condition -> ${cond ? 'true' : 'false (exit loop)'}`,
            null,
            null,
            'loop_cond'
          );
          if (!cond) break;
          if (++iters > 10000) throw new Error('Infinite while loop detected');
          try {
            this.executeStatement(whileStmt.body, scope);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        break;
      }

      case 'DoWhileStatement': {
        const doWhileStmt = stmt as DoWhileStatementNode;
        let iters = 0;
        while (true) {
          if (++iters > 10000) throw new Error('Infinite do-while loop detected');
          try {
            this.executeStatement(doWhileStmt.body, scope);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) {
              // proceed to condition check
            } else {
              throw e;
            }
          }
          this.activeScope = scope;
          const cond = Boolean(this.evaluateExpression(doWhileStmt.condition, scope));
          this.recordStep(
            doWhileStmt.line,
            'compute',
            `do-while condition -> ${cond ? 'true' : 'false (exit loop)'}`,
            null,
            null,
            'loop_cond'
          );
          if (!cond) break;
        }
        break;
      }

      case 'ForStatement': {
        const forStmt = stmt as ForStatementNode;
        const forScope = new Scope(scope, `${scope.name} > for`);
        if (forStmt.init) {
          this.executeOrEvaluate(forStmt.init, forScope);
        }
        let iters = 0;
        while (true) {
          this.activeScope = forScope;
          if (forStmt.condition) {
            const condRaw = this.evaluateExpression(forStmt.condition, forScope);
            const cond = isCinStream(condRaw) ? condRaw.ok : Boolean(condRaw);
            this.recordStep(
              forStmt.line,
              'compute',
              `for condition -> ${cond ? 'true' : 'false (exit loop)'}`,
              null,
              null,
              'loop_cond'
            );
            if (!cond) break;
          }
          if (++iters > 15000) throw new Error('For loop iteration limit exceeded');

          try {
            this.executeStatement(forStmt.body, forScope);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (!(e instanceof ContinueSignal)) throw e;
          }

          if (forStmt.update) {
            this.activeScope = forScope;
            this.executeOrEvaluate(forStmt.update, forScope);
          }
        }
        break;
      }

      case 'RangeForStatement': {
        const rangeStmt = stmt as RangeForStatementNode;
        const rawIterable = this.evaluateExpression(rangeStmt.iterable, scope);
        let items: any[] = [];
        const isMutableArray = Array.isArray(rawIterable);
        const isMutableDeque = rawIterable instanceof CppDeque;

        if (isMutableArray) {
          items = rawIterable;
        } else if (rawIterable instanceof CppMap) {
          items = rawIterable.entries();
        } else if (rawIterable instanceof CppSet) {
          items = rawIterable.toArray();
        } else if (isMutableDeque) {
          items = rawIterable.items;
        } else if (rawIterable instanceof CppPriorityQueue) {
          items = [...rawIterable.items];
        } else if (typeof rawIterable === 'string') {
          items = Array.from(rawIterable);
        } else {
          throw new Error(`Range-for requires an iterable at line ${stmt.line}`);
        }

        for (let idx = 0; idx < items.length; idx++) {
          const item = items[idx];
          const loopScope = new Scope(scope, `${scope.name} > for`);
          if (rangeStmt.bindings && Array.isArray(item)) {
            rangeStmt.bindings.forEach((bName, bIdx) => {
              if (rangeStmt.isRef) {
                loopScope.declare(
                  bName,
                  new CppRef(
                    () => item[bIdx],
                    (v) => {
                      item[bIdx] = v;
                    }
                  ),
                  'auto'
                );
              } else {
                loopScope.declare(bName, item[bIdx], 'auto');
              }
            });
          } else if (rangeStmt.varName) {
            if (rangeStmt.isRef && (isMutableArray || isMutableDeque)) {
              const targetArr = isMutableArray ? rawIterable : rawIterable.items;
              const capturedIdx = idx;
              loopScope.declare(
                rangeStmt.varName,
                new CppRef(
                  () => targetArr[capturedIdx],
                  (v) => {
                    targetArr[capturedIdx] = v;
                  }
                ),
                rangeStmt.varType.replace(/&$/, '')
              );
            } else {
              loopScope.declare(rangeStmt.varName, item, rangeStmt.varType.replace(/&$/, ''));
            }
          }
          this.activeScope = loopScope;
          this.recordStep(
            rangeStmt.line,
            'compute',
            `for (${rangeStmt.varName || `[${rangeStmt.bindings?.join(', ')}]`} = ${formatCompactValue(item)})`,
            null,
            null,
            'loop_update'
          );
          try {
            this.executeStatement(rangeStmt.body, loopScope);
          } catch (e) {
            if (e instanceof BreakSignal) break;
            if (e instanceof ContinueSignal) continue;
            throw e;
          }
        }
        break;
      }

      case 'ReturnStatement': {
        const retStmt = stmt as ReturnStatementNode;
        let retVal: any = undefined;
        if (retStmt.argument) {
          retVal = this.evaluateExpression(retStmt.argument, scope);
        }
        this.recordStep(
          retStmt.line,
          'compute',
          retStmt.argument ? `return ${formatCompactValue(retVal)}` : 'return',
          null,
          null,
          'return'
        );
        throw new ReturnValue(retVal);
      }

      case 'BreakStatement':
        this.recordStep(stmt.line, 'compute', 'break', null, null, 'control');
        throw new BreakSignal();

      case 'ContinueStatement':
        this.recordStep(stmt.line, 'compute', 'continue', null, null, 'control');
        throw new ContinueSignal();

      case 'ExpressionStatement': {
        const exprStmt = stmt as ExpressionStatementNode;
        const initialStdoutLen = this.stdout.length;
        this.evaluateExpression(exprStmt.expression, scope);
        if (this.stdout.length > initialStdoutLen) {
          const printed = this.stdout.slice(initialStdoutLen).replace(/\n$/, '');
          this.recordStep(exprStmt.line, 'compute', `cout << ${JSON.stringify(printed)}`, null, null, 'io');
        }
        break;
      }

      case 'SequenceExpression': {
        const seq = stmt as SequenceExpressionNode;
        for (const e of seq.expressions) {
          this.executeOrEvaluate(e, scope);
        }
        break;
      }
    }
  }

  public evaluateExpression(expr: BaseASTNode, scope: Scope): any {
    switch (expr.type) {
      case 'Literal':
        return (expr as LiteralNode).value;

      case 'Identifier': {
        const name = (expr as IdentifierNode).name;
        return scope.get(name);
      }

      case 'ArrayLiteral': {
        const arr = expr as ArrayLiteralNode;
        return arr.elements.map((el) => this.evaluateExpression(el, scope));
      }

      case 'LambdaExpression': {
        const lam = expr as LambdaExpressionNode;
        const lambdaObj: CppLambda = {
          __isLambda: true,
          params: lam.params,
          body: lam.body,
          closureScope: scope,
        };
        return lambdaObj;
      }

      case 'UnaryExpression': {
        const unary = expr as UnaryExpressionNode;
        const val = this.evaluateExpression(unary.argument, scope);
        if (unary.operator === '!') return isCinStream(val) ? !val.ok : !val;
        if (unary.operator === '-') return -toNumericOperand(val);
        if (unary.operator === '+') return toNumericOperand(val);
        if (unary.operator === '~') return ~Number(val);
        if (unary.operator === '&') return val;
        if (unary.operator === '*') {
          if (val instanceof CppIterator) {
            return val.deref();
          }
          if (val && typeof val === 'object' && val.__isIterator) {
            return val.container[val.index];
          }
          return val;
        }
        throw new Error(`Unsupported unary operator: ${unary.operator}`);
      }

      case 'TypeCastExpression': {
        const cast = expr as TypeCastExpressionNode;
        const val = this.evaluateExpression(cast.argument, scope);
        const t = (cast.targetType || '').toLowerCase();
        if (t === 'void') return undefined;
        if (t.includes('int') || t.includes('long') || t.includes('short') || t === 'll' || t === 'ull' || t === 'size_t') {
          return Math.trunc(Number(toNumericOperand(val)));
        }
        if (t.includes('double') || t.includes('float')) {
          return Number(toNumericOperand(val));
        }
        if (t.includes('bool')) return Boolean(val);
        if (t.includes('char')) {
          return typeof val === 'number' ? String.fromCharCode(val) : String(val);
        }
        return val;
      }

      case 'SequenceExpression': {
        const seq = expr as SequenceExpressionNode;
        let lastVal: any = null;
        for (const e of seq.expressions) {
          lastVal = this.evaluateExpression(e, scope);
        }
        return lastVal;
      }

      case 'UpdateExpression': {
        const update = expr as UpdateExpressionNode;
        if (update.argument.type === 'Identifier') {
          const varName = (update.argument as IdentifierNode).name;
          const current = scope.get(varName);
          if (current instanceof CppIterator) {
            const oldIt = current.clone();
            current.advance(update.operator === '++' ? 1 : -1);
            this.recordStep(
              update.line,
              'compute',
              `${update.prefix ? update.operator + varName : varName + update.operator} -> ${current.format()}`,
              null,
              null,
              'loop_update'
            );
            return update.prefix ? current.clone() : oldIt;
          }
          const oldVal = Number(toNumericOperand(current));
          const newVal = update.operator === '++' ? oldVal + 1 : oldVal - 1;
          scope.set(varName, newVal);
          this.recordStep(
            update.line,
            'compute',
            `${update.prefix ? update.operator + varName : varName + update.operator} (${oldVal} -> ${newVal})`,
            null,
            null,
            'loop_update'
          );
          return update.prefix ? newVal : oldVal;
        }

        if (update.argument.type === 'IndexAccessExpression') {
          const indices: BaseASTNode[] = [];
          let curr: BaseASTNode = update.argument;
          while (curr.type === 'IndexAccessExpression') {
            const idxAccess = curr as IndexAccessExpressionNode;
            indices.unshift(idxAccess.index);
            curr = idxAccess.array;
          }
          const arrayTarget = this.evaluateExpression(curr, scope);
          const arrayName = this.extractIdentifierName(curr) || 'arr';
          const evaluatedIndices = indices.map((idxExpr) =>
            this.evaluateExpression(idxExpr, scope)
          );

          if (arrayTarget instanceof CppMap) {
            const key = evaluatedIndices[0];
            const oldVal = Number(arrayTarget.get(key) ?? 0);
            const newVal = update.operator === '++' ? oldVal + 1 : oldVal - 1;
            arrayTarget.set(key, newVal);
            this.recordStep(
              update.line,
              'compute',
              `${arrayName}[${formatCompactValue(key)}]${update.operator} -> ${newVal}`,
              null,
              null,
              'assign'
            );
            return update.prefix ? newVal : oldVal;
          }

          let container = arrayTarget instanceof CppDeque ? arrayTarget.items : arrayTarget;
          for (let i = 0; i < evaluatedIndices.length - 1; i++) {
            const idx = Number(evaluatedIndices[i]);
            if (!container[idx]) container[idx] = [];
            container = container[idx];
          }

          const lastIdx = Number(evaluatedIndices[evaluatedIndices.length - 1]);
          const oldVal = Number(container[lastIdx] ?? 0);
          const newVal = update.operator === '++' ? oldVal + 1 : oldVal - 1;
          container[lastIdx] = newVal;

          const idxStr = evaluatedIndices.map((i) => `[${i}]`).join('');
          this.recordStep(
            update.line,
            'compute',
            `${arrayName}${idxStr}${update.operator} -> ${newVal}`,
            evaluatedIndices.length === 1
              ? { row: 0, col: lastIdx, prevVal: oldVal, newVal }
              : { row: Number(evaluatedIndices[0]), col: lastIdx, prevVal: oldVal, newVal },
            null,
            'assign'
          );
          return update.prefix ? newVal : oldVal;
        }

        if (update.argument.type === 'MemberAccessExpression') {
          const mem = update.argument as MemberAccessExpressionNode;
          const rawObj = this.evaluateExpression(mem.object, scope);
          const obj = rawObj instanceof CppIterator ? rawObj.deref() : rawObj;
          const objName = this.extractIdentifierName(mem.object) || 'obj';
          if (Array.isArray(obj) && (mem.property === 'first' || mem.property === 'second')) {
            const idx = mem.property === 'first' ? 0 : 1;
            const oldVal = Number(obj[idx] ?? 0);
            const newVal = update.operator === '++' ? oldVal + 1 : oldVal - 1;
            obj[idx] = newVal;
            this.recordStep(
              update.line,
              'compute',
              `${objName}.${mem.property}${update.operator} -> ${newVal}`,
              null,
              null,
              'assign'
            );
            return update.prefix ? newVal : oldVal;
          } else if (obj && typeof obj === 'object') {
            const oldVal = Number(obj[mem.property] ?? 0);
            const newVal = update.operator === '++' ? oldVal + 1 : oldVal - 1;
            obj[mem.property] = newVal;
            this.recordStep(
              update.line,
              'compute',
              `${objName}.${mem.property}${update.operator} -> ${newVal}`,
              null,
              null,
              'assign'
            );
            return update.prefix ? newVal : oldVal;
          }
        }

        throw new Error('Update expression target must be a variable');
      }

      case 'BinaryExpression': {
        const bin = expr as BinaryExpressionNode;
        if (bin.operator === '&&') {
          const leftVal = this.evaluateExpression(bin.left, scope);
          if (isCinStream(leftVal) ? !leftVal.ok : !leftVal) return false;
          const rightVal = this.evaluateExpression(bin.right, scope);
          return isCinStream(rightVal) ? rightVal.ok : Boolean(rightVal);
        }
        if (bin.operator === '||') {
          const leftVal = this.evaluateExpression(bin.left, scope);
          if (isCinStream(leftVal) ? leftVal.ok : Boolean(leftVal)) return true;
          const rightVal = this.evaluateExpression(bin.right, scope);
          return isCinStream(rightVal) ? rightVal.ok : Boolean(rightVal);
        }

        if (bin.operator === '>>') {
          const leftVal = this.evaluateExpression(bin.left, scope);
          if (isCinStream(leftVal)) {
            if (!leftVal.ok) return leftVal;
            const targetType =
              bin.right.type === 'Identifier'
                ? scope.getAllEntries().get((bin.right as IdentifierNode).name)?.cppType
                : undefined;
            const readRes = this.readNextStdin(targetType);
            if (!readRes.ok) {
              return { __isCin: true, ok: false } as CinStreamState;
            }
            const nextVal = readRes.value;
            if (bin.right.type === 'Identifier') {
              const name = (bin.right as IdentifierNode).name;
              scope.set(name, nextVal);
              this.recordStep(bin.line, 'compute', `cin >> ${name} (${formatCompactValue(nextVal)})`, null, null, 'io');
            } else if (bin.right.type === 'IndexAccessExpression') {
              const idxNodes: BaseASTNode[] = [];
              let baseNode: BaseASTNode = bin.right;
              while (baseNode.type === 'IndexAccessExpression') {
                const ia = baseNode as IndexAccessExpressionNode;
                idxNodes.unshift(ia.index);
                baseNode = ia.array;
              }
              const baseTarget = this.evaluateExpression(baseNode, scope);
              const arrName = this.extractIdentifierName(baseNode) || 'arr';
              const evalIdxs = idxNodes.map((n) => Number(this.evaluateExpression(n, scope)));
              if (baseTarget && evalIdxs.length > 0) {
                let container = baseTarget instanceof CppDeque ? baseTarget.items : baseTarget;
                for (let d = 0; d < evalIdxs.length - 1; d++) {
                  if (!container[evalIdxs[d]]) container[evalIdxs[d]] = [];
                  container = container[evalIdxs[d]];
                }
                const lastIdx = evalIdxs[evalIdxs.length - 1];
                container[lastIdx] = nextVal;
                const idxStr = evalIdxs.map((i) => `[${i}]`).join('');
                this.currentActiveTargetName = arrName;
                if (evalIdxs.length === 3) {
                  this.currentActiveCell3D = {
                    tableName: arrName,
                    layer: evalIdxs[0],
                    r: evalIdxs[1],
                    c: evalIdxs[2],
                  };
                }
                const activeCellObj =
                  evalIdxs.length === 1
                    ? { row: 0, col: evalIdxs[0], newVal: nextVal }
                    : evalIdxs.length === 2
                      ? { row: evalIdxs[0], col: evalIdxs[1], newVal: nextVal }
                      : null;
                this.recordStep(
                  bin.line,
                  'compute',
                  `cin >> ${arrName}${idxStr} (${formatCompactValue(nextVal)})`,
                  activeCellObj,
                  null,
                  'io'
                );
              }
            } else if (bin.right.type === 'MemberAccessExpression') {
              const memExpr = bin.right as MemberAccessExpressionNode;
              const target = this.evaluateExpression(memExpr.object, scope);
              if (Array.isArray(target) && (memExpr.property === 'first' || memExpr.property === 'second')) {
                target[memExpr.property === 'first' ? 0 : 1] = nextVal;
              } else if (target) {
                target[memExpr.property] = nextVal;
              }
              const objName = this.extractIdentifierName(memExpr.object) || 'obj';
              this.recordStep(
                bin.line,
                'compute',
                `cin >> ${objName}.${memExpr.property} (${formatCompactValue(nextVal)})`,
                null,
                null,
                'io'
              );
            }
            return { __isCin: true, ok: true } as CinStreamState;
          }
          const rightVal = this.evaluateExpression(bin.right, scope);
          return this.applyBinaryOp(bin.operator, leftVal, rightVal);
        }

        const leftVal = this.evaluateExpression(bin.left, scope);
        const rightVal = this.evaluateExpression(bin.right, scope);
        return this.applyBinaryOp(bin.operator, leftVal, rightVal);
      }

      case 'ConditionalExpression': {
        const cond = expr as ConditionalExpressionNode;
        const test = this.evaluateExpression(cond.condition, scope);
        return test
          ? this.evaluateExpression(cond.consequent, scope)
          : this.evaluateExpression(cond.alternate, scope);
      }

      case 'IndexAccessExpression': {
        const idxExpr = expr as IndexAccessExpressionNode;
        const target = this.evaluateExpression(idxExpr.array, scope);
        const indexVal = this.evaluateExpression(idxExpr.index, scope);

        if (target instanceof CppMap) {
          return target.get(indexVal);
        }
        if (target instanceof CppDeque) {
          return target.items[indexVal];
        }

        const targetName = this.extractIdentifierName(idxExpr.array);
        if (targetName) {
          // Track 3D index reads (e.g. dp[row + 1][nextJ1][nextJ2])
          if (
            idxExpr.array.type === 'IndexAccessExpression' &&
            (idxExpr.array as IndexAccessExpressionNode).array.type === 'IndexAccessExpression'
          ) {
            const mid = idxExpr.array as IndexAccessExpressionNode;
            const outer = mid.array as IndexAccessExpressionNode;
            if (outer.array.type === 'Identifier') {
              const layer = Number(this.evaluateExpression(outer.index, scope));
              const r = Number(this.evaluateExpression(mid.index, scope));
              const c = Number(indexVal);
              const existing = this.currentReadDeps3D.get(targetName) || [];
              if (!existing.some((d) => d.layer === layer && d.r === r && d.c === c)) {
                existing.push({ layer, r, c });
                this.currentReadDeps3D.set(targetName, existing);
              }
            }
          } else if (this.isMatchingDpTable(targetName)) {
            if (idxExpr.array.type === 'IndexAccessExpression') {
              const outer = idxExpr.array as IndexAccessExpressionNode;
              const outerRow = Number(this.evaluateExpression(outer.index, scope));
              const innerCol = Number(indexVal);
              this.currentReadDependencies.push({ row: outerRow, col: innerCol });
            } else {
              const idxNum = Number(indexVal);
              this.currentReadDependencies.push({
                row: this.dpDimensions === 1 ? 0 : idxNum,
                col: this.dpDimensions === 1 ? idxNum : 0,
              });
            }
          }
        }

        return target !== undefined && target !== null ? target[indexVal] : undefined;
      }

      case 'CallExpression': {
        const call = expr as CallExpressionNode;
        const fnName = call.callee;

        // Special-case getline(cin, s)
        if (fnName === 'getline' && call.args.length >= 2) {
          if (this.stdinLineIndex >= this.stdinLines.length) {
            return { __isCin: true, ok: false } as CinStreamState;
          }
          const lineText = this.stdinLines[this.stdinLineIndex++];
          if (call.args[1].type === 'Identifier') {
            const varName = (call.args[1] as IdentifierNode).name;
            scope.set(varName, lineText);
            this.recordStep(call.line, 'compute', `getline(cin, ${varName}) -> "${lineText}"`, null, null, 'io');
          }
          return { __isCin: true, ok: true } as CinStreamState;
        }

        // Special-case advance(it, n)
        if (fnName === 'advance' && call.args.length >= 2) {
          const it = this.evaluateExpression(call.args[0], scope);
          const delta = Number(this.evaluateExpression(call.args[1], scope));
          if (it instanceof CppIterator) {
            it.advance(delta);
            this.recordStep(call.line, 'compute', `advance(${it.format()})`, null, null, 'container');
          }
          return null;
        }

        const argValues = call.args.map((a) => this.evaluateExpression(a, scope));

        // Iterator helpers: prev(it, n=1), next(it, n=1), distance(first, last)
        if (fnName === 'prev' && argValues[0] instanceof CppIterator) {
          const delta = argValues.length > 1 ? Number(argValues[1]) : 1;
          return argValues[0].clone(-delta);
        }
        if (fnName === 'next' && argValues[0] instanceof CppIterator) {
          const delta = argValues.length > 1 ? Number(argValues[1]) : 1;
          return argValues[0].clone(delta);
        }
        if (fnName === 'distance' && argValues[0] instanceof CppIterator && argValues[1] instanceof CppIterator) {
          return argValues[1].index - argValues[0].index;
        }

        // Functional type casts
        if (fnName === 'void') return undefined;
        if (['int', 'long', 'll', 'short', 'signed', 'unsigned', 'int32_t', 'int64_t', 'uint32_t', 'uint64_t', 'size_t'].includes(fnName)) {
          return Math.trunc(Number(toNumericOperand(argValues[0] ?? 0)));
        }
        if (fnName === 'double' || fnName === 'float') return Number(toNumericOperand(argValues[0] ?? 0));
        if (fnName === 'bool') return Boolean(argValues[0]);
        if (fnName === 'char') {
          return typeof argValues[0] === 'number' ? String.fromCharCode(argValues[0]) : String(argValues[0]);
        }

        // String & char builtins
        if (fnName === 'to_string') return String(argValues[0] ?? '');
        if (fnName === 'stoi' || fnName === 'stoll') return Math.trunc(Number(argValues[0] ?? 0));
        if (fnName === 'stod') return Number(argValues[0] ?? 0);
        if (fnName === 'isdigit') return /^[0-9]$/.test(String(argValues[0] ?? ''));
        if (fnName === 'isalpha') return /^[a-zA-Z]$/.test(String(argValues[0] ?? ''));
        if (fnName === 'isalnum') return /^[a-zA-Z0-9]$/.test(String(argValues[0] ?? ''));
        if (fnName === 'islower') return /^[a-z]$/.test(String(argValues[0] ?? ''));
        if (fnName === 'isupper') return /^[A-Z]$/.test(String(argValues[0] ?? ''));
        if (fnName === 'tolower') return String(argValues[0] ?? '').toLowerCase();
        if (fnName === 'toupper') return String(argValues[0] ?? '').toUpperCase();

        // Math & bit builtins
        if (fnName === 'max' || fnName === 'min') {
          const items = argValues.length === 1 && Array.isArray(argValues[0]) ? argValues[0] : argValues;
          if (items.length === 0) return 0;
          let best = items[0];
          for (let i = 1; i < items.length; i++) {
            const cmp = compareValues(items[i], best);
            if ((fnName === 'min' && cmp < 0) || (fnName === 'max' && cmp > 0)) {
              best = items[i];
            }
          }
          return best;
        }
        if (fnName === 'abs' || fnName === 'llabs' || fnName === 'fabs') return Math.abs(Number(argValues[0]));
        if (fnName === 'sqrt') return Math.sqrt(Number(argValues[0]));
        if (fnName === 'pow') return Math.pow(Number(argValues[0]), Number(argValues[1]));
        if (fnName === 'ceil') return Math.ceil(Number(argValues[0]));
        if (fnName === 'floor') return Math.floor(Number(argValues[0]));
        if (fnName === 'round') return Math.round(Number(argValues[0]));
        if (fnName === 'log2') return Math.log2(Number(argValues[0]));
        if (fnName === 'log10') return Math.log10(Number(argValues[0]));
        if (fnName === 'hypot') return Math.hypot(Number(argValues[0]), Number(argValues[1]));
        if (fnName === '__lg') return Math.floor(Math.log2(Number(argValues[0])));
        if (fnName === '__gcd' || fnName === 'gcd') return gcd(Number(argValues[0]), Number(argValues[1]));
        if (fnName === 'lcm') return lcm(Number(argValues[0]), Number(argValues[1]));
        if (fnName === '__builtin_popcount' || fnName === '__builtin_popcountll') return popcount(Number(argValues[0]));
        if (fnName === '__builtin_clz' || fnName === '__builtin_clzll') return Math.clz32(Number(argValues[0]));
        if (fnName === '__builtin_ctz' || fnName === '__builtin_ctzll') {
          let n = BigInt(Math.trunc(Number(argValues[0])));
          if (n === 0n) return 32;
          let c = 0;
          while ((n & 1n) === 0n) {
            c++;
            n >>= 1n;
          }
          return c;
        }

        if (fnName === 'memset') {
          const target = this.evaluateExpression(call.args[0], scope);
          const fillVal = Number(argValues[1]);
          const targetName = this.extractIdentifierName(call.args[0]) || 'arr';
          const fillRec = (arr: any[]) => {
            for (let i = 0; i < arr.length; i++) {
              if (Array.isArray(arr[i])) fillRec(arr[i]);
              else arr[i] = fillVal;
            }
          };
          if (Array.isArray(target)) {
            fillRec(target);
            if (this.isMatchingDpTable(targetName)) fillRec(this.dpTableValues);
            this.recordStep(call.line, 'compute', `memset(${targetName}, ${fillVal})`, null, null, 'container');
          }
          return null;
        }

        if (fnName === 'lower_bound' || fnName === 'upper_bound') {
          const first = argValues[0];
          const val = argValues.length >= 3 ? argValues[2] : argValues[1];
          if (first instanceof CppIterator) {
            const container = first.container;
            if (container instanceof CppSet) {
              return fnName === 'lower_bound'
                ? container.lower_bound(val, first.containerName)
                : container.upper_bound(val, first.containerName);
            }
            if (container instanceof CppMap) {
              return fnName === 'lower_bound'
                ? container.lower_bound(val, first.containerName)
                : container.upper_bound(val, first.containerName);
            }
            const arr = Array.isArray(container)
              ? container
              : container instanceof CppDeque
                ? container.items
                : null;
            if (arr) {
              const start = first.index;
              const end = argValues[1] instanceof CppIterator ? argValues[1].index : arr.length;
              let lo = start;
              let hi = end;
              while (lo < hi) {
                const mid = (lo + hi) >> 1;
                const cmp = compareValues(arr[mid], val);
                if (fnName === 'lower_bound' ? cmp < 0 : cmp <= 0) lo = mid + 1;
                else hi = mid;
              }
              return new CppIterator(container, first.containerName, lo, false);
            }
          } else if (Array.isArray(first)) {
            let lo = 0;
            let hi = first.length;
            while (lo < hi) {
              const mid = (lo + hi) >> 1;
              const cmp = compareValues(first[mid], val);
              if (fnName === 'lower_bound' ? cmp < 0 : cmp <= 0) lo = mid + 1;
              else hi = mid;
            }
            return new CppIterator(first, 'arr', lo, false);
          }
          return 0;
        }

        if (fnName === 'binary_search') {
          const first = argValues[0];
          const val = argValues.length >= 3 ? argValues[2] : argValues[1];
          const arr =
            first instanceof CppIterator && Array.isArray(first.container)
              ? first.container.slice(first.index, argValues[1] instanceof CppIterator ? argValues[1].index : undefined)
              : Array.isArray(first)
                ? first
                : null;
          return arr ? arr.some((x) => compareValues(x, val) === 0) : false;
        }

        if (fnName === 'accumulate') {
          const first = argValues[0];
          const init = Number(argValues[argValues.length - 1] ?? 0);
          const arr =
            first instanceof CppIterator && Array.isArray(first.container)
              ? first.container.slice(first.index, argValues[1] instanceof CppIterator ? argValues[1].index : undefined)
              : Array.isArray(first)
                ? first
                : null;
          return arr ? arr.reduce((acc: number, x: any) => acc + Number(x), init) : init;
        }

        if (fnName === 'min_element' || fnName === 'max_element') {
          const first = argValues[0];
          const container = first instanceof CppIterator ? first.container : first;
          if (Array.isArray(container) && container.length > 0) {
            const start = first instanceof CppIterator ? first.index : 0;
            const end = argValues[1] instanceof CppIterator ? argValues[1].index : container.length;
            let bestIdx = start;
            for (let i = start + 1; i < end; i++) {
              const cmp = compareValues(container[i], container[bestIdx]);
              if ((fnName === 'min_element' && cmp < 0) || (fnName === 'max_element' && cmp > 0)) {
                bestIdx = i;
              }
            }
            return new CppIterator(
              container,
              first instanceof CppIterator ? first.containerName : 'arr',
              bestIdx,
              false
            );
          }
          return new CppIterator([], 'arr', 0, false);
        }

        if (fnName === 'count') {
          const first = argValues[0];
          const val = argValues.length >= 3 ? argValues[2] : argValues[1];
          const arr =
            first instanceof CppIterator && Array.isArray(first.container)
              ? first.container.slice(first.index, argValues[1] instanceof CppIterator ? argValues[1].index : undefined)
              : Array.isArray(first)
                ? first
                : null;
          return arr ? arr.filter((x: any) => compareValues(x, val) === 0).length : 0;
        }

        if (fnName === 'fill') {
          const first = argValues[0];
          const val = argValues.length >= 3 ? argValues[2] : argValues[1];
          const target = first instanceof CppIterator ? first.container : first;
          if (Array.isArray(target)) {
            const start = first instanceof CppIterator ? first.index : 0;
            const end = argValues[1] instanceof CppIterator ? argValues[1].index : target.length;
            target.fill(val, start, end);
            this.recordStep(call.line, 'compute', `fill(..., ${formatCompactValue(val)})`, null, null, 'container');
          }
          return null;
        }

        if (fnName === 'iota') {
          const first = argValues[0];
          let curVal = Number(argValues[2] ?? 0);
          const target = first instanceof CppIterator ? first.container : first;
          if (Array.isArray(target)) {
            const start = first instanceof CppIterator ? first.index : 0;
            const end = argValues[1] instanceof CppIterator ? argValues[1].index : target.length;
            for (let i = start; i < end; i++) target[i] = curVal++;
            this.recordStep(call.line, 'compute', `iota() filled [${start}..${end})`, null, null, 'container');
          }
          return null;
        }

        if (fnName === 'unique') {
          const first = argValues[0];
          const target = first instanceof CppIterator ? first.container : first;
          if (Array.isArray(target)) {
            const start = first instanceof CppIterator ? first.index : 0;
            const end = argValues[1] instanceof CppIterator ? argValues[1].index : target.length;
            let writeIdx = start;
            for (let i = start; i < end; i++) {
              if (writeIdx === start || compareValues(target[i], target[writeIdx - 1]) !== 0) {
                target[writeIdx++] = target[i];
              }
            }
            this.recordStep(call.line, 'compute', `unique() -> new end index ${writeIdx}`, null, null, 'container');
            return new CppIterator(
              target,
              first instanceof CppIterator ? first.containerName : 'arr',
              writeIdx,
              false
            );
          }
          return first;
        }

        if (fnName === 'is_sorted') {
          const first = argValues[0];
          const target = first instanceof CppIterator ? first.container : first;
          if (Array.isArray(target)) {
            const start = first instanceof CppIterator ? first.index : 0;
            const end = argValues[1] instanceof CppIterator ? argValues[1].index : target.length;
            for (let i = start + 1; i < end; i++) {
              if (compareValues(target[i], target[i - 1]) < 0) return false;
            }
            return true;
          }
          return true;
        }

        if (fnName === 'next_permutation') {
          const first = argValues[0];
          const targetArr = first instanceof CppIterator ? first.container : first;
          if (Array.isArray(targetArr) && targetArr.length > 1) {
            let i = targetArr.length - 2;
            while (i >= 0 && compareValues(targetArr[i], targetArr[i + 1]) >= 0) i--;
            if (i < 0) {
              targetArr.reverse();
              this.recordStep(call.line, 'compute', `next_permutation() reset`, null, null, 'container');
              return false;
            }
            let j = targetArr.length - 1;
            while (compareValues(targetArr[j], targetArr[i]) <= 0) j--;
            const tmp = targetArr[i];
            targetArr[i] = targetArr[j];
            targetArr[j] = tmp;
            let l = i + 1;
            let r = targetArr.length - 1;
            while (l < r) {
              const t = targetArr[l];
              targetArr[l] = targetArr[r];
              targetArr[r] = t;
              l++;
              r--;
            }
            this.recordStep(
              call.line,
              'compute',
              `next_permutation() -> ${formatCompactValue(targetArr)}`,
              null,
              null,
              'container'
            );
            return true;
          }
          return false;
        }

        if (fnName === 'swap') {
          const arg0 = call.args[0];
          const arg1 = call.args[1];
          const val0 = this.evaluateExpression(arg0, scope);
          const val1 = this.evaluateExpression(arg1, scope);
          this.assignToTarget(arg0, val1, scope);
          this.assignToTarget(arg1, val0, scope);
          this.recordStep(
            call.line,
            'compute',
            `swap(${formatCompactValue(val0)}, ${formatCompactValue(val1)})`,
            null,
            null,
            'assign'
          );
          return null;
        }

        if (fnName === 'sort') {
          const isIter0 = argValues[0] instanceof CppIterator;
          const target = isIter0 ? argValues[0].container : argValues[0];
          if (Array.isArray(target)) {
            const start = isIter0 && !argValues[0].isReverse ? argValues[0].index : 0;
            const end =
              argValues[1] instanceof CppIterator && !argValues[1].isReverse
                ? argValues[1].index
                : target.length;
            const isReverse = Boolean(
              (argValues[0] instanceof CppIterator && argValues[0].isReverse) ||
                (argValues[1] instanceof CppIterator && argValues[1].isReverse)
            );
            const cmp = isIter0 ? argValues[2] : argValues[1];

            const slice = target.slice(start, end);
            if (isReverse || cmp === 'greater' || (typeof cmp === 'string' && cmp.includes('greater'))) {
              slice.sort((a, b) => -compareValues(a, b));
            } else if (cmp && typeof cmp === 'object' && cmp.__isLambda) {
              slice.sort((a, b) => {
                const aBeforeB = Boolean(this.invokeLambda(cmp as CppLambda, [a, b]));
                if (aBeforeB) return -1;
                const bBeforeA = Boolean(this.invokeLambda(cmp as CppLambda, [b, a]));
                return bBeforeA ? 1 : 0;
              });
            } else if (typeof cmp === 'string' && this.functions.has(cmp)) {
              const cmpFn = this.functions.get(cmp)!;
              slice.sort((a, b) => (this.invokeFunction(cmpFn, [a, b], null) ? -1 : 1));
            } else {
              slice.sort((a, b) => compareValues(a, b));
            }
            target.splice(start, slice.length, ...slice);
            this.recordStep(
              call.line,
              'compute',
              `sort(${isIter0 ? argValues[0].containerName : 'arr'}) -> ${formatCompactValue(target)}`,
              null,
              null,
              'container'
            );
          }
          return null;
        }

        if (fnName === 'reverse') {
          const isIter0 = argValues[0] instanceof CppIterator;
          const target = isIter0 ? argValues[0].container : argValues[0];
          if (Array.isArray(target)) {
            const start = isIter0 ? argValues[0].index : 0;
            const end = argValues[1] instanceof CppIterator ? argValues[1].index : target.length;
            const slice = target.slice(start, end);
            slice.reverse();
            target.splice(start, slice.length, ...slice);
            this.recordStep(call.line, 'compute', `reverse() -> ${formatCompactValue(target)}`, null, null, 'container');
          } else if (typeof target === 'string' && isIter0 && scope.has(argValues[0].containerName)) {
            const reversed = target.split('').reverse().join('');
            scope.set(argValues[0].containerName, reversed);
            this.recordStep(call.line, 'compute', `reverse(${argValues[0].containerName}) -> "${reversed}"`, null, null, 'container');
          }
          return null;
        }

        if (fnName === 'tie') return argValues;
        if (fnName === 'sync_with_stdio') return 0;

        if (fnName.startsWith('priority_queue')) return new CppPriorityQueue(fnName.includes('greater'));
        if (fnName.startsWith('deque')) return new CppDeque();
        if (fnName.startsWith('multiset')) return new CppSet('multiset', fnName.includes('greater'));
        if (fnName.startsWith('unordered_set')) return new CppSet('unordered_set');
        if (fnName.startsWith('set')) return new CppSet('set', fnName.includes('greater'));
        if (fnName.startsWith('stack')) return new CppStack();
        if (fnName.startsWith('queue')) return new CppQueue();
        if (fnName.startsWith('map') || fnName.startsWith('unordered_map')) {
          return new CppMap(fnName.startsWith('map'), fnName.includes('greater'));
        }
        if (fnName.startsWith('vector')) {
          const size = Number(argValues[0] ?? 0);
          const defaultVal = argValues.length > 1 ? argValues[1] : 0;
          if (Array.isArray(defaultVal)) {
            return Array.from({ length: size }, () => JSON.parse(JSON.stringify(defaultVal)));
          }
          return Array.from({ length: size }, () => defaultVal);
        }
        if (fnName === 'string') {
          if (argValues.length >= 2) return String(argValues[1]).repeat(Number(argValues[0]));
          return String(argValues[0] ?? '');
        }
        if (fnName === 'make_pair' || fnName.startsWith('pair')) {
          return [argValues[0], argValues[1]];
        }
        if (this.structs.has(fnName)) {
          return this.createStructInstance(fnName, argValues);
        }

        // Check lambda stored in scope (e.g. auto dfs = [&](int u) { ... };)
        const scopedVal = scope.get(fnName);
        if (scopedVal && typeof scopedVal === 'object' && scopedVal.__isLambda) {
          return this.invokeLambda(scopedVal as CppLambda, argValues, call.args, scope);
        }

        const fn = this.functions.get(fnName);
        if (!fn) {
          throw new Error(`Call to undefined function '${fnName}' at line ${call.line}`);
        }
        return this.invokeFunction(fn, argValues, call, scope);
      }

      case 'MemberCallExpression': {
        const mCall = expr as MemberCallExpressionNode;
        const obj = this.evaluateExpression(mCall.object, scope);
        const method = mCall.method;
        const targetName = this.extractIdentifierName(mCall.object) || 'container';

        if (method === 'size' || method === 'length') {
          return obj ? (typeof obj.size === 'function' ? obj.size() : obj.length) : 0;
        }
        if (method === 'empty') {
          return obj ? (typeof obj.empty === 'function' ? obj.empty() : obj.length === 0) : true;
        }
        if (method === 'substr' && typeof obj === 'string') {
          const pos = Number(this.evaluateExpression(mCall.args[0], scope));
          const len = mCall.args.length > 1 ? Number(this.evaluateExpression(mCall.args[1], scope)) : undefined;
          return len !== undefined ? obj.slice(pos, pos + len) : obj.slice(pos);
        }
        if (method === 'push_back') {
          const val = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppDeque) {
            obj.push_back(val);
          } else if (Array.isArray(obj)) {
            obj.push(val);
          } else if (typeof obj === 'string' && mCall.object.type === 'Identifier') {
            scope.set(targetName, obj + String(val));
          }
          this.recordStep(mCall.line, 'compute', `${targetName}.push_back(${formatCompactValue(val)})`, null, null, 'container');
          return null;
        }
        if (method === 'pop_back') {
          let val: any;
          if (obj instanceof CppDeque) val = obj.pop_back();
          else if (Array.isArray(obj)) val = obj.pop();
          else if (typeof obj === 'string' && mCall.object.type === 'Identifier') {
            val = obj.slice(-1);
            scope.set(targetName, obj.slice(0, -1));
          }
          this.recordStep(mCall.line, 'compute', `${targetName}.pop_back() -> ${formatCompactValue(val)}`, null, null, 'container');
          return val;
        }
        if (method === 'push_front' || method === 'emplace_front') {
          const val = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppDeque) {
            obj.push_front(val);
            this.recordStep(mCall.line, 'compute', `${targetName}.push_front(${formatCompactValue(val)})`, null, null, 'container');
          }
          return null;
        }
        if (method === 'pop_front') {
          if (obj instanceof CppDeque) {
            const val = obj.pop_front();
            this.recordStep(mCall.line, 'compute', `${targetName}.pop_front() -> ${formatCompactValue(val)}`, null, null, 'container');
            return val;
          }
          return null;
        }
        if (method === 'emplace_back') {
          let val: any;
          if (mCall.args.length === 1) val = this.evaluateExpression(mCall.args[0], scope);
          else if (mCall.args.length === 2) {
            val = [
              this.evaluateExpression(mCall.args[0], scope),
              this.evaluateExpression(mCall.args[1], scope),
            ];
          } else {
            val = mCall.args.map((a) => this.evaluateExpression(a, scope));
          }
          if (obj instanceof CppDeque) obj.emplace_back(val);
          else if (Array.isArray(obj)) obj.push(val);
          this.recordStep(mCall.line, 'compute', `${targetName}.emplace_back(${formatCompactValue(val)})`, null, null, 'container');
          return null;
        }
        if (method === 'assign') {
          const count = Number(this.evaluateExpression(mCall.args[0], scope));
          const fillVal = mCall.args.length > 1 ? this.evaluateExpression(mCall.args[1], scope) : 0;
          if (Array.isArray(obj)) {
            obj.length = 0;
            for (let i = 0; i < count; i++) {
              obj.push(typeof fillVal === 'object' && fillVal !== null ? JSON.parse(JSON.stringify(fillVal)) : fillVal);
            }
            this.recordStep(mCall.line, 'compute', `${targetName}.assign(${count}, ${formatCompactValue(fillVal)})`, null, null, 'container');
            return null;
          }
        }
        if (method === 'resize') {
          const newSize = Number(this.evaluateExpression(mCall.args[0], scope));
          const fillVal = mCall.args.length > 1 ? this.evaluateExpression(mCall.args[1], scope) : 0;
          if (Array.isArray(obj)) {
            if (newSize < obj.length) obj.length = newSize;
            else {
              while (obj.length < newSize) {
                obj.push(typeof fillVal === 'object' && fillVal !== null ? JSON.parse(JSON.stringify(fillVal)) : fillVal);
              }
            }
            this.recordStep(mCall.line, 'compute', `${targetName}.resize(${newSize})`, null, null, 'container');
            return null;
          }
        }
        if (method === 'emplace') {
          let val: any;
          if (mCall.args.length === 1) val = this.evaluateExpression(mCall.args[0], scope);
          else if (mCall.args.length === 2) {
            val = [
              this.evaluateExpression(mCall.args[0], scope),
              this.evaluateExpression(mCall.args[1], scope),
            ];
          } else {
            val = mCall.args.map((a) => this.evaluateExpression(a, scope));
          }
          if (obj instanceof CppSet) {
            const it = obj.insert(val, targetName);
            this.recordStep(mCall.line, 'compute', `${targetName}.emplace(${formatCompactValue(val)})`, null, null, 'container');
            return it;
          }
          if (obj instanceof CppMap && Array.isArray(val) && val.length >= 2) {
            obj.set(val[0], val[1]);
            this.recordStep(mCall.line, 'compute', `${targetName}.emplace(${formatCompactValue(val[0])}, ${formatCompactValue(val[1])})`, null, null, 'container');
            return null;
          }
          if (obj instanceof CppStack || obj instanceof CppQueue || obj instanceof CppPriorityQueue) {
            obj.push(val);
            this.recordStep(mCall.line, 'compute', `${targetName}.emplace(${formatCompactValue(val)})`, null, null, 'container');
            return null;
          }
          if (Array.isArray(obj)) {
            obj.push(val);
            this.recordStep(mCall.line, 'compute', `${targetName}.emplace(${formatCompactValue(val)})`, null, null, 'container');
            return null;
          }
        }
        if (method === 'push') {
          const val = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppStack || obj instanceof CppQueue || obj instanceof CppPriorityQueue) {
            obj.push(val);
            this.recordStep(mCall.line, 'compute', `${targetName}.push(${formatCompactValue(val)})`, null, null, 'container');
            return null;
          }
          if (Array.isArray(obj)) {
            obj.push(val);
            this.recordStep(mCall.line, 'compute', `${targetName}.push(${formatCompactValue(val)})`, null, null, 'container');
            return null;
          }
        }
        if (method === 'pop') {
          if (obj instanceof CppStack || obj instanceof CppQueue || obj instanceof CppPriorityQueue) {
            const val = obj.pop();
            this.recordStep(mCall.line, 'compute', `${targetName}.pop() -> ${formatCompactValue(val)}`, null, null, 'container');
            return val;
          }
          if (Array.isArray(obj)) {
            const val = obj.pop();
            this.recordStep(mCall.line, 'compute', `${targetName}.pop() -> ${formatCompactValue(val)}`, null, null, 'container');
            return val;
          }
        }
        if (method === 'top') {
          if (obj instanceof CppStack || obj instanceof CppPriorityQueue) return obj.top();
          if (Array.isArray(obj)) return obj[obj.length - 1];
        }
        if (method === 'front') {
          if (obj instanceof CppQueue || obj instanceof CppDeque) return obj.front();
          if (Array.isArray(obj) || typeof obj === 'string') return obj[0];
        }
        if (method === 'back') {
          if (obj instanceof CppQueue || obj instanceof CppDeque) return obj.back();
          if (Array.isArray(obj) || typeof obj === 'string') return obj[obj.length - 1];
        }
        if (method === 'insert') {
          const arg0 = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppSet) {
            const it = obj.insert(arg0, targetName);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.insert(${formatCompactValue(arg0)})`,
              null,
              null,
              'container'
            );
            return it;
          }
          if (obj instanceof CppMap && Array.isArray(arg0) && arg0.length >= 2) {
            if (!obj.has(arg0[0])) obj.set(arg0[0], arg0[1]);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.insert({${formatCompactValue(arg0[0])}, ${formatCompactValue(arg0[1])}})`,
              null,
              null,
              'container'
            );
            return null;
          }
          if (Array.isArray(obj)) {
            const idx = arg0 instanceof CppIterator ? arg0.getLogicalIndex() : typeof arg0 === 'number' ? arg0 : 0;
            const insertVal = mCall.args.length > 1 ? this.evaluateExpression(mCall.args[1], scope) : arg0;
            obj.splice(idx, 0, insertVal);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.insert([${idx}], ${formatCompactValue(insertVal)})`,
              { row: 0, col: idx, newVal: insertVal },
              null,
              'container'
            );
            return new CppIterator(obj, targetName, idx, false);
          }
        }
        if (method === 'count') {
          const key = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppMap || obj instanceof CppSet) return obj.count(key);
          return 0;
        }
        if (method === 'contains') {
          const key = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppMap || obj instanceof CppSet) return obj.contains(key);
          return false;
        }
        if (method === 'find') {
          const key = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppMap) return obj.find(key, targetName);
          if (obj instanceof CppSet) return obj.find(key, targetName);
          if (typeof obj === 'string') return obj.indexOf(String(key));
          return null;
        }
        if (method === 'lower_bound') {
          const key = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppSet) {
            const it = obj.lower_bound(key, targetName);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.lower_bound(${formatCompactValue(key)}) -> ${it.format()}`,
              null,
              null,
              'container'
            );
            return it;
          }
          if (obj instanceof CppMap) {
            const it = obj.lower_bound(key, targetName);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.lower_bound(${formatCompactValue(key)}) -> ${it.format()}`,
              null,
              null,
              'container'
            );
            return it;
          }
        }
        if (method === 'upper_bound') {
          const key = this.evaluateExpression(mCall.args[0], scope);
          if (obj instanceof CppSet) {
            const it = obj.upper_bound(key, targetName);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.upper_bound(${formatCompactValue(key)}) -> ${it.format()}`,
              null,
              null,
              'container'
            );
            return it;
          }
          if (obj instanceof CppMap) {
            const it = obj.upper_bound(key, targetName);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.upper_bound(${formatCompactValue(key)}) -> ${it.format()}`,
              null,
              null,
              'container'
            );
            return it;
          }
        }
        if (method === 'erase') {
          const arg0 = this.evaluateExpression(mCall.args[0], scope);
          const arg1 = mCall.args.length > 1 ? this.evaluateExpression(mCall.args[1], scope) : undefined;
          if (obj instanceof CppMap) {
            obj.erase(arg0);
            this.recordStep(
              mCall.line,
              'compute',
              `${targetName}.erase(${formatCompactValue(arg0)})`,
              null,
              null,
              'container'
            );
            return null;
          }
          if (obj instanceof CppSet) {
            const res = obj.erase(arg0, arg1, targetName);
            const desc =
              arg0 instanceof CppIterator
                ? `${targetName}.erase(${arg0.format()}) removed ${formatCompactValue(res.removedVal)}`
                : `${targetName}.erase(${formatCompactValue(arg0)}) removed ${res.removedCount}`;
            this.recordStep(mCall.line, 'compute', desc, null, null, 'container');
            return res.nextIter ?? res.removedCount;
          }
          if (Array.isArray(obj)) {
            if (arg0 instanceof CppIterator) {
              const startIdx = arg0.getLogicalIndex();
              const endIdx = arg1 instanceof CppIterator ? arg1.getLogicalIndex() : startIdx + 1;
              obj.splice(startIdx, Math.max(0, endIdx - startIdx));
              this.recordStep(
                mCall.line,
                'compute',
                `${targetName}.erase([${startIdx}..${endIdx}))`,
                null,
                null,
                'container'
              );
              return new CppIterator(obj, targetName, Math.min(startIdx, obj.length), false);
            }
            if (typeof arg0 === 'number') {
              obj.splice(arg0, 1);
              this.recordStep(mCall.line, 'compute', `${targetName}.erase(${arg0})`, null, null, 'container');
            }
            return null;
          }
        }
        if (method === 'clear') {
          if (obj instanceof CppMap) obj.clear();
          else if (obj instanceof CppStack || obj instanceof CppQueue || obj instanceof CppPriorityQueue || obj instanceof CppDeque) obj.clear();
          else if (obj instanceof CppSet) obj.clear();
          else if (Array.isArray(obj)) obj.length = 0;
          this.recordStep(mCall.line, 'compute', `${targetName}.clear()`, null, null, 'container');
          return null;
        }
        if (method === 'begin') {
          if (obj instanceof CppSet || obj instanceof CppMap || obj instanceof CppDeque) return obj.begin(targetName);
          if (Array.isArray(obj) || typeof obj === 'string') return new CppIterator(obj, targetName, 0, false);
          return obj;
        }
        if (method === 'end') {
          if (obj instanceof CppSet || obj instanceof CppMap || obj instanceof CppDeque) return obj.end(targetName);
          if (Array.isArray(obj) || typeof obj === 'string') return new CppIterator(obj, targetName, obj.length, false);
          return obj;
        }
        if (method === 'rbegin') {
          if (obj instanceof CppSet || obj instanceof CppMap || obj instanceof CppDeque) return obj.rbegin(targetName);
          if (Array.isArray(obj) || typeof obj === 'string') return new CppIterator(obj, targetName, 0, true);
          return obj;
        }
        if (method === 'rend') {
          if (obj instanceof CppSet || obj instanceof CppMap || obj instanceof CppDeque) return obj.rend(targetName);
          if (Array.isArray(obj) || typeof obj === 'string') return new CppIterator(obj, targetName, obj.length, true);
          return obj;
        }
        if (method === 'reserve' || method === 'shrink_to_fit' || method === 'tie' || method === 'sync_with_stdio') {
          return 0;
        }
        throw new Error(`Unsupported method .${method}() at line ${expr.line}`);
      }

      case 'MemberAccessExpression': {
        const mAccess = expr as MemberAccessExpressionNode;
        if (mAccess.object.type === 'Identifier' && (mAccess.object as IdentifierNode).name === 'string' && mAccess.property === 'npos') {
          return -1;
        }
        const rawObj = this.evaluateExpression(mAccess.object, scope);
        const obj = rawObj instanceof CppIterator ? rawObj.deref() : rawObj;
        if (Array.isArray(obj) && (mAccess.property === 'first' || mAccess.property === 'second')) {
          return mAccess.property === 'first' ? obj[0] : obj[1];
        }
        return obj !== undefined && obj !== null ? obj[mAccess.property] : undefined;
      }
    }

    return null;
  }

  private assignToTarget(targetNode: BaseASTNode, val: any, scope: Scope): void {
    if (targetNode.type === 'Identifier') {
      scope.set((targetNode as IdentifierNode).name, val);
    } else if (targetNode.type === 'IndexAccessExpression') {
      const idxExpr = targetNode as IndexAccessExpressionNode;
      const arr = this.evaluateExpression(idxExpr.array, scope);
      const idx = this.evaluateExpression(idxExpr.index, scope);
      if (arr instanceof CppDeque) arr.items[idx] = val;
      else if (arr instanceof CppMap) arr.set(idx, val);
      else if (arr) arr[idx] = val;
    } else if (targetNode.type === 'MemberAccessExpression') {
      const memExpr = targetNode as MemberAccessExpressionNode;
      const rawObj = this.evaluateExpression(memExpr.object, scope);
      const obj = rawObj instanceof CppIterator ? rawObj.deref() : rawObj;
      if (Array.isArray(obj) && (memExpr.property === 'first' || memExpr.property === 'second')) {
        obj[memExpr.property === 'first' ? 0 : 1] = val;
      } else if (obj) {
        obj[memExpr.property] = val;
      }
    }
  }

  private buildRefForArg(argNode: BaseASTNode, callerScope: Scope): CppRef | null {
    if (argNode.type === 'Identifier') {
      const name = (argNode as IdentifierNode).name;
      return new CppRef(
        () => callerScope.get(name),
        (v) => callerScope.set(name, v),
        name
      );
    }
    if (argNode.type === 'IndexAccessExpression') {
      const idxExpr = argNode as IndexAccessExpressionNode;
      const target = this.evaluateExpression(idxExpr.array, callerScope);
      const idx = this.evaluateExpression(idxExpr.index, callerScope);
      if (Array.isArray(target)) {
        return new CppRef(
          () => target[idx],
          (v) => {
            target[idx] = v;
          }
        );
      }
    }
    return null;
  }

  private invokeLambda(
    lambda: CppLambda,
    argValues: any[],
    argNodes?: BaseASTNode[],
    callerScope?: Scope
  ): any {
    const lamScope = new Scope(lambda.closureScope, 'lambda');
    const prevScope = this.activeScope;
    this.activeScope = lamScope;
    for (let i = 0; i < lambda.params.length; i++) {
      const p = lambda.params[i];
      if (p.isRef && argNodes && callerScope && argNodes[i]) {
        const ref = this.buildRefForArg(argNodes[i], callerScope);
        lamScope.declare(p.name, ref ?? argValues[i], p.type.replace(/&$/, ''));
      } else {
        lamScope.declare(p.name, argValues[i], p.type);
      }
    }
    let resultVal: any = undefined;
    try {
      this.executeStatement(lambda.body, lamScope);
    } catch (e) {
      if (e instanceof ReturnValue) resultVal = e.value;
      else throw e;
    } finally {
      this.activeScope = prevScope;
    }
    return resultVal;
  }

  private invokeFunction(
    fn: FunctionDeclNode,
    argValues: any[],
    callNode: CallExpressionNode | null,
    callerScope?: Scope,
    isEntryPoint: boolean = false
  ): any {
    const fnScope = new Scope(this.globalScope, fn.name);
    const prevScope = this.activeScope;
    this.activeScope = fnScope;
    const argsObj: Record<string, any> = {};

    for (let i = 0; i < fn.params.length; i++) {
      const p = fn.params[i];
      const hasArg = i < argValues.length;
      const val = hasArg
        ? argValues[i]
        : p.defaultValue
          ? this.evaluateExpression(p.defaultValue, this.globalScope)
          : undefined;

      if (p.isRef && callNode && callerScope && callNode.args[i]) {
        const ref = this.buildRefForArg(callNode.args[i], callerScope);
        fnScope.declare(p.name, ref ?? val, p.type.replace(/&$/, ''));
      } else {
        // Value semantics for vector/array copies unless passed by reference
        const copiedVal = !p.isRef && Array.isArray(val) && !p.type.startsWith('pair') ? JSON.parse(JSON.stringify(val)) : val;
        fnScope.declare(p.name, copiedVal, p.type);
      }
      argsObj[p.name] = val;
    }

    const frame: CallStackFrame = {
      name: fn.name,
      args: argsObj,
      locals: {},
      line: callNode ? callNode.line : fn.line,
    };
    this.callStack.push({ frame, scope: fnScope });

    const nodeId = `node_${this.recursionIdCounter++}`;
    const parentId = this.currentRecursionNodeId;
    const parentNode = parentId ? this.recursionNodes[parentId] : undefined;
    const depth = parentNode ? parentNode.depth + 1 : 0;

    const recursionNode: RecursionNode = {
      id: nodeId,
      name: fn.name,
      args: argsObj,
      status: 'active',
      parentId,
      childIds: [],
      depth,
    };

    if (parentNode) parentNode.childIds.push(nodeId);
    this.recursionNodes[nodeId] = recursionNode;

    const prevRecursionNodeId = this.currentRecursionNodeId;
    this.currentRecursionNodeId = nodeId;

    const memoKey = `${fn.name}(${Object.values(argsObj).slice(0, 2).join(',')})`;
    const isMemoLookupCandidate = this.isRecursiveMemoFunction(fn.name);

    if (isMemoLookupCandidate && this.memoLookupHistory.has(memoKey)) {
      const earlierNodeId = this.memoLookupHistory.get(memoKey)!;
      const cachedVal = this.recursionNodes[earlierNodeId]?.returnValue;

      if (cachedVal !== undefined) {
        recursionNode.status = 'memo_hit';
        recursionNode.cachedFromId = earlierNodeId;
        recursionNode.returnValue = cachedVal;

        this.recordStep(
          fn.line,
          'memo_hit',
          `Memo hit: ${memoKey} -> ${formatCompactValue(cachedVal)}`,
          null,
          null,
          'call'
        );

        this.callStack.pop();
        this.currentRecursionNodeId = prevRecursionNodeId;
        this.activeScope = prevScope;
        return cachedVal;
      }
    }

    this.recordStep(
      fn.line,
      'compute',
      `Enter ${fn.name}(${Object.entries(argsObj)
        .map(([k, v]) => `${k}=${formatCompactValue(v)}`)
        .join(', ')})`,
      null,
      null,
      'call'
    );

    let resultVal: any = undefined;
    try {
      for (const bodyStmt of fn.body.body) {
        this.executeStatement(bodyStmt, fnScope);
      }
    } catch (e) {
      if (e instanceof ReturnValue) {
        resultVal = e.value;
      } else {
        throw e;
      }
    } finally {
      if (isEntryPoint) {
        // Record final completion snapshot while entry-point variables are still in scope
        this.activeScope = fnScope;
        const endLine = fn.body.body.length > 0 ? fn.body.body[fn.body.body.length - 1].line : fn.line;
        this.recordStep(
          endLine,
          'complete',
          `Program finished${resultVal !== undefined ? ` (returned ${formatCompactValue(resultVal)})` : ''}`,
          null,
          null,
          'complete'
        );
      }

      this.callStack.pop();
      recursionNode.returnValue = resultVal;
      if (recursionNode.status !== 'memo_hit') {
        recursionNode.status = 'done';
        if (isMemoLookupCandidate) {
          this.memoLookupHistory.set(memoKey, nodeId);
        }
      }
      this.currentRecursionNodeId = prevRecursionNodeId;
      this.activeScope = prevScope;
    }

    return resultVal;
  }

  private isRecursiveMemoFunction(fnName: string): boolean {
    return (
      fnName !== 'main' &&
      ['solve', 'memo', 'dp', 'helper', 'count', 'knapsack', 'lcs', 'robSubtree'].some((k) =>
        fnName.toLowerCase().includes(k.toLowerCase())
      )
    );
  }

  private isMatchingDpTable(varName: string): boolean {
    const lower = varName.toLowerCase();
    return lower === this.dpTableName.toLowerCase() || ['dp', 'memo', 'table', 'opt'].includes(lower);
  }

  private extractIdentifierName(node: BaseASTNode): string | null {
    if (node.type === 'Identifier') return (node as IdentifierNode).name;
    if (node.type === 'IndexAccessExpression') {
      return this.extractIdentifierName((node as IndexAccessExpressionNode).array);
    }
    return null;
  }

  private generateLiveFormula(
    tableName: string,
    indices: number[],
    resultVal: any,
    dependencies: DPPosition[]
  ): LiveFormula {
    const idxStr = indices.map((i) => `[${i}]`).join('');
    const target = `${tableName}${idxStr}`;

    if (dependencies.length === 0) {
      return {
        template: `${target} = Base Case`,
        substituted: `${target} = ${resultVal}`,
        resultValue: resultVal,
      };
    }

    const depStrs = dependencies.map(
      (d) => `${tableName}[${d.row}][${d.col}] (${this.dpTableValues[d.row]?.[d.col] ?? '?'})`
    );

    return {
      template: this.formulaTemplate || `${target} = f(dependencies)`,
      substituted: `${target} = from { ${depStrs.join(', ')} } -> ${resultVal}`,
      resultValue: resultVal,
    };
  }

  private applyBinaryOp(op: string, a: any, b: any): any {
    // Iterator arithmetic & comparisons
    if (a instanceof CppIterator || b instanceof CppIterator) {
      if (op === '==') {
        if (a instanceof CppIterator && b instanceof CppIterator) return a.equals(b);
        return false;
      }
      if (op === '!=') {
        if (a instanceof CppIterator && b instanceof CppIterator) return !a.equals(b);
        return true;
      }
      if (a instanceof CppIterator && b instanceof CppIterator) {
        if (op === '-') return a.index - b.index;
        if (op === '<') return a.compare(b) < 0;
        if (op === '<=') return a.compare(b) <= 0;
        if (op === '>') return a.compare(b) > 0;
        if (op === '>=') return a.compare(b) >= 0;
      }
      if (a instanceof CppIterator && typeof b === 'number') {
        if (op === '+') return a.clone(b);
        if (op === '-') return a.clone(-b);
      }
      if (typeof a === 'number' && b instanceof CppIterator && op === '+') {
        return b.clone(a);
      }
    }

    // Lexicographical pair/vector comparison
    if (Array.isArray(a) && Array.isArray(b)) {
      const cmp = compareValues(a, b);
      if (op === '==') return cmp === 0;
      if (op === '!=') return cmp !== 0;
      if (op === '<') return cmp < 0;
      if (op === '<=') return cmp <= 0;
      if (op === '>') return cmp > 0;
      if (op === '>=') return cmp >= 0;
    }

    switch (op) {
      case '+': {
        if (typeof a === 'string' && typeof b === 'string') {
          if (a.length === 1 && b.length === 1) return a + b;
          return a + b;
        }
        if ((typeof a === 'string' && a.length > 1) || (typeof b === 'string' && b.length > 1)) {
          return String(a) + String(b);
        }
        if (isCharNumeric(a) && typeof b === 'number') {
          return a.charCodeAt(0) + b;
        }
        if (typeof a === 'number' && isCharNumeric(b)) {
          return a + b.charCodeAt(0);
        }
        if (typeof a === 'bigint' || typeof b === 'bigint') {
          const res = BigInt(a) + BigInt(b);
          return res >= -9007199254740991n && res <= 9007199254740991n ? Number(res) : res;
        }
        return a + b;
      }
      case '-': {
        const left = toNumericOperand(a);
        const right = toNumericOperand(b);
        if (typeof left === 'bigint' || typeof right === 'bigint') {
          const res = BigInt(left) - BigInt(right);
          return res >= -9007199254740991n && res <= 9007199254740991n ? Number(res) : res;
        }
        return left - right;
      }
      case '*': {
        const left = toNumericOperand(a);
        const right = toNumericOperand(b);
        if (
          typeof left === 'number' &&
          typeof right === 'number' &&
          (Math.abs(left * right) > Number.MAX_SAFE_INTEGER || Math.abs(left) > 1e8 || Math.abs(right) > 1e8)
        ) {
          try {
            const res = BigInt(Math.trunc(left)) * BigInt(Math.trunc(right));
            if (res >= -9007199254740991n && res <= 9007199254740991n) return Number(res);
            return res;
          } catch {
            return left * right;
          }
        }
        if (typeof left === 'bigint' || typeof right === 'bigint') {
          const res = BigInt(left) * BigInt(right);
          return res >= -9007199254740991n && res <= 9007199254740991n ? Number(res) : res;
        }
        return left * right;
      }
      case '/': {
        const left = toNumericOperand(a);
        const right = toNumericOperand(b);
        if (typeof left === 'bigint' || typeof right === 'bigint') {
          return Number(BigInt(left) / BigInt(right));
        }
        // C++ integer division truncates toward zero (-3 / 2 == -1), float stays float
        if (Number.isInteger(left) && Number.isInteger(right)) {
          return Math.trunc(left / right);
        }
        return left / right;
      }
      case '%': {
        const left = toNumericOperand(a);
        const right = toNumericOperand(b);
        if (typeof left === 'bigint' || typeof right === 'bigint') {
          return Number(BigInt(left) % BigInt(right));
        }
        return left % right;
      }
      case '==':
        return a == b;
      case '!=':
        return a != b;
      case '<':
        return a < b;
      case '<=':
        return a <= b;
      case '>':
        return a > b;
      case '>=':
        return a >= b;
      case '&':
        return Number(a) & Number(b);
      case '|':
        return Number(a) | Number(b);
      case '^':
        return Number(a) ^ Number(b);
      case '<<': {
        if (a === 'cout') {
          let strVal = b;
          if (b instanceof CppIterator) {
            strVal = b.deref();
          } else if (b === 'endl') {
            strVal = '\n';
          } else if (typeof b === 'boolean') {
            strVal = b ? 1 : 0;
          }
          this.stdout += String(strVal ?? '');
          return 'cout';
        }
        return Number(a) << Number(b);
      }
      case '>>':
        return Number(a) >> Number(b);
      default:
        throw new Error(`Unknown operator: ${op}`);
    }
  }
}
