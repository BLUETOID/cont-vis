/**
 * Searchable In-App C++ & Visualizer Engineering Reference Guide
 */

import React, { useEffect, useState } from 'react';
import { Play, X } from 'lucide-react';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
  onLoadSnippet: (code: string, stdin?: string) => void;
}

type GuideTab = 'quickstart' | 'stl' | 'visuals' | 'limits';

interface GuideExample {
  title: string;
  tags: string;
  stdin?: string;
  code: string;
}

const EXAMPLES: GuideExample[] = [
  {
    title: 'Multiset + upper_bound + single-element erase(it)',
    tags: 'multiset set iterator upper_bound erase end',
    stdin: '5\n3 8 2 1 5',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    int n;
    cin >> n;
    vector<int> arr(n);
    for (int i = 0; i < n; i++) cin >> arr[i];

    multiset<int> mset;
    for (int i = 0; i < n; i++) {
        auto it = mset.upper_bound(arr[i]);
        if (it == mset.end()) {
            mset.insert(arr[i]);
        } else {
            mset.erase(it);
            mset.insert(arr[i]);
        }
    }
    cout << mset.size() << "\\n";
    return 0;
}`,
  },
  {
    title: 'Ordered Map Iterators & Reference Range-For',
    tags: 'map iterator find lower_bound reference auto&',
    stdin: '4\n10 20 10 30',
    code: `#include <bits/stdc++.h>
using namespace std;

int main() {
    int n;
    cin >> n;
    vector<int> a(n);
    for (auto &x : a) cin >> x;

    map<int, int> freq;
    for (int x : a) freq[x]++;

    auto it = freq.lower_bound(20);
    if (it != freq.end()) {
        cout << "First >= 20: " << it->first << " (count=" << it->second << ")\\n";
    }
    return 0;
}`,
  },
  {
    title: 'Custom Struct & Lambda Comparator Sort',
    tags: 'struct lambda sort comparator pair',
    code: `#include <bits/stdc++.h>
using namespace std;

struct Task {
    int id;
    int weight;
};

int main() {
    vector<Task> tasks = {{1, 50}, {2, 10}, {3, 30}};
    sort(tasks.begin(), tasks.end(), [&](Task a, Task b) {
        return a.weight < b.weight;
    });
    for (auto t : tasks) {
        cout << "#" << t.id << ":" << t.weight << " ";
    }
    cout << "\\n";
    return 0;
}`,
  },
];

const STL_REFERENCE = [
  {
    category: 'Sequence Containers',
    items: 'vector<T>, 2D/3D nested vectors, array<T, N>, deque<T>, string',
    ops: 'push_back, emplace_back, pop_back, push_front, pop_front, resize, assign, insert, erase(it), clear, size, empty, front, back, begin/end, rbegin/rend, 3D slice tabs & dependency view',
  },
  {
    category: 'Ordered & Hash Sets',
    items: 'set<T>, multiset<T>, unordered_set<T> (with optional greater<T>)',
    ops: 'insert, emplace, find, lower_bound, upper_bound, count, contains, erase(it) [single element], erase(val) [all matching], begin/end, rbegin/rend, size, empty, clear',
  },
  {
    category: 'Maps & Dictionaries',
    items: 'map<K, V>, unordered_map<K, V>',
    ops: 'mp[k], insert, emplace, find, lower_bound, upper_bound, count, contains, erase(it | k), begin/end, size, empty, clear, it->first, it->second',
  },
  {
    category: 'Adapters',
    items: 'stack<T>, queue<T>, priority_queue<T> (max & min with greater<T>)',
    ops: 'push, emplace, pop, top, front, back, size, empty, clear',
  },
  {
    category: 'Iterators',
    items: 'auto it = c.begin() / end() / find() / lower_bound() / upper_bound()',
    ops: '*it, it->first, it->second, ++it, it++, --it, it--, it + k, it1 - it2, ==, !=, <, prev(it), next(it), advance(it, k), distance(a, b)',
  },
  {
    category: 'Algorithms & Builtins',
    items: '<algorithm>, <numeric>, <cmath>, <climits>',
    ops: 'sort (with greater<> or lambdas), reverse, lower_bound, upper_bound, binary_search, unique, iota, fill, min_element, max_element, accumulate, count, next_permutation, is_sorted, swap, min/max, __gcd, lcm, __builtin_popcount(ll), __lg',
  },
  {
    category: 'Modern C++ & CP',
    items: 'Preprocessor, Types, Control Flow',
    ops: '#define int long long, signed main(), all(x), rall(x), sz(x), using/typedef, struct, switch/case, pass-by-reference (&), for (auto &x : v), structured bindings auto [a, b], tie(a, b), lambdas [&](){}, while (cin >> x), getline(cin, s)',
  },
];

export const GuideModal: React.FC<GuideModalProps> = ({ open, onClose, onLoadSnippet }) => {
  const [tab, setTab] = useState<GuideTab>('quickstart');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filteredStl = STL_REFERENCE.filter(
    (row) =>
      !q ||
      row.category.toLowerCase().includes(q) ||
      row.items.toLowerCase().includes(q) ||
      row.ops.toLowerCase().includes(q)
  );
  const filteredExamples = EXAMPLES.filter(
    (ex) => !q || ex.title.toLowerCase().includes(q) || ex.tags.toLowerCase().includes(q)
  );

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="guide-modal"
        role="dialog"
        aria-modal="true"
        aria-label="dp-vis C++ and Debugger Guide"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="guide-header">
          <div className="guide-header-left">
            <span className="guide-title">dp-vis Reference Guide</span>
            <input
              type="text"
              className="guide-search"
              placeholder="Search STL, iterators, shortcuts..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-icon" onClick={onClose} aria-label="Close guide">
            <X size={15} />
          </button>
        </div>

        <div className="guide-tabs" role="tablist">
          <button
            type="button"
            className={`pane-tab ${tab === 'quickstart' ? 'pane-tab-active' : ''}`}
            onClick={() => setTab('quickstart')}
          >
            Quick Start &amp; Shortcuts
          </button>
          <button
            type="button"
            className={`pane-tab ${tab === 'stl' ? 'pane-tab-active' : ''}`}
            onClick={() => setTab('stl')}
          >
            Supported C++ &amp; STL
          </button>
          <button
            type="button"
            className={`pane-tab ${tab === 'visuals' ? 'pane-tab-active' : ''}`}
            onClick={() => setTab('visuals')}
          >
            Reading Visualizations
          </button>
          <button
            type="button"
            className={`pane-tab ${tab === 'limits' ? 'pane-tab-active' : ''}`}
            onClick={() => setTab('limits')}
          >
            Limitations &amp; Tips
          </button>
        </div>

        <div className="guide-body">
          {tab === 'quickstart' && (
            <>
              <section className="guide-section">
                <h3>How Execution Tracing Works</h3>
                <p>
                  Every time you press <strong>Run</strong> (<span className="inline-mono">Ctrl+Enter</span>),
                  <span className="inline-mono">dp-vis</span> preprocesses, parses, and runs your C++ code locally
                  in the browser, recording an immutable snapshot at every statement so you can scrub
                  forward and backward instantaneously.
                </p>
                <p>
                  Use <strong>Detailed</strong> mode in the bottom bar to inspect every line (variable
                  declarations, <span className="inline-mono">if</span> branch decisions, loop condition
                  checks, <span className="inline-mono">i++</span> increments, STL calls, and{' '}
                  <span className="inline-mono">return</span> statements). Switch to{' '}
                  <strong>Mutations</strong> mode to skip loop condition checks when stepping through
                  larger inputs.
                </p>
              </section>

              <section className="guide-section">
                <h3>Tracking All Assigned Variables</h3>
                <p>
                  The pinned <strong>Variables</strong> table at the top of the right workspace tracks
                  every variable in scope—including loop counters (<span className="inline-mono">i</span>,{' '}
                  <span className="inline-mono">j</span>, <span className="inline-mono">l</span>,{' '}
                  <span className="inline-mono">r</span>), iterators (formatted as{' '}
                  <span className="inline-mono">mset[0] (-&gt; 5)</span> or{' '}
                  <span className="inline-mono">mset.end()</span>), pairs, structs, and container
                  summaries. Variables modified on the active step display an inline{' '}
                  <span className="inline-mono">prev → new</span> diff. Click any variable row to expand
                  its full assignment history and jump to any step where it changed.
                </p>
              </section>

              <section className="guide-section">
                <h3>Keyboard Shortcuts</h3>
                <table className="guide-table">
                  <thead>
                    <tr>
                      <th style={{ width: '30%' }}>Shortcut</th>
                      <th>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><span className="inline-mono">Ctrl + Enter</span> / <span className="inline-mono">Cmd + Enter</span></td>
                      <td>Execute C++ source and rebuild execution trace</td>
                    </tr>
                    <tr>
                      <td><span className="inline-mono">Space</span></td>
                      <td>Play / Pause automatic stepping</td>
                    </tr>
                    <tr>
                      <td><span className="inline-mono">←</span> / <span className="inline-mono">→</span></td>
                      <td>Step backward / forward (respects Detailed vs Mutations toggle)</td>
                    </tr>
                    <tr>
                      <td><span className="inline-mono">Home</span> / <span className="inline-mono">End</span></td>
                      <td>Jump to first / final execution step</td>
                    </tr>
                    <tr>
                      <td><span className="inline-mono">?</span></td>
                      <td>Open or close this Reference Guide</td>
                    </tr>
                  </tbody>
                </table>
              </section>
            </>
          )}

          {tab === 'stl' && (
            <>
              <section className="guide-section">
                <h3>Supported Language &amp; STL Matrix</h3>
                <table className="guide-table">
                  <thead>
                    <tr>
                      <th style={{ width: '22%' }}>Category</th>
                      <th style={{ width: '28%' }}>Types / Headers</th>
                      <th>Supported Operations</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredStl.map((row) => (
                      <tr key={row.category}>
                        <td style={{ fontWeight: 600 }}>{row.category}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px' }}>{row.items}</td>
                        <td style={{ fontFamily: 'var(--font-mono)', fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                          {row.ops}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              <section className="guide-section">
                <h3>Runnable Examples</h3>
                {filteredExamples.map((ex) => (
                  <div key={ex.title} className="guide-snippet-card">
                    <div className="guide-snippet-head">
                      <strong style={{ fontSize: '12.5px' }}>{ex.title}</strong>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ height: '24px', fontSize: '11px' }}
                        onClick={() => {
                          onLoadSnippet(ex.code, ex.stdin);
                          onClose();
                        }}
                      >
                        <Play size={11} fill="currentColor" />
                        <span>Load into Editor</span>
                      </button>
                    </div>
                    <pre className="guide-code">{ex.code}</pre>
                  </div>
                ))}
              </section>
            </>
          )}

          {tab === 'visuals' && (
            <>
              <section className="guide-section">
                <h3>Color Semantics</h3>
                <table className="guide-table">
                  <thead>
                    <tr>
                      <th style={{ width: '25%' }}>Indicator</th>
                      <th>Meaning</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td><span className="step-tag step-tag-assign">WRITE / CHANGED</span></td>
                      <td>Amber highlight marks cells written or variables modified on the current step.</td>
                    </tr>
                    <tr>
                      <td><span className="step-tag step-tag-io">READ / CREATED / MEMO</span></td>
                      <td>Green highlight marks DP dependency reads, newly declared variables, and memoized recursion cache hits.</td>
                    </tr>
                    <tr>
                      <td><span className="step-tag step-tag-container">ITERATOR / ACTIVE LINE</span></td>
                      <td>Blue highlight marks the active source line and live iterator markers (<span className="inline-mono">it ▼</span>).</td>
                    </tr>
                  </tbody>
                </table>
              </section>

              <section className="guide-section">
                <h3>Ordered Set / Multiset &amp; <span className="inline-mono">end()</span> Sentinel</h3>
                <p>
                  <span className="inline-mono">set</span> and <span className="inline-mono">multiset</span>{' '}
                  containers render sorted elements alongside a dashed <span className="inline-mono">end()</span>{' '}
                  slot at the right boundary. When <span className="inline-mono">mset.upper_bound(x)</span> or{' '}
                  <span className="inline-mono">find(x)</span> finds an element, the iterator badge lands directly
                  above that slot; when no element matches, it lands on <span className="inline-mono">end()</span>{' '}
                  so <span className="inline-mono">it == mset.end()</span> is visually obvious.
                </p>
              </section>

              <section className="guide-section">
                <h3>Execution Trace Tab</h3>
                <p>
                  Open the <strong>Trace</strong> tab in the bottom-left panel to see every executed step in
                  chronological order with its line number and action tag. Clicking any row jumps straight to
                  that point in time.
                </p>
              </section>
            </>
          )}

          {tab === 'limits' && (
            <>
              <section className="guide-section">
                <h3>Known Interpreter Boundaries</h3>
                <p>
                  Because <span className="inline-mono">dp-vis</span> runs a lightweight TypeScript VM directly in
                  your browser (no remote g++ server), a few C++ features are intentionally out of scope:
                </p>
                <table className="guide-table">
                  <thead>
                    <tr>
                      <th style={{ width: '32%' }}>Area</th>
                      <th>Behavior / Workaround</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Step Limit Guard</td>
                      <td>Execution stops at 40,000 recorded steps to keep the browser responsive. Use small test inputs (e.g. N ≤ 15) when visualizing.</td>
                    </tr>
                    <tr>
                      <td>Standard Input (<span className="inline-mono">cin</span>)</td>
                      <td>If your code uses <span className="inline-mono">cin &gt;&gt;</span>, enter whitespace-separated values in the <strong>Input (cin)</strong> tab and click <strong>Apply &amp; Run</strong>. Exhausted streams evaluate to <span className="inline-mono">false</span> so <span className="inline-mono">while (cin &gt;&gt; x)</span> terminates cleanly.</td>
                    </tr>
                    <tr>
                      <td>Raw Pointers &amp; Classes</td>
                      <td>Dynamic heap allocation (<span className="inline-mono">new</span>/<span className="inline-mono">delete</span>), pointer arithmetic, operator overloading, and full C++20 templates/concepts are not supported. Use <span className="inline-mono">vector</span>, STL containers, and plain <span className="inline-mono">struct</span>s.</td>
                    </tr>
                    <tr>
                      <td>64-bit Integers</td>
                      <td>Values up to <span className="inline-mono">2^53 - 1</span> stay exact numbers; larger multiplications automatically promote via <span className="inline-mono">BigInt</span> during modular arithmetic.</td>
                    </tr>
                  </tbody>
                </table>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
