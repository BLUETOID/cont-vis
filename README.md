# dp-vis

An in-browser C++17 debugger, STL container visualizer, and dynamic programming tracer.

`dp-vis` parses and executes competitive programming C++ directly in the browser using a custom TypeScript preprocessor, lexer, recursive-descent parser, and tree-walking VM—capturing step-by-step snapshots with complete variable watch diffs, iterator tracking, and container visualizations.

---

## Key Capabilities

### Complete Execution Stepping & Variable Tracking
- **Line-by-Line Stepping (`Detailed` vs `Mutations`)**: Traces declarations, assignments, `if`/`else` branch decisions, loop condition checks, `i++`/`--` updates, STL operations, `cin`/`cout` I/O, function calls, and `return` statements. Switch between **Detailed** and **Mutations** granularity at any time without re-running.
- **Pinned Variables Watch Inspector**: Tracks *every* variable in scope—including loop counters (`i`, `j`, `l`, `r`), STL iterators (`mset[1] (-> 7)` or `mset.end()`), `pair`s, `struct`s, and container summaries—with inline `prev → new` change diffs and expandable per-variable assignment history.
- **Execution Trace Log**: Chronological list of executed steps with line numbers and action tags (`DECL`, `WRITE`, `BRANCH`, `LOOP`, `STL`, `IO`, `CALL`, `RET`, `EXIT`) for instant random-access jumping.
- **Call Stack with Locals**: Inspects active function frames, arguments, and frame-local variables.
- **Utilitarian Dark & Light Themes**: Clean hairline-bordered devtool UI synchronized with Monaco Editor (`vs-dark` / `vs`), plus a searchable in-app **Guide** (`?`).

### Data Structure & Algorithm Visualizations
- **Ordered Sets & Multisets (`set`, `multiset`, `unordered_set`)**: Sorted strip view with live iterator markers (`it ▼`) and an explicit `end()` sentinel slot so `it == mset.end()` and `erase(it)` are immediately clear.
- **1D Vectors & Arrays**: Dynamic cells with write/read highlights, integer index pointers (`i ▼`), and iterator markers.
- **2D Matrices & DP Tables**: Coordinate grid with row/column headers, active write cells, and read dependency highlights.
- **Maps (`map`, `unordered_map`)**: Ordered or hashed key-value cards with active key and iterator indicators.
- **Stacks, Queues, Deques & Priority Queues**: LIFO/FIFO/heap visualizations with accurate container type labels (`stack`, `queue`, `deque`, `priority_queue (min/max)`).
- **Recursion Call Tree**: Pan/zoom DAG showing recursive invocations, return values, and memoization cache hits.

---

## Supported C++ & STL Features

- **Containers**: `vector`, `array`, `deque`, `stack`, `queue`, `priority_queue` (max-heap and min-heap with `greater<>`), `set`, `multiset`, `unordered_set`, `map`, `unordered_map`, `pair`, `string`.
- **Unified Iterators**: `.begin()`, `.end()`, `.rbegin()`, `.rend()`, `.find()`, `.lower_bound()`, `.upper_bound()`, `.erase(it)` (single-element erase on `multiset`), `.erase(val)` (all matching values), `.erase(first, last)`, `*it`, `it->first`, `it->second`, `++it`, `it++`, `--it`, `it--`, `it + k`, `it1 - it2`, `==`, `!=`, `<`, `prev(it)`, `next(it)`, `advance(it, n)`, `distance(a, b)`.
- **Algorithms & Builtins**: `sort` (default, `greater<>`, or lambda comparator), `reverse`, `lower_bound`, `upper_bound`, `binary_search`, `unique`, `iota`, `fill`, `min_element`, `max_element`, `accumulate`, `count`, `next_permutation`, `is_sorted`, `swap`, `min`/`max`, `memset`, `__gcd`, `lcm`, `__builtin_popcount(ll)`, `__builtin_clz(ll)`, `__builtin_ctz(ll)`, `__lg`, `log2`, `hypot`.
- **Language Constructs**:
  - Preprocessor macros (`#define int long long`, `signed main()`, `all(x)`, `rall(x)`, `sz(x)`, custom object/function macros, `typedef`, `using`).
  - Pass-by-reference (`int &x`, `vector<int> &a`, `for (auto &x : arr) cin >> x;`).
  - `struct` declarations, `switch`/`case`/`default`, function forward declarations, lambdas (`[&](int a, int b) { ... }`), `static_cast<T>(x)`, structured bindings (`auto [a, b] = p`), and `tie(a, b)`.
  - EOF-aware `while (cin >> x)`, `getline(cin, s)`, mutable string indexing (`s[i] = 'a'`), hex (`0x...`), binary (`0b...`), digit separators (`1'000'000`), and C++ truncation-toward-zero integer division.

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl + Enter` / `Cmd + Enter` | Run C++ source and rebuild execution trace |
| `Space` | Play / Pause stepping |
| `←` / `→` | Step backward / forward |
| `Home` / `End` | Jump to first / last step |
| `?` | Open / close in-app Reference Guide |

---

## Project Structure

```text
dp-vis/
├── src/
│   ├── components/
│   │   ├── canvas/             # OrderedSetWidget, ArrayWidget, MatrixWidget, Stack/Queue/Map, RecursionDAGView
│   │   ├── common/             # Header, Controls
│   │   ├── editor/             # Monaco CodeEditor with inline error banner
│   │   └── panels/             # VariablesInspector, TraceLogPanel, CallStackPanel, GuideModal, Stdin/Stdout
│   ├── core/
│   │   ├── dp/                 # Recursion layout, formula parser, backtracker
│   │   └── interpreter/        # preprocessor, lexer, ast, parser, containers, evaluator
│   ├── presets/                # Built-in C++ templates (multiset, DP, stacks, queues, maps, recursion)
│   ├── types/                  # Snapshot, variable watch, container, and DP types
│   ├── App.tsx                 # Workspace state, theme sync, and playback orchestration
│   └── index.css               # Dark & light utilitarian devtool design tokens
└── tests/                      # Vitest automated test suite
```

---

## Local Development

```bash
npm install
npm run dev        # Start Vite dev server at http://localhost:5173
npm test -- --run  # Run Vitest unit & integration suite
npm run build      # Type-check (tsc -b) and build production bundle
```

---

## Known Limitations

- **Step Limit**: Execution halts at 40,000 recorded steps to prevent browser lockups on infinite loops or very large inputs; keep visualizer test cases compact (e.g., `N <= 15`).
- **Scope**: Raw pointer arithmetic, heap `new`/`delete`, operator overloading, and full C++20 concepts/ranges are outside the embedded VM's scope.

---

## License

MIT — see [LICENSE](LICENSE).
