import { describe, it, expect } from 'vitest';
import { runCppDPInterpreter } from '../src/core/interpreter';

describe('STL Iterators, Multiset, and Competitive Programming C++ Support', () => {
  it('runs the exact user multiset + upper_bound + erase(it) Towers code accurately', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;

int main(){
	int n;
	cin>>n;
	vector<int>arr(n);
	for(int i=0;i<n;i++){
		cin>>arr[i];
	}
	multiset<int>mset;
	for(int i=0;i<n;i++){
		auto it = mset.upper_bound(arr[i]);
		if(it == mset.end()){
			mset.insert(arr[i]);
		}
		else{
			mset.erase(it);
			mset.insert(arr[i]);
		}
	}

	cout<<mset.size()<<"\\n";
}
`;
    // Case 1: 3 8 2 1 5 -> towers: [1, 5] => 2
    const res1 = runCppDPInterpreter(code, { stdin: '5\n3 8 2 1 5' });
    expect(res1.error).toBeUndefined();
    expect(res1.stdout.trim()).toBe('2');

    // Case 2: Duplicates test: 5 5 5 -> upper_bound(5) is end() each time -> 3 towers
    const res2 = runCppDPInterpreter(code, { stdin: '3\n5 5 5' });
    expect(res2.error).toBeUndefined();
    expect(res2.stdout.trim()).toBe('3');

    // Case 3: Duplicate replacement test: 5 5 2 -> multiset becomes [2, 5] (erase(it) removes only ONE 5!)
    const res3 = runCppDPInterpreter(code, { stdin: '3\n5 5 2' });
    expect(res3.error).toBeUndefined();
    expect(res3.stdout.trim()).toBe('2');
    const lastSnap = res3.trace[res3.trace.length - 1];
    expect(lastSnap.sets?.['mset']?.values).toEqual([2, 5]);
  });

  it('distinguishes multiset.erase(it) [one copy] from multiset.erase(val) [all copies]', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;
int main() {
    multiset<int> ms;
    ms.insert(10);
    ms.insert(10);
    ms.insert(10);
    ms.insert(20);
    auto it = ms.find(10);
    ms.erase(it);
    cout << "after erase(it): " << ms.count(10) << " size=" << ms.size() << "\\n";
    ms.erase(10);
    cout << "after erase(val): " << ms.count(10) << " size=" << ms.size() << "\\n";
    return 0;
}
`;
    const res = runCppDPInterpreter(code);
    expect(res.error).toBeUndefined();
    expect(res.stdout).toContain('after erase(it): 2 size=3');
    expect(res.stdout).toContain('after erase(val): 0 size=1');
  });

  it('supports ordered map iterators, find, lower_bound, upper_bound, prev, next, it->first/second', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;
int main() {
    map<int, int> mp;
    mp[30] = 3;
    mp[10] = 1;
    mp[20] = 2;
    auto it = mp.lower_bound(15);
    cout << it->first << ":" << it->second << "\\n";
    auto p = prev(it);
    cout << p->first << ":" << p->second << "\\n";
    auto n = next(it);
    cout << n->first << ":" << n->second << "\\n";
    ++it;
    cout << (it == n ? "same" : "diff") << "\\n";
    return 0;
}
`;
    const res = runCppDPInterpreter(code);
    expect(res.error).toBeUndefined();
    expect(res.stdout.trim().split('\n')).toEqual(['20:2', '10:1', '30:3', 'same']);
  });

  it('supports pass-by-reference (&) in functions and range-for loops', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;

void addTen(int &x);

void addTen(int &x) {
    x += 10;
}

int main() {
    int v = 5;
    addTen(v);
    vector<int> a(3);
    for (auto &x : a) cin >> x;
    for (auto &x : a) x *= 2;
    cout << v << " " << a[0] << " " << a[1] << " " << a[2] << "\\n";
    return 0;
}
`;
    const res = runCppDPInterpreter(code, { stdin: '4 7 9' });
    expect(res.error).toBeUndefined();
    expect(res.stdout.trim()).toBe('15 8 14 18');
  });

  it('supports while (cin >> x), switch/case, struct, lambda sort, mutable strings, and negative integer division', () => {
    const code = `
#include <bits/stdc++.h>
using namespace std;

struct Item {
    int id;
    int score;
};

int main() {
    int sum = 0, x;
    while (cin >> x) {
        switch (x % 2) {
            case 0: sum += x; break;
            default: sum += x * 10; break;
        }
    }

    vector<Item> items = {{1, 40}, {2, 10}, {3, 25}};
    sort(items.begin(), items.end(), [&](Item a, Item b) {
        return a.score < b.score;
    });

    string s = "abc";
    s[1] = 'Z';
    int negDiv = -3 / 2;

    cout << sum << " " << items[0].id << " " << s << " " << negDiv << "\\n";
    return 0;
}
`;
    const res = runCppDPInterpreter(code, { stdin: '2 3 4' });
    expect(res.error).toBeUndefined();
    // sum: 2 + 30 + 4 = 36, min score item id = 2, s = aZc, -3/2 = -1
    expect(res.stdout.trim()).toBe('36 2 aZc -1');
  });
});
