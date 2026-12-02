/**
 * C++ Lexer for DP Visualizer
 */

export type TokenType =
  | 'KEYWORD'
  | 'IDENTIFIER'
  | 'NUMBER'
  | 'STRING'
  | 'OPERATOR'
  | 'PUNCTUATION'
  | 'EOF';

export interface Token {
  type: TokenType;
  value: string;
  line: number;
  col: number;
  isChar?: boolean;
}

const KEYWORDS = new Set([
  'int',
  'long',
  'short',
  'signed',
  'unsigned',
  'double',
  'float',
  'char',
  'bool',
  'void',
  'auto',
  'string',
  'vector',
  'array',
  'bitset',
  'pair',
  'map',
  'unordered_map',
  'set',
  'unordered_set',
  'multiset',
  'priority_queue',
  'deque',
  'queue',
  'stack',
  'function',
  'if',
  'else',
  'switch',
  'case',
  'default',
  'for',
  'while',
  'do',
  'return',
  'break',
  'continue',
  'struct',
  'const',
  'constexpr',
  'static',
  'inline',
  'static_cast',
  'true',
  'false',
  'nullptr',
  'NULL',
  'cin',
  'cout',
  'endl',
  'max',
  'min',
  'swap',
  'memset',
  'sizeof',
]);

export function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  let line = 1;
  let col = 1;

  function peek(offset: number = 0): string {
    return pos + offset < source.length ? source[pos + offset] : '';
  }

  function advance(): string {
    const ch = source[pos++];
    if (ch === '\n') {
      line++;
      col = 1;
    } else {
      col++;
    }
    return ch;
  }

  while (pos < source.length) {
    const ch = peek();

    // Skip whitespace
    if (/\s/.test(ch)) {
      advance();
      continue;
    }

    // Single-line comment
    if (ch === '/' && peek(1) === '/') {
      while (pos < source.length && peek() !== '\n') {
        advance();
      }
      continue;
    }

    // Multi-line comment
    if (ch === '/' && peek(1) === '*') {
      advance();
      advance();
      while (pos < source.length) {
        if (peek() === '*' && peek(1) === '/') {
          advance();
          advance();
          break;
        }
        advance();
      }
      continue;
    }

    // Any remaining preprocessor directive
    if (ch === '#') {
      while (pos < source.length && peek() !== '\n') {
        advance();
      }
      continue;
    }

    const startLine = line;
    const startCol = col;

    // String or character literal
    if (ch === '"' || ch === "'") {
      const quote = advance();
      let str = '';
      while (pos < source.length && peek() !== quote) {
        if (peek() === '\\') {
          advance();
          const esc = advance();
          if (esc === 'n') str += '\n';
          else if (esc === 't') str += '\t';
          else if (esc === 'r') str += '\r';
          else if (esc === '0') str += '\0';
          else str += esc;
        } else {
          str += advance();
        }
      }
      if (pos < source.length && peek() === quote) {
        advance();
      }
      tokens.push({
        type: 'STRING',
        value: str,
        line: startLine,
        col: startCol,
        isChar: quote === "'",
      });
      continue;
    }

    // Number literal: hex (0x...), binary (0b...), decimal, scientific (1e9), digit separators (1'000), suffixes (LL, ULL)
    if (/\d/.test(ch)) {
      let numStr = '';
      if (ch === '0' && (peek(1) === 'x' || peek(1) === 'X')) {
        numStr += advance();
        numStr += advance();
        while (pos < source.length && /[0-9a-fA-F']/.test(peek())) {
          const c = advance();
          if (c !== "'") numStr += c;
        }
      } else if (ch === '0' && (peek(1) === 'b' || peek(1) === 'B')) {
        numStr += advance();
        numStr += advance();
        while (pos < source.length && /[01']/.test(peek())) {
          const c = advance();
          if (c !== "'") numStr += c;
        }
      } else {
        while (pos < source.length && /[\d.']/.test(peek())) {
          const c = advance();
          if (c !== "'") numStr += c;
        }
        if (/[eE]/.test(peek())) {
          numStr += advance();
          if (peek() === '+' || peek() === '-') {
            numStr += advance();
          }
          while (pos < source.length && /[\d']/.test(peek())) {
            const c = advance();
            if (c !== "'") numStr += c;
          }
        }
      }
      // Consume integer/float suffixes: LL, ll, ULL, ull, L, l, U, u, f, F
      while (pos < source.length && /[uUlLfF]/.test(peek())) {
        advance();
      }
      tokens.push({ type: 'NUMBER', value: numStr, line: startLine, col: startCol });
      continue;
    }

    // Identifier or Keyword
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (pos < source.length && /[a-zA-Z0-9_]/.test(peek())) {
        ident += advance();
      }

      if (ident === 'using' && peek() === ' ') {
        while (pos < source.length && peek() !== ';') {
          advance();
        }
        if (peek() === ';') advance();
        continue;
      }
      if (ident === 'std' && peek() === ':' && peek(1) === ':') {
        advance();
        advance();
        continue;
      }

      const type: TokenType = KEYWORDS.has(ident) ? 'KEYWORD' : 'IDENTIFIER';
      tokens.push({ type, value: ident, line: startLine, col: startCol });
      continue;
    }

    // Three-character operators
    const threeChars = source.slice(pos, pos + 3);
    if (threeChars === '<<=' || threeChars === '>>=') {
      advance();
      advance();
      advance();
      tokens.push({ type: 'OPERATOR', value: threeChars, line: startLine, col: startCol });
      continue;
    }

    // Two-character operators
    const twoChars = source.slice(pos, pos + 2);
    if (
      [
        '==',
        '!=',
        '<=',
        '>=',
        '&&',
        '||',
        '++',
        '--',
        '+=',
        '-=',
        '*=',
        '/=',
        '%=',
        '&=',
        '|=',
        '^=',
        '<<',
        '>>',
        '->',
        '::',
      ].includes(twoChars)
    ) {
      advance();
      advance();
      tokens.push({ type: 'OPERATOR', value: twoChars, line: startLine, col: startCol });
      continue;
    }

    // Single-character operators
    if (['+', '-', '*', '/', '%', '<', '>', '=', '!', '&', '|', '^', '?', ':', '.', '~'].includes(ch)) {
      advance();
      tokens.push({ type: 'OPERATOR', value: ch, line: startLine, col: startCol });
      continue;
    }

    // Punctuation
    if (['(', ')', '{', '}', '[', ']', ';', ','].includes(ch)) {
      advance();
      tokens.push({ type: 'PUNCTUATION', value: ch, line: startLine, col: startCol });
      continue;
    }

    // Unrecognized character
    advance();
  }

  tokens.push({ type: 'EOF', value: '', line, col });
  return tokens;
}
