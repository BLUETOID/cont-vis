/**
 * C++ Preprocessor for Competitive Programming & Modern C++
 * Preserves exact 1-to-1 line numbering for editor/debugger synchronization.
 */

function replaceOutsideStrings(
  code: string,
  regex: RegExp,
  replacement: string | ((...args: any[]) => string)
): string {
  const stringRegex = /("(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*')/g;
  const parts = code.split(stringRegex);

  for (let i = 0; i < parts.length; i += 2) {
    parts[i] = (parts[i] as any).replaceAll(regex, replacement as any);
  }

  return parts.join('');
}

export function preprocessCpp(source: string): string {
  const lines = source.split('\n');
  const objectMacros = new Map<string, string>();
  const functionMacros: { name: string; params: string[]; body: string }[] = [];
  const typeAliases = new Map<string, string>();
  let hasDefineIntLongLong = false;

  // Standard competitive programming typedefs / aliases
  typeAliases.set('ll', 'long long');
  typeAliases.set('ull', 'unsigned long long');
  typeAliases.set('pii', 'pair<int, int>');
  typeAliases.set('pll', 'pair<long long, long long>');
  typeAliases.set('vi', 'vector<int>');
  typeAliases.set('vll', 'vector<long long>');
  typeAliases.set('vpii', 'vector<pair<int, int>>');

  const processedLines: string[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const trimmed = rawLine.trim();

    // 1. Preprocessor directives (#include, #pragma, #ifdef, #ifndef, #endif, #undef)
    if (
      trimmed.startsWith('#include') ||
      trimmed.startsWith('#pragma') ||
      trimmed.startsWith('#ifdef') ||
      trimmed.startsWith('#ifndef') ||
      trimmed.startsWith('#endif') ||
      trimmed.startsWith('#undef')
    ) {
      processedLines.push('');
      continue;
    }

    // 2. #define directives
    if (trimmed.startsWith('#define')) {
      const rest = trimmed.slice(7).trim();

      if (/^int\s+long\s+long\s*$/.test(rest)) {
        hasDefineIntLongLong = true;
        processedLines.push('');
        continue;
      }

      const fnMacroMatch = rest.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s+(.*)$/);
      if (fnMacroMatch) {
        const name = fnMacroMatch[1];
        const params = fnMacroMatch[2].split(',').map((p) => p.trim()).filter(Boolean);
        const body = fnMacroMatch[3].trim();
        functionMacros.push({ name, params, body });
        processedLines.push('');
        continue;
      }

      const objMacroMatch = rest.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s+(.*)$/);
      if (objMacroMatch) {
        const name = objMacroMatch[1];
        const replacement = objMacroMatch[2].trim();
        objectMacros.set(name, replacement);
        processedLines.push('');
        continue;
      }

      processedLines.push('');
      continue;
    }

    // 3. typedef declarations
    const typedefMatch = trimmed.match(/^typedef\s+(.+)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*;\s*$/);
    if (typedefMatch) {
      typeAliases.set(typedefMatch[2].trim(), typedefMatch[1].trim());
      processedLines.push('');
      continue;
    }

    // 4. using alias declarations
    const usingAliasMatch = trimmed.match(/^using\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.+)\s*;\s*$/);
    if (usingAliasMatch) {
      typeAliases.set(usingAliasMatch[1].trim(), usingAliasMatch[2].trim());
      processedLines.push('');
      continue;
    }

    // 5. using namespace std;
    if (/^using\s+namespace\s+std\s*;\s*$/.test(trimmed)) {
      processedLines.push('');
      continue;
    }

    processedLines.push(rawLine);
  }

  let code = processedLines.join('\n');

  if (hasDefineIntLongLong) {
    code = replaceOutsideStrings(code, /\b(signed|int32_t)\s+main\s*\(/g, 'int main(');
    code = replaceOutsideStrings(code, /\bint\b(?!\s*main\s*\()/g, 'long long');
  }

  // Common CP function macros
  code = replaceOutsideStrings(code, /\ball\s*\(\s*([^()]+)\s*\)/g, '($1).begin(), ($1).end()');
  code = replaceOutsideStrings(code, /\brall\s*\(\s*([^()]+)\s*\)/g, '($1).rbegin(), ($1).rend()');
  code = replaceOutsideStrings(code, /\bsz\s*\(\s*([^()]+)\s*\)/g, '(int)(($1).size())');

  // Custom function macros
  for (const fn of functionMacros) {
    if (fn.name === 'all' || fn.name === 'rall' || fn.name === 'sz') continue;
    const regex = new RegExp(`\\b${fn.name}\\s*\\(([^)]*)\\)`, 'g');
    code = replaceOutsideStrings(code, regex, (_fullMatch: string, argsStr: string) => {
      const args = argsStr.split(',').map((a) => a.trim());
      let body = fn.body;
      for (let i = 0; i < fn.params.length; i++) {
        const param = fn.params[i];
        const arg = args[i] || '';
        body = body.replace(new RegExp(`\\b${param}\\b`, 'g'), arg);
      }
      return body;
    });
  }

  // Object macros
  for (const [name, replacement] of objectMacros.entries()) {
    const regex = new RegExp(`\\b${name}\\b`, 'g');
    code = replaceOutsideStrings(code, regex, replacement);
  }

  // Standard <climits> constants if not overridden by user macros
  const stdConstants: [string, string][] = [
    ['INT_MAX', '2147483647'],
    ['INT_MIN', '(-2147483648)'],
    ['LLONG_MAX', '9007199254740991'],
    ['LLONG_MIN', '(-9007199254740991)'],
  ];
  for (const [cname, cval] of stdConstants) {
    if (!objectMacros.has(cname)) {
      code = replaceOutsideStrings(code, new RegExp(`\\b${cname}\\b`, 'g'), cval);
    }
  }

  // Type aliases (apply longest aliases first to avoid partial collisions)
  const sortedAliases = Array.from(typeAliases.entries()).sort((a, b) => b[0].length - a[0].length);
  for (const [alias, targetType] of sortedAliases) {
    const regex = new RegExp(`\\b${alias}\\b`, 'g');
    code = replaceOutsideStrings(code, regex, targetType);
  }

  return code;
}
