import { describe, it, expect } from 'vitest';
import { runCppDPInterpreter } from '../src/core/interpreter';
import { CODE_TEMPLATES } from '../src/presets/templates';

describe('Complete Execution Step Tracing and Variable Watch', () => {
  it('records all step kinds including branches, loop conditions, increments, returns, and completion', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;

int main() {
    int total = 0;
    for (int i = 0; i < 3; i++) {
        if (i % 2 == 0) {
            total += i;
        }
    }
    return total;
}
`;
    const res = runCppDPInterpreter(code);
    expect(res.error).toBeUndefined();
    expect(res.finalAnswer).toBe(2);

    const kinds = new Set(res.trace.map((s) => s.stepKind));
    expect(kinds.has('decl')).toBe(true);
    expect(kinds.has('loop_cond')).toBe(true);
    expect(kinds.has('branch')).toBe(true);
    expect(kinds.has('assign')).toBe(true);
    expect(kinds.has('loop_update')).toBe(true);
    expect(kinds.has('return')).toBe(true);
    expect(kinds.has('complete')).toBe(true);
  });

  it('tracks ALL assigned variables including loop counters (i, l, r), iterators, and prev -> next diffs', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;

int main() {
    multiset<int> mset;
    mset.insert(5);
    mset.insert(9);
    for (int i = 0; i < 2; i++) {
        auto it = mset.upper_bound(i * 6);
        if (it != mset.end()) {
            int val = *it;
            cout << val << " ";
        }
    }
    return 0;
}
`;
    const res = runCppDPInterpreter(code);
    expect(res.error).toBeUndefined();
    expect(res.stdout.trim()).toBe('5 9');

    // Loop counter `i` must appear in variables AND scalars (never hidden in POINTER_NAMES only)
    const stepWithI = res.trace.find((s) =>
      s.variables?.some((v) => v.name === 'i' && v.displayValue === '1' && v.status === 'changed')
    );
    expect(stepWithI).toBeDefined();
    expect(stepWithI?.scalars?.['i']).toBe(1);
    const iEntry = stepWithI?.variables?.find((v) => v.name === 'i');
    expect(iEntry?.prevDisplayValue).toBe('0');

    // Iterator `it` must appear in variables with formatted target and drive iteratorPointers on mset
    const stepWithIt = res.trace.find((s) =>
      s.variables?.some((v) => v.name === 'it' && v.kind === 'iterator')
    );
    expect(stepWithIt).toBeDefined();
    expect(stepWithIt?.sets?.['mset']?.iteratorPointers.some((p) => p.name === 'it')).toBe(true);
  });

  it('executes every built-in CODE_TEMPLATES preset with zero errors and a non-empty trace', () => {
    for (const tmpl of CODE_TEMPLATES) {
      const res = runCppDPInterpreter(tmpl.code, { stdin: tmpl.defaultStdin || '' });
      expect(res.error, `Preset '${tmpl.id}' failed: ${res.error}`).toBeUndefined();
      expect(res.trace.length, `Preset '${tmpl.id}' produced empty trace`).toBeGreaterThan(0);
    }
  });
});
