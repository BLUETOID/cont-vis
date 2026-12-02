/**
 * Recursive Descent C++ Parser for DP Visualizer
 * Supports competitive programming C++: STL templates, structs, forward declarations,
 * switch/case, range-for with references, lambdas, static_cast, and compound assignments.
 */

import type { Token, TokenType } from './lexer';
import type {
  BaseASTNode,
  ProgramNode,
  FunctionDeclNode,
  FunctionParam,
  StructDeclNode,
  BlockStatementNode,
  VariableDeclNode,
  VariableDeclarator,
  IfStatementNode,
  SwitchStatementNode,
  SwitchCaseClause,
  WhileStatementNode,
  DoWhileStatementNode,
  ForStatementNode,
  RangeForStatementNode,
  ReturnStatementNode,
  BreakStatementNode,
  ContinueStatementNode,
  ExpressionStatementNode,
  AssignmentStatementNode,
  CompoundAssignmentStatementNode,
  IndexAssignmentStatementNode,
  MemberAssignmentStatementNode,
  TieAssignmentStatementNode,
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
  EmptyStatementNode,
} from './ast';

const KNOWN_TYPE_NAMES = new Set([
  'int',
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
  'stack',
  'queue',
  'deque',
  'priority_queue',
  'function',
  'char',
  'float',
  'double',
  'TreeNode',
  'Node',
  'll',
  'ull',
  'pii',
  'pll',
  'vi',
  'vll',
  'vpii',
  'int32_t',
  'int64_t',
  'uint32_t',
  'uint64_t',
  'size_t',
]);

export class Parser {
  private tokens: Token[];
  private current: number = 0;
  private customTypes: Set<string> = new Set();

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset: number = 0): Token {
    return this.tokens[this.current + offset] || { type: 'EOF', value: '', line: 0, col: 0 };
  }

  private previous(): Token {
    return this.tokens[this.current - 1];
  }

  private isAtEnd(): boolean {
    return this.peek().type === 'EOF';
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.current++;
    return this.previous();
  }

  private check(type: TokenType, value?: string): boolean {
    if (this.isAtEnd()) return false;
    const token = this.peek();
    if (token.type !== type) return false;
    if (value !== undefined && value !== '' && token.value !== value) return false;
    return true;
  }

  private match(type: TokenType, ...values: string[]): boolean {
    if (this.isAtEnd()) return false;
    const token = this.peek();
    if (token.type !== type) return false;
    if (values.length === 0) {
      this.advance();
      return true;
    }
    for (const val of values) {
      if (token.value === val) {
        this.advance();
        return true;
      }
    }
    return false;
  }

  private consume(type: TokenType, value: string, message: string): Token {
    if (this.check(type, value)) return this.advance();
    const token = this.peek();
    throw new Error(`Parse error at line ${token.line}: ${message}. Found '${token.value}'`);
  }

  public parseProgram(): ProgramNode {
    const body: BaseASTNode[] = [];
    const startLine = this.peek().line;

    while (!this.isAtEnd()) {
      const decl = this.parseTopLevelDeclaration();
      if (decl) {
        body.push(decl);
      }
    }

    return {
      type: 'Program',
      line: startLine,
      body,
    };
  }

  private parseTopLevelDeclaration(): BaseASTNode | null {
    if (this.match('PUNCTUATION', ';')) {
      return null;
    }

    // Struct declaration
    if (this.match('KEYWORD', 'struct')) {
      return this.parseStructDeclaration(this.previous().line);
    }

    // Function, forward declaration, or Global Variable
    const typeStr = this.parseType();
    if (!typeStr) {
      return this.parseStatement();
    }

    const nameToken = this.consume('IDENTIFIER', '', 'Expected name after type');
    const name = nameToken.value;

    let isFunctionDef = false;
    let isFunctionProto = false;
    if (this.check('PUNCTUATION', '(')) {
      let depth = 0;
      for (let i = this.current; i < this.tokens.length; i++) {
        if (this.tokens[i].value === '(') depth++;
        else if (this.tokens[i].value === ')') {
          depth--;
          if (depth === 0) {
            const nextVal = this.tokens[i + 1]?.value;
            if (nextVal === '{') {
              isFunctionDef = true;
            } else if (nextVal === ';') {
              // Distinguish `int foo(int x);` prototype from `vector<int> v(n);` constructor
              const inside = this.tokens[this.current + 1];
              const looksLikeProto =
                inside?.value === ')' ||
                (inside &&
                  (KNOWN_TYPE_NAMES.has(inside.value) ||
                    this.customTypes.has(inside.value) ||
                    ['const', 'long', 'unsigned', 'signed', 'short'].includes(inside.value)));
              if (looksLikeProto && !typeStr.startsWith('vector') && !typeStr.startsWith('string')) {
                isFunctionProto = true;
              }
            }
            break;
          }
        }
      }
    }

    if (isFunctionProto) {
      // Skip function forward declaration cleanly
      this.advance(); // '('
      let depth = 1;
      while (!this.isAtEnd() && depth > 0) {
        const t = this.advance();
        if (t.value === '(') depth++;
        else if (t.value === ')') depth--;
      }
      this.match('PUNCTUATION', ';');
      return null;
    }

    if (isFunctionDef) {
      return this.parseFunctionDeclaration(typeStr, name, nameToken.line);
    }

    return this.parseVariableDeclarationRest(typeStr, name, nameToken.line);
  }

  private parseStructDeclaration(line: number): StructDeclNode {
    const name = this.consume('IDENTIFIER', '', 'Expected struct name').value;
    this.customTypes.add(name);
    this.consume('PUNCTUATION', '{', "Expected '{' after struct name");

    const members: { type: string; name: string; defaultValue?: BaseASTNode }[] = [];
    while (!this.check('PUNCTUATION', '}') && !this.isAtEnd()) {
      if (this.match('PUNCTUATION', ';')) continue;
      const memberType = this.parseType();
      if (!memberType) {
        // Skip unsupported struct method/constructor tokens until next ';' or '}'
        if (this.check('PUNCTUATION', '{')) {
          this.parseBlockStatement();
        } else {
          this.advance();
        }
        continue;
      }
      do {
        const mName = this.consume('IDENTIFIER', '', 'Expected struct member name').value;
        let defaultValue: BaseASTNode | undefined;
        if (this.match('OPERATOR', '=')) {
          defaultValue = this.parseExpression();
        }
        members.push({ type: memberType, name: mName, defaultValue });
      } while (this.match('PUNCTUATION', ','));
      this.consume('PUNCTUATION', ';', "Expected ';' after struct member");
    }

    this.consume('PUNCTUATION', '}', "Expected '}' after struct body");
    this.match('PUNCTUATION', ';');

    return {
      type: 'StructDeclaration',
      name,
      members,
      line,
    };
  }

  private parseType(): string | null {
    const savedStart = this.current;
    while (this.match('KEYWORD', 'const', 'constexpr', 'static', 'inline')) {}

    const token = this.peek();
    if (!token || token.type === 'EOF') {
      this.current = savedStart;
      return null;
    }

    if (token.value === 'long') {
      this.advance();
      let typeName = 'long';
      if (this.peek().value === 'long') {
        this.advance();
        typeName = 'long long';
        if (this.peek().value === 'int') {
          this.advance();
          typeName = 'long long int';
        }
      } else if (this.peek().value === 'int') {
        this.advance();
        typeName = 'long int';
      } else if (this.peek().value === 'double') {
        this.advance();
        typeName = 'long double';
      }
      return this.parseTypeSuffix(typeName);
    }

    if (token.value === 'unsigned') {
      this.advance();
      let typeName = 'unsigned';
      if (this.peek().value === 'long') {
        this.advance();
        typeName = 'unsigned long';
        if (this.peek().value === 'long') {
          this.advance();
          typeName = 'unsigned long long';
          if (this.peek().value === 'int') {
            this.advance();
            typeName = 'unsigned long long int';
          }
        } else if (this.peek().value === 'int') {
          this.advance();
          typeName = 'unsigned long int';
        }
      } else if (this.peek().value === 'int') {
        this.advance();
        typeName = 'unsigned int';
      } else if (this.peek().value === 'short') {
        this.advance();
        typeName = 'unsigned short';
      } else if (this.peek().value === 'char') {
        this.advance();
        typeName = 'unsigned char';
      }
      return this.parseTypeSuffix(typeName);
    }

    if (token.value === 'signed') {
      this.advance();
      let typeName = 'signed';
      if (this.peek().value === 'int') {
        this.advance();
        typeName = 'signed int';
      } else if (this.peek().value === 'char') {
        this.advance();
        typeName = 'signed char';
      }
      return this.parseTypeSuffix(typeName);
    }

    if (token.value === 'short') {
      this.advance();
      let typeName = 'short';
      if (this.peek().value === 'int') {
        this.advance();
        typeName = 'short int';
      }
      return this.parseTypeSuffix(typeName);
    }

    if (KNOWN_TYPE_NAMES.has(token.value) || this.customTypes.has(token.value)) {
      this.advance();
      return this.parseTypeSuffix(token.value);
    }

    this.current = savedStart;
    return null;
  }

  private parseTemplateAngleBrackets(): string {
    let nested = 1;
    let inner = '<';
    while (!this.isAtEnd() && nested > 0) {
      const t = this.advance();
      if (t.value === '<') {
        nested++;
        inner += '<';
      } else if (t.value === '>') {
        nested--;
        inner += '>';
      } else if (t.value === '>>') {
        nested -= 2;
        inner += '>>';
      } else {
        inner += t.value;
      }
    }
    return inner;
  }

  private parseTypeSuffix(typeName: string): string {
    if (this.match('OPERATOR', '<')) {
      typeName += this.parseTemplateAngleBrackets();
    }

    // Handle trailing ::iterator / ::const_iterator / ::reverse_iterator
    if (this.match('OPERATOR', '::')) {
      const sub = this.consume('IDENTIFIER', '', 'Expected member type after ::').value;
      typeName += `::${sub}`;
    }

    while (this.match('KEYWORD', 'const')) {}
    while (this.match('OPERATOR', '&', '*')) {
      typeName += this.previous().value;
    }

    return typeName;
  }

  private parseFunctionDeclaration(
    returnType: string,
    name: string,
    line: number
  ): FunctionDeclNode {
    this.consume('PUNCTUATION', '(', "Expected '(' for function parameters");
    const params: FunctionParam[] = [];

    if (!this.check('PUNCTUATION', ')')) {
      do {
        const paramType = this.parseType();
        if (!paramType) throw new Error(`Expected parameter type at line ${this.peek().line}`);
        const isRef = paramType.endsWith('&');
        const paramName = this.consume('IDENTIFIER', '', 'Expected parameter name').value;
        let defaultValue: BaseASTNode | undefined;
        if (this.match('OPERATOR', '=')) {
          defaultValue = this.parseExpression();
        }
        params.push({ type: paramType, name: paramName, isRef, defaultValue });
      } while (this.match('PUNCTUATION', ','));
    }

    this.consume('PUNCTUATION', ')', "Expected ')' after parameters");
    const body = this.parseBlockStatement();

    return {
      type: 'FunctionDeclaration',
      returnType,
      name,
      params,
      body,
      line,
    };
  }

  private parseVariableDeclarationRest(
    varType: string,
    name: string,
    line: number
  ): VariableDeclNode {
    const dimSizes: BaseASTNode[] = [];
    let isArray = false;

    while (this.match('PUNCTUATION', '[')) {
      isArray = true;
      let sizeExpr: BaseASTNode | undefined;
      if (!this.check('PUNCTUATION', ']')) {
        sizeExpr = this.parseExpression();
      }
      this.consume('PUNCTUATION', ']', "Expected ']' for array size");
      if (sizeExpr) {
        dimSizes.push(sizeExpr);
      }
    }

    let constructorArgs: BaseASTNode[] | undefined;
    if (this.match('PUNCTUATION', '(')) {
      constructorArgs = [];
      if (!this.check('PUNCTUATION', ')')) {
        do {
          constructorArgs.push(this.parseExpression());
        } while (this.match('PUNCTUATION', ','));
      }
      this.consume('PUNCTUATION', ')', "Expected ')' after constructor arguments");
    }

    let initializer: BaseASTNode | undefined;
    if (this.match('OPERATOR', '=')) {
      initializer = this.parseExpression();
    } else if (this.check('PUNCTUATION', '{')) {
      initializer = this.parseExpression();
    }

    const declarations: VariableDeclarator[] = [
      {
        name,
        isArray,
        arraySize: dimSizes[0],
        dimSizes: dimSizes.length > 0 ? dimSizes : undefined,
        initializer,
        constructorArgs,
      },
    ];

    while (this.match('PUNCTUATION', ',')) {
      while (this.match('OPERATOR', '*', '&')) {}
      const nextName = this.consume('IDENTIFIER', '', 'Expected variable name after comma').value;
      const nextDimSizes: BaseASTNode[] = [];
      let nextIsArray = false;
      while (this.match('PUNCTUATION', '[')) {
        nextIsArray = true;
        let sExpr: BaseASTNode | undefined;
        if (!this.check('PUNCTUATION', ']')) {
          sExpr = this.parseExpression();
        }
        this.consume('PUNCTUATION', ']', "Expected ']'");
        if (sExpr) nextDimSizes.push(sExpr);
      }
      let nextConstructorArgs: BaseASTNode[] | undefined;
      if (this.match('PUNCTUATION', '(')) {
        nextConstructorArgs = [];
        if (!this.check('PUNCTUATION', ')')) {
          do {
            nextConstructorArgs.push(this.parseExpression());
          } while (this.match('PUNCTUATION', ','));
        }
        this.consume('PUNCTUATION', ')', "Expected ')' after constructor arguments");
      }
      let nextInit: BaseASTNode | undefined;
      if (this.match('OPERATOR', '=')) {
        nextInit = this.parseExpression();
      } else if (this.check('PUNCTUATION', '{')) {
        nextInit = this.parseExpression();
      }
      declarations.push({
        name: nextName,
        isArray: nextIsArray,
        arraySize: nextDimSizes[0],
        dimSizes: nextDimSizes.length > 0 ? nextDimSizes : undefined,
        initializer: nextInit,
        constructorArgs: nextConstructorArgs,
      });
    }

    this.consume('PUNCTUATION', ';', "Expected ';' after variable declaration");

    return {
      type: 'VariableDeclaration',
      varType,
      name,
      isArray,
      arraySize: dimSizes[0],
      dimSizes: dimSizes.length > 0 ? dimSizes : undefined,
      constructorArgs,
      initializer,
      declarations,
      line,
    };
  }

  private parseBlockStatement(): BlockStatementNode {
    const startLine = this.peek().line;
    this.consume('PUNCTUATION', '{', "Expected '{'");
    const body: BaseASTNode[] = [];

    while (!this.check('PUNCTUATION', '}') && !this.isAtEnd()) {
      body.push(this.parseStatement());
    }

    this.consume('PUNCTUATION', '}', "Expected '}'");
    return {
      type: 'BlockStatement',
      body,
      line: startLine,
    };
  }

  private parseStatement(): BaseASTNode {
    const token = this.peek();

    if (this.check('PUNCTUATION', '{')) {
      return this.parseBlockStatement();
    }

    if (this.match('PUNCTUATION', ';')) {
      return { type: 'EmptyStatement', line: token.line } as EmptyStatementNode;
    }

    if (this.match('KEYWORD', 'struct')) {
      return this.parseStructDeclaration(token.line);
    }

    if (this.match('KEYWORD', 'if')) {
      return this.parseIfStatement(token.line);
    }

    if (this.match('KEYWORD', 'switch')) {
      return this.parseSwitchStatement(token.line);
    }

    if (this.match('KEYWORD', 'while')) {
      return this.parseWhileStatement(token.line);
    }

    if (this.match('KEYWORD', 'do')) {
      return this.parseDoWhileStatement(token.line);
    }

    if (this.match('KEYWORD', 'for')) {
      return this.parseForStatement(token.line);
    }

    if (this.match('KEYWORD', 'return')) {
      let argument: BaseASTNode | undefined;
      if (!this.check('PUNCTUATION', ';')) {
        argument = this.parseExpression();
      }
      this.consume('PUNCTUATION', ';', "Expected ';' after return");
      return {
        type: 'ReturnStatement',
        argument,
        line: token.line,
      } as ReturnStatementNode;
    }

    if (this.match('KEYWORD', 'break')) {
      this.consume('PUNCTUATION', ';', "Expected ';' after break");
      return { type: 'BreakStatement', line: token.line } as BreakStatementNode;
    }

    if (this.match('KEYWORD', 'continue')) {
      this.consume('PUNCTUATION', ';', "Expected ';' after continue");
      return { type: 'ContinueStatement', line: token.line } as ContinueStatementNode;
    }

    // Variable declaration inside block (ensure it's not a functional cast expression like `int(x);`)
    const savedPos = this.current;
    const typeStr = this.parseType();
    if (typeStr) {
      if (this.match('PUNCTUATION', '[')) {
        const bindings: string[] = [];
        do {
          bindings.push(this.consume('IDENTIFIER', '', 'Expected identifier in structured binding').value);
        } while (this.match('PUNCTUATION', ','));
        this.consume('PUNCTUATION', ']', "Expected ']' in structured binding");
        this.consume('OPERATOR', '=', "Expected '=' in structured binding declaration");
        const initializer = this.parseExpression();
        this.consume('PUNCTUATION', ';', "Expected ';' after structured binding declaration");
        return {
          type: 'VariableDeclaration',
          varType: typeStr,
          name: bindings.join('_'),
          bindings,
          initializer,
          line: token.line,
        } as VariableDeclNode;
      }
      if (this.check('IDENTIFIER')) {
        const name = this.advance().value;
        return this.parseVariableDeclarationRest(typeStr, name, token.line);
      }
      // Rewind if followed by '(' or operator (e.g. `void(x);` or `string::npos`)
      this.current = savedPos;
    }

    return this.parseExpressionOrAssignmentStatement();
  }

  private parseIfStatement(line: number): IfStatementNode {
    this.consume('PUNCTUATION', '(', "Expected '(' after 'if'");
    const condition = this.parseExpression();
    this.consume('PUNCTUATION', ')', "Expected ')' after condition");

    const consequent = this.parseStatement();
    let alternate: BaseASTNode | undefined;
    if (this.match('KEYWORD', 'else')) {
      alternate = this.parseStatement();
    }

    return {
      type: 'IfStatement',
      condition,
      consequent,
      alternate,
      line,
    };
  }

  private parseSwitchStatement(line: number): SwitchStatementNode {
    this.consume('PUNCTUATION', '(', "Expected '(' after 'switch'");
    const discriminant = this.parseExpression();
    this.consume('PUNCTUATION', ')', "Expected ')' after switch expression");
    this.consume('PUNCTUATION', '{', "Expected '{' for switch body");

    const cases: SwitchCaseClause[] = [];
    while (!this.check('PUNCTUATION', '}') && !this.isAtEnd()) {
      const clauseLine = this.peek().line;
      let test: BaseASTNode | null = null;
      if (this.match('KEYWORD', 'case')) {
        test = this.parseExpression();
        this.consume('OPERATOR', ':', "Expected ':' after case value");
      } else if (this.match('KEYWORD', 'default')) {
        test = null;
        this.consume('OPERATOR', ':', "Expected ':' after default");
      } else {
        throw new Error(`Expected 'case' or 'default' inside switch at line ${clauseLine}`);
      }

      const consequent: BaseASTNode[] = [];
      while (
        !this.isAtEnd() &&
        !this.check('PUNCTUATION', '}') &&
        !this.check('KEYWORD', 'case') &&
        !this.check('KEYWORD', 'default')
      ) {
        consequent.push(this.parseStatement());
      }
      cases.push({ test, consequent, line: clauseLine });
    }

    this.consume('PUNCTUATION', '}', "Expected '}' after switch body");
    return {
      type: 'SwitchStatement',
      discriminant,
      cases,
      line,
    };
  }

  private parseWhileStatement(line: number): WhileStatementNode {
    this.consume('PUNCTUATION', '(', "Expected '(' after 'while'");
    const condition = this.parseExpression();
    this.consume('PUNCTUATION', ')', "Expected ')' after condition");
    const body = this.parseStatement();
    return {
      type: 'WhileStatement',
      condition,
      body,
      line,
    };
  }

  private parseDoWhileStatement(line: number): DoWhileStatementNode {
    const body = this.parseStatement();
    this.consume('KEYWORD', 'while', "Expected 'while' after do body");
    this.consume('PUNCTUATION', '(', "Expected '(' after 'while'");
    const condition = this.parseExpression();
    this.consume('PUNCTUATION', ')', "Expected ')' after condition");
    this.consume('PUNCTUATION', ';', "Expected ';' after do-while condition");
    return {
      type: 'DoWhileStatement',
      body,
      condition,
      line,
    };
  }

  private parseForStatement(line: number): ForStatementNode | RangeForStatementNode {
    this.consume('PUNCTUATION', '(', "Expected '(' after 'for'");

    const savedPos = this.current;
    const typeStr = this.parseType();
    if (typeStr) {
      const isRef = typeStr.endsWith('&');
      if (this.match('PUNCTUATION', '[')) {
        const bindings: string[] = [];
        do {
          bindings.push(this.consume('IDENTIFIER', '', 'Expected identifier in structured binding').value);
        } while (this.match('PUNCTUATION', ','));
        this.consume('PUNCTUATION', ']', "Expected ']' in structured binding");
        if (this.match('OPERATOR', ':')) {
          const iterable = this.parseExpression();
          this.consume('PUNCTUATION', ')', "Expected ')' after range-for iterable");
          const body = this.parseStatement();
          return {
            type: 'RangeForStatement',
            varType: typeStr,
            isRef,
            bindings,
            iterable,
            body,
            line,
          };
        }
      } else if (this.check('IDENTIFIER')) {
        const varName = this.advance().value;
        if (this.match('OPERATOR', ':')) {
          const iterable = this.parseExpression();
          this.consume('PUNCTUATION', ')', "Expected ')' after range-for iterable");
          const body = this.parseStatement();
          return {
            type: 'RangeForStatement',
            varType: typeStr,
            isRef,
            varName,
            iterable,
            body,
            line,
          };
        }
      }
    }
    this.current = savedPos;

    let init: BaseASTNode | undefined;
    if (!this.match('PUNCTUATION', ';')) {
      const initType = this.parseType();
      if (initType) {
        const name = this.consume('IDENTIFIER', '', 'Expected variable name in for init').value;
        init = this.parseVariableDeclarationRest(initType, name, line);
      } else {
        init = this.parseExpressionOrAssignmentStatement();
      }
    }

    let condition: BaseASTNode | undefined;
    if (!this.check('PUNCTUATION', ';')) {
      condition = this.parseExpression();
    }
    this.consume('PUNCTUATION', ';', "Expected ';' after for loop condition");

    let update: BaseASTNode | undefined;
    if (!this.check('PUNCTUATION', ')')) {
      const updates: BaseASTNode[] = [];
      do {
        updates.push(this.parseAssignmentExpression());
      } while (this.match('PUNCTUATION', ','));
      update =
        updates.length === 1
          ? updates[0]
          : ({
              type: 'SequenceExpression',
              expressions: updates,
              line: updates[0].line,
            } as SequenceExpressionNode);
    }
    this.consume('PUNCTUATION', ')', "Expected ')' after for loop update");

    const body = this.parseStatement();
    return {
      type: 'ForStatement',
      init,
      condition,
      update,
      body,
      line,
    };
  }

  private parseExpressionOrAssignmentStatement(): BaseASTNode {
    const first = this.parseAssignmentExpression();
    if (this.match('PUNCTUATION', ',')) {
      const exprs: BaseASTNode[] = [first];
      do {
        exprs.push(this.parseAssignmentExpression());
      } while (this.match('PUNCTUATION', ','));
      this.consume('PUNCTUATION', ';', "Expected ';' after expression");
      return {
        type: 'SequenceExpression',
        expressions: exprs,
        line: first.line,
      } as SequenceExpressionNode;
    }

    this.consume('PUNCTUATION', ';', "Expected ';' after expression");
    if (first.type.endsWith('Statement')) {
      return first;
    }
    return {
      type: 'ExpressionStatement',
      expression: first,
      line: first.line,
    } as ExpressionStatementNode;
  }

  public parseExpression(): BaseASTNode {
    return this.parseConditional();
  }

  private parseAssignmentExpression(): BaseASTNode {
    const expr = this.parseExpression();

    if (
      this.match(
        'OPERATOR',
        '=',
        '+=',
        '-=',
        '*=',
        '/=',
        '%=',
        '&=',
        '|=',
        '^=',
        '<<=',
        '>>='
      )
    ) {
      const op = this.previous().value;
      const value = this.parseAssignmentExpression();

      if (expr.type === 'Identifier') {
        if (op === '=') {
          return {
            type: 'AssignmentStatement',
            target: (expr as IdentifierNode).name,
            value,
            line: expr.line,
          } as AssignmentStatementNode;
        }
        return {
          type: 'CompoundAssignmentStatement',
          target: expr,
          operator: op,
          value,
          line: expr.line,
        } as CompoundAssignmentStatementNode;
      }

      if (
        expr.type === 'CallExpression' &&
        (expr as CallExpressionNode).callee === 'tie'
      ) {
        const vars = (expr as CallExpressionNode).args.map((a: any) =>
          a.type === 'Identifier' ? (a as IdentifierNode).name : 'ignore'
        );
        return {
          type: 'TieAssignmentStatement',
          variables: vars,
          value,
          line: expr.line,
        } as TieAssignmentStatementNode;
      }

      if (expr.type === 'MemberAccessExpression') {
        if (op === '=') {
          const mem = expr as MemberAccessExpressionNode;
          return {
            type: 'MemberAssignmentStatement',
            object: mem.object,
            property: mem.property,
            value,
            line: expr.line,
          } as MemberAssignmentStatementNode;
        }
        return {
          type: 'CompoundAssignmentStatement',
          target: expr,
          operator: op,
          value,
          line: expr.line,
        } as CompoundAssignmentStatementNode;
      }

      if (expr.type === 'IndexAccessExpression') {
        const indices: BaseASTNode[] = [];
        let curr: BaseASTNode = expr;
        while (curr.type === 'IndexAccessExpression') {
          const idxAccess = curr as IndexAccessExpressionNode;
          indices.unshift(idxAccess.index);
          curr = idxAccess.array;
        }
        return {
          type: 'IndexAssignmentStatement',
          array: curr,
          indices,
          value,
          operator: op,
          line: expr.line,
        } as IndexAssignmentStatementNode;
      }

      // Dereference assignment: *it = val
      if (expr.type === 'UnaryExpression' && (expr as UnaryExpressionNode).operator === '*') {
        return {
          type: 'CompoundAssignmentStatement',
          target: expr,
          operator: op,
          value,
          line: expr.line,
        } as CompoundAssignmentStatementNode;
      }
    }

    return expr;
  }

  private parseConditional(): BaseASTNode {
    let expr = this.parseLogicalOr();
    if (this.match('OPERATOR', '?')) {
      const consequent = this.parseExpression();
      this.consume('OPERATOR', ':', "Expected ':' in conditional expression");
      const alternate = this.parseConditional();
      expr = {
        type: 'ConditionalExpression',
        condition: expr,
        consequent,
        alternate,
        line: expr.line,
      } as ConditionalExpressionNode;
    }
    return expr;
  }

  private parseLogicalOr(): BaseASTNode {
    let expr = this.parseLogicalAnd();
    while (this.match('OPERATOR', '||')) {
      const op = this.previous().value;
      const right = this.parseLogicalAnd();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseLogicalAnd(): BaseASTNode {
    let expr = this.parseBitwiseOr();
    while (this.match('OPERATOR', '&&')) {
      const op = this.previous().value;
      const right = this.parseBitwiseOr();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseBitwiseOr(): BaseASTNode {
    let expr = this.parseBitwiseXor();
    while (this.match('OPERATOR', '|')) {
      const op = this.previous().value;
      const right = this.parseBitwiseXor();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseBitwiseXor(): BaseASTNode {
    let expr = this.parseBitwiseAnd();
    while (this.match('OPERATOR', '^')) {
      const op = this.previous().value;
      const right = this.parseBitwiseAnd();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseBitwiseAnd(): BaseASTNode {
    let expr = this.parseEquality();
    while (this.match('OPERATOR', '&')) {
      const op = this.previous().value;
      const right = this.parseEquality();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseEquality(): BaseASTNode {
    let expr = this.parseRelational();
    while (this.match('OPERATOR', '==', '!=')) {
      const op = this.previous().value;
      const right = this.parseRelational();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseRelational(): BaseASTNode {
    let expr = this.parseShift();
    while (this.match('OPERATOR', '<', '<=', '>', '>=')) {
      const op = this.previous().value;
      const right = this.parseShift();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseShift(): BaseASTNode {
    let expr = this.parseAdditive();
    while (this.match('OPERATOR', '<<', '>>')) {
      const op = this.previous().value;
      const right = this.parseAdditive();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseAdditive(): BaseASTNode {
    let expr = this.parseMultiplicative();
    while (this.match('OPERATOR', '+', '-')) {
      const op = this.previous().value;
      const right = this.parseMultiplicative();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseMultiplicative(): BaseASTNode {
    let expr = this.parseUnary();
    while (this.match('OPERATOR', '*', '/', '%')) {
      const op = this.previous().value;
      const right = this.parseUnary();
      expr = {
        type: 'BinaryExpression',
        operator: op,
        left: expr,
        right,
        line: expr.line,
      } as BinaryExpressionNode;
    }
    return expr;
  }

  private parseUnary(): BaseASTNode {
    // static_cast<T>(expr)
    if (this.match('KEYWORD', 'static_cast')) {
      const line = this.previous().line;
      this.consume('OPERATOR', '<', "Expected '<' after static_cast");
      const rawInner = this.parseTemplateAngleBrackets();
      const targetType = rawInner.slice(1, -1).trim();
      this.consume('PUNCTUATION', '(', "Expected '(' after static_cast<T>");
      const argument = this.parseExpression();
      this.consume('PUNCTUATION', ')', "Expected ')' after static_cast argument");
      return {
        type: 'TypeCastExpression',
        targetType,
        argument,
        line,
      } as TypeCastExpressionNode;
    }

    // C-style type cast: (int)x, (long long)x, (double)x
    if (this.check('PUNCTUATION', '(')) {
      const savedPos = this.current;
      this.advance();
      const castType = this.parseType();
      if (castType && this.match('PUNCTUATION', ')')) {
        const arg = this.parseUnary();
        return {
          type: 'TypeCastExpression',
          targetType: castType,
          argument: arg,
          line: this.previous().line,
        } as TypeCastExpressionNode;
      }
      this.current = savedPos;
    }

    // sizeof(...)
    if (this.match('KEYWORD', 'sizeof') || this.match('IDENTIFIER', 'sizeof')) {
      this.consume('PUNCTUATION', '(', "Expected '(' after sizeof");
      let depth = 1;
      while (!this.isAtEnd() && depth > 0) {
        const t = this.advance();
        if (t.value === '(') depth++;
        else if (t.value === ')') depth--;
      }
      return {
        type: 'Literal',
        value: 4,
        raw: '4',
        line: this.previous().line,
      } as LiteralNode;
    }

    if (this.match('OPERATOR', '!', '-', '+', '~', '*', '&')) {
      const op = this.previous().value;
      const arg = this.parseUnary();
      return {
        type: 'UnaryExpression',
        operator: op,
        argument: arg,
        prefix: true,
        line: this.previous().line,
      } as UnaryExpressionNode;
    }

    if (this.match('OPERATOR', '++', '--')) {
      const op = this.previous().value as '++' | '--';
      const arg = this.parseUnary();
      return {
        type: 'UpdateExpression',
        operator: op,
        argument: arg,
        prefix: true,
        line: this.previous().line,
      } as UpdateExpressionNode;
    }

    return this.parsePostfix();
  }

  private parsePostfix(): BaseASTNode {
    let expr = this.parsePrimary();

    while (true) {
      if (this.match('OPERATOR', '.', '->', '::')) {
        const prop = this.consume('IDENTIFIER', '', 'Expected property name').value;
        if (this.match('PUNCTUATION', '(')) {
          const args: BaseASTNode[] = [];
          if (!this.check('PUNCTUATION', ')')) {
            do {
              args.push(this.parseExpression());
            } while (this.match('PUNCTUATION', ','));
          }
          this.consume('PUNCTUATION', ')', "Expected ')' after method arguments");
          expr = {
            type: 'MemberCallExpression',
            object: expr,
            method: prop,
            args,
            line: expr.line,
          } as MemberCallExpressionNode;
        } else {
          expr = {
            type: 'MemberAccessExpression',
            object: expr,
            property: prop,
            line: expr.line,
          } as MemberAccessExpressionNode;
        }
        continue;
      }

      if (this.match('PUNCTUATION', '[')) {
        const index = this.parseExpression();
        this.consume('PUNCTUATION', ']', "Expected ']'");
        expr = {
          type: 'IndexAccessExpression',
          array: expr,
          index,
          line: expr.line,
        } as IndexAccessExpressionNode;
        continue;
      }

      if (this.match('PUNCTUATION', '(')) {
        const args: BaseASTNode[] = [];
        if (!this.check('PUNCTUATION', ')')) {
          do {
            args.push(this.parseExpression());
          } while (this.match('PUNCTUATION', ','));
        }
        this.consume('PUNCTUATION', ')', "Expected ')' after call arguments");

        const calleeName = expr.type === 'Identifier' ? (expr as IdentifierNode).name : 'anon';
        expr = {
          type: 'CallExpression',
          callee: calleeName,
          args,
          line: expr.line,
        } as CallExpressionNode;
        continue;
      }

      if (this.match('OPERATOR', '++', '--')) {
        expr = {
          type: 'UpdateExpression',
          operator: this.previous().value as '++' | '--',
          argument: expr,
          prefix: false,
          line: expr.line,
        } as UpdateExpressionNode;
        continue;
      }

      break;
    }

    return expr;
  }

  private parseLambda(line: number): LambdaExpressionNode {
    // Capture list [...] already matched '['
    while (!this.check('PUNCTUATION', ']') && !this.isAtEnd()) {
      this.advance();
    }
    this.consume('PUNCTUATION', ']', "Expected ']' to close lambda capture");

    const params: FunctionParam[] = [];
    if (this.match('PUNCTUATION', '(')) {
      if (!this.check('PUNCTUATION', ')')) {
        do {
          const pType = this.parseType() || 'auto';
          const isRef = pType.endsWith('&');
          const pName = this.consume('IDENTIFIER', '', 'Expected lambda parameter name').value;
          params.push({ type: pType, name: pName, isRef });
        } while (this.match('PUNCTUATION', ','));
      }
      this.consume('PUNCTUATION', ')', "Expected ')' after lambda parameters");
    }

    // Optional trailing return type: -> int
    if (this.match('OPERATOR', '->')) {
      this.parseType();
    }

    const body = this.parseBlockStatement();
    return {
      type: 'LambdaExpression',
      params,
      body,
      line,
    };
  }

  private parsePrimary(): BaseASTNode {
    const token = this.peek();

    // Lambda expression: [&](int a, int b) { ... }
    if (this.match('PUNCTUATION', '[')) {
      return this.parseLambda(token.line);
    }

    // Grouping: ( expr )
    if (this.match('PUNCTUATION', '(')) {
      const expr = this.parseExpression();
      this.consume('PUNCTUATION', ')', "Expected ')' after expression");
      return expr;
    }

    // Brace initializer / Array literal: { 1, 2, 3 }
    if (this.match('PUNCTUATION', '{')) {
      const elements: BaseASTNode[] = [];
      if (!this.check('PUNCTUATION', '}')) {
        do {
          if (this.check('PUNCTUATION', '}')) break; // trailing comma tolerance
          elements.push(this.parseExpression());
        } while (this.match('PUNCTUATION', ','));
      }
      this.consume('PUNCTUATION', '}', "Expected '}'");
      return {
        type: 'ArrayLiteral',
        elements,
        line: token.line,
      } as ArrayLiteralNode;
    }

    // Number literal
    if (this.match('NUMBER')) {
      const raw = this.previous().value;
      const val = Number(raw);
      return {
        type: 'Literal',
        value: val,
        raw,
        line: token.line,
      } as LiteralNode;
    }

    // String or Char literal
    if (this.match('STRING')) {
      const prev = this.previous();
      return {
        type: 'Literal',
        value: prev.value,
        raw: prev.isChar ? `'${prev.value}'` : `"${prev.value}"`,
        isChar: prev.isChar,
        line: token.line,
      } as LiteralNode;
    }

    // Booleans and nulls
    if (this.match('KEYWORD', 'true')) {
      return { type: 'Literal', value: true, raw: 'true', line: token.line } as LiteralNode;
    }
    if (this.match('KEYWORD', 'false')) {
      return { type: 'Literal', value: false, raw: 'false', line: token.line } as LiteralNode;
    }
    if (this.match('KEYWORD', 'nullptr', 'NULL')) {
      return { type: 'Literal', value: null, raw: 'nullptr', line: token.line } as LiteralNode;
    }

    // Container / struct constructor expression: vector<int>(n, val), pair<int,int>(a, b), string(n, 'a')
    if (
      this.check('KEYWORD', 'vector') ||
      this.check('KEYWORD', 'pair') ||
      this.check('KEYWORD', 'string') ||
      this.check('KEYWORD', 'set') ||
      this.check('KEYWORD', 'multiset') ||
      this.check('KEYWORD', 'deque') ||
      this.check('KEYWORD', 'priority_queue')
    ) {
      const saved = this.current;
      let typeName = this.advance().value;
      if (this.match('OPERATOR', '<')) {
        typeName += this.parseTemplateAngleBrackets();
      }
      if (this.match('PUNCTUATION', '(')) {
        const args: BaseASTNode[] = [];
        if (!this.check('PUNCTUATION', ')')) {
          do {
            args.push(this.parseExpression());
          } while (this.match('PUNCTUATION', ','));
        }
        this.consume('PUNCTUATION', ')', "Expected ')' after constructor args");
        return {
          type: 'CallExpression',
          callee: typeName,
          args,
          line: token.line,
        } as CallExpressionNode;
      }
      if (typeName === 'string' && this.check('OPERATOR', '::')) {
        return {
          type: 'Identifier',
          name: 'string',
          line: token.line,
        } as IdentifierNode;
      }
      this.current = saved;
    }

    // Functional type casts: void(x), int(x), double(x), long(x), char(x)
    if (
      this.match(
        'KEYWORD',
        'void',
        'int',
        'long',
        'double',
        'float',
        'char',
        'bool',
        'short',
        'signed',
        'unsigned'
      )
    ) {
      const typeName = this.previous().value;
      if (this.match('PUNCTUATION', '(')) {
        const args: BaseASTNode[] = [];
        if (!this.check('PUNCTUATION', ')')) {
          do {
            args.push(this.parseExpression());
          } while (this.match('PUNCTUATION', ','));
        }
        this.consume('PUNCTUATION', ')', "Expected ')' after functional cast");
        return {
          type: 'CallExpression',
          callee: typeName,
          args,
          line: token.line,
        } as CallExpressionNode;
      }
    }

    // Comparator objects: greater<int>(), less<int>()
    if (
      this.check('IDENTIFIER') &&
      (this.peek().value === 'greater' || this.peek().value === 'less') &&
      this.peek(1).value === '<'
    ) {
      const compName = this.advance().value;
      this.advance(); // '<'
      const inner = this.parseTemplateAngleBrackets();
      if (this.match('PUNCTUATION', '(')) {
        this.consume('PUNCTUATION', ')', "Expected ')' after comparator");
      }
      return {
        type: 'Literal',
        value: compName,
        raw: `${compName}${inner}()`,
        line: token.line,
      } as LiteralNode;
    }

    // Identifier or Keyword functions like max, min, swap, memset, cin, cout, endl
    if (
      this.match('IDENTIFIER') ||
      this.match('KEYWORD', 'max', 'min', 'swap', 'memset', 'cin', 'cout', 'endl')
    ) {
      return {
        type: 'Identifier',
        name: this.previous().value,
        line: token.line,
      } as IdentifierNode;
    }

    throw new Error(`Unexpected token '${token.value}' at line ${token.line}`);
  }
}
