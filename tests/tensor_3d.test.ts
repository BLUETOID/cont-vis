import { describe, it, expect } from 'vitest';
import { runCppDPInterpreter } from '../src/core/interpreter';

describe('3D / N-Dimensional DP Execution and Tensor Visualization', () => {
  it('executes the exact user Maximum Chocolates 3D DP code accurately across multiple test cases', () => {
    const code = `
#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

int maximumChocolates(int R, int C, const vector<vector<int>>& grid) {
    vector<vector<vector<int>>> dp(R, vector<vector<int>>(C, vector<int>(C, 0)));

    for (int j1 = 0; j1 < C; ++j1) {
        for (int j2 = 0; j2 < C; ++j2) {
            if (j1 == j2) {
                dp[R - 1][j1][j2] = grid[R - 1][j1];
            } else {
                dp[R - 1][j1][j2] = grid[R - 1][j1] + grid[R - 1][j2];
            }
        }
    }

    for (int row = R - 2; row >= 0; --row) {
        for (int j1 = 0; j1 < C; ++j1) {
            for (int j2 = 0; j2 < C; ++j2) {
                int current = (j1 == j2) ? grid[row][j1] : grid[row][j1] + grid[row][j2];
                int bestNext = -1e9;

                for (int dj1 = -1; dj1 <= 1; ++dj1) {
                    for (int dj2 = -1; dj2 <= 1; ++dj2) {
                        int nextJ1 = j1 + dj1;
                        int nextJ2 = j2 + dj2;

                        if (nextJ1 >= 0 && nextJ1 < C && nextJ2 >= 0 && nextJ2 < C) {
                            bestNext = max(bestNext, dp[row + 1][nextJ1][nextJ2]);
                        }
                    }
                }

                dp[row][j1][j2] = current + bestNext;
            }
        }
    }

    return dp[0][0][C - 1];
}

int main() {
    ios::sync_with_stdio(false);
    cin.tie(nullptr);

    int T;
    if (!(cin >> T)) return 0;

    while (T--) {
        int R, C;
        cin >> R >> C;

        vector<vector<int>> grid(R, vector<int>(C));
        for (int i = 0; i < R; ++i) {
            for (int j = 0; j < C; ++j) {
                cin >> grid[i][j];
            }
        }

        cout << maximumChocolates(R, C, grid) << '\\n';
    }

    return 0;
}
`;
    const stdin = [
      '2',
      '3 4',
      '2 3 1 2',
      '3 4 2 2',
      '5 6 3 5',
      '2 2',
      '1 1',
      '1 2',
    ].join('\n');

    const res = runCppDPInterpreter(code, { stdin });
    expect(res.error).toBeUndefined();
    expect(res.stdout.trim().split('\n')).toEqual(['21', '5']);

    // Verify 3D tensor snapshots capture active write cell and cross-layer read dependencies
    const writeStepWithCrossLayerReads = res.trace.find((snap) => {
      const dp = snap.tensors?.['dp'];
      return (
        dp &&
        dp.layers === 3 &&
        dp.rows === 4 &&
        dp.cols === 4 &&
        dp.activeCell?.layer === 0 &&
        dp.activeCell?.r === 0 &&
        dp.activeCell?.c === 3 &&
        (dp.readCells || []).some((rc) => rc.layer === 1)
      );
    });
    expect(writeStepWithCrossLayerReads).toBeDefined();
    expect(writeStepWithCrossLayerReads?.tensors?.['dp']?.values[0][0][3]).toBe(21);
  });

  it('supports 3D compound assignment (+=) and C-style 3D fixed arrays', () => {
    const code = `
#include <iostream>
using namespace std;

int main() {
    int cube[2][2][2];
    cube[1][0][1] = 10;
    cube[1][0][1] += 7;
    cout << cube[1][0][1] << "\\n";
    return 0;
}
`;
    const res = runCppDPInterpreter(code);
    expect(res.error).toBeUndefined();
    expect(res.stdout.trim()).toBe('17');
    const lastSnap = res.trace[res.trace.length - 1];
    expect(lastSnap.tensors?.['cube']?.values[1][0][1]).toBe(17);
  });
});
