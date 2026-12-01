/**
 * astTree: pure helpers for the Syntax tab, shared by the outline and the diagram.
 *
 * The diagram layout is computed here, without React or the DOM, so it can be
 * unit-tested: every node gets a box, every subtree gets its own horizontal band,
 * and a parent is centred above its children. Boxes on the same level can
 * therefore never overlap.
 */
import type { AstNode, SourceSpan } from '../compiler';

export function childrenOf(node: AstNode): readonly AstNode[] {
  switch (node.kind) {
    case 'Program': return node.statements;
    case 'LetDeclaration': return [node.initializer];
    case 'PrintStatement': return [node.expression];
    case 'BinaryExpression': return [node.left, node.right];
    case 'UnaryExpression': return [node.argument];
    case 'GroupingExpression': return [node.expression];
    case 'IntegerLiteral':
    case 'Identifier': return [];
  }
}

/** The full, unabbreviated description of a node (used by the outline and by screen readers). */
export function labelOf(node: AstNode): string {
  switch (node.kind) {
    case 'Program': return 'Program';
    case 'LetDeclaration': return 'Let declaration: ' + node.name;
    case 'PrintStatement': return 'Print statement';
    case 'IntegerLiteral': return 'Integer: ' + node.value;
    case 'Identifier': return 'Variable: ' + node.name;
    case 'UnaryExpression': return 'Unary: ' + node.operator;
    case 'BinaryExpression': return 'Binary: ' + node.operator;
    case 'GroupingExpression': return 'Grouped expression';
  }
}

/** Colour family of a node. Matches the token colours of the Lexical tab. */
export type AstCategory = 'program' | 'statement' | 'operator' | 'group' | 'literal' | 'variable';

export function categoryOf(node: AstNode): AstCategory {
  switch (node.kind) {
    case 'Program': return 'program';
    case 'LetDeclaration':
    case 'PrintStatement': return 'statement';
    case 'BinaryExpression':
    case 'UnaryExpression': return 'operator';
    case 'GroupingExpression': return 'group';
    case 'IntegerLiteral': return 'literal';
    case 'Identifier': return 'variable';
  }
}

const MAX_DETAIL = 14;

/** Keeps the first and last characters of long text: 100-digit literals stay recognisable. */
export function abbreviate(text: string, max = MAX_DETAIL): string {
  const chars = [...text];
  if (chars.length <= max) return text;
  const head = Math.ceil((max - 1) / 2);
  const tail = max - 1 - head;
  return chars.slice(0, head).join('') + '…' + chars.slice(chars.length - tail).join('');
}

/** The two lines drawn inside a diagram box: a small kind label and the node's own detail. */
export function boxText(node: AstNode): { kind: string; detail: string } {
  switch (node.kind) {
    case 'Program': {
      const n = node.statements.length;
      return { kind: 'program', detail: n === 1 ? '1 statement' : `${n} statements` };
    }
    case 'LetDeclaration': return { kind: 'let', detail: abbreviate(node.name) };
    case 'PrintStatement': return { kind: 'print', detail: '' };
    case 'BinaryExpression': return { kind: 'binary', detail: node.operator };
    case 'UnaryExpression': return { kind: 'unary', detail: node.operator };
    case 'GroupingExpression': return { kind: 'group', detail: '( )' };
    case 'IntegerLiteral': {
      const digits = node.value.replace('-', '').length;
      return { kind: digits > MAX_DETAIL ? `integer · ${digits} digits` : 'integer', detail: abbreviate(node.value) };
    }
    case 'Identifier': return { kind: 'variable', detail: abbreviate(node.name) };
  }
}

export interface DiagramNode {
  /** Stable id: "root", then "root/0", "root/0/1", ... (child indices). */
  readonly path: string;
  readonly node: AstNode;
  readonly depth: number;
  readonly kind: string;
  readonly detail: string;
  readonly label: string;
  readonly category: AstCategory;
  /** Top-left corner and size of the box, in diagram units (1 unit = 1 CSS px at 100%). */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly parent: string | null;
  readonly children: readonly string[];
}

export interface DiagramLayout {
  /** Pre-order: a parent always comes before its children. */
  readonly nodes: readonly DiagramNode[];
  readonly byPath: ReadonlyMap<string, DiagramNode>;
  readonly width: number;
  readonly height: number;
}

export const LAYOUT = Object.freeze({
  nodeHeight: 46,
  levelGap: 86, // top of one level to top of the next
  siblingGap: 18,
  padding: 24,
  minWidth: 64,
  maxWidth: 220,
  codeCharWidth: 8.2, // 13px monospace, rounded up so text never spills out of its box
  kindCharWidth: 7.4, // 11px UI font, upper-case with letter spacing
  textPadding: 26,
});

export function boxWidth(kind: string, detail: string): number {
  const text = Math.max([...detail].length * LAYOUT.codeCharWidth, [...kind].length * LAYOUT.kindCharWidth);
  return Math.round(Math.min(LAYOUT.maxWidth, Math.max(LAYOUT.minWidth, text + LAYOUT.textPadding)));
}

interface Draft {
  path: string;
  node: AstNode;
  depth: number;
  kind: string;
  detail: string;
  width: number;
  band: number; // width reserved for the whole subtree
  children: Draft[];
  x: number;
}

export function layoutAst(root: AstNode): DiagramLayout {
  // Pass 1 (post-order): size every box and the band each subtree needs.
  // Iterative on purpose: trees can be 100+ levels deep (nested unary minus inside parentheses).
  const draftOf = (node: AstNode, path: string, depth: number): Draft => {
    const { kind, detail } = boxText(node);
    return { path, node, depth, kind, detail, width: boxWidth(kind, detail), band: 0, children: [], x: 0 };
  };
  const top = draftOf(root, 'root', 0);
  const order: Draft[] = [];
  const stack: Draft[] = [top];
  while (stack.length > 0) {
    const d = stack.pop()!;
    order.push(d);
    d.children = childrenOf(d.node).map((child, i) => draftOf(child, `${d.path}/${i}`, d.depth + 1));
    for (let i = d.children.length - 1; i >= 0; i--) stack.push(d.children[i]);
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const d = order[i];
    const kids = d.children.reduce((sum, c) => sum + c.band, 0) + LAYOUT.siblingGap * Math.max(0, d.children.length - 1);
    d.band = Math.max(d.width, kids);
  }

  // Pass 2 (pre-order): give each child a band inside its parent's band, then centre the parent.
  const left = new Map<Draft, number>([[top, LAYOUT.padding]]);
  for (const d of order) {
    const start = left.get(d)!;
    if (d.children.length === 0) continue;
    const kids = d.children.reduce((sum, c) => sum + c.band, 0) + LAYOUT.siblingGap * (d.children.length - 1);
    let cursor = start + (d.band - kids) / 2;
    for (const c of d.children) {
      left.set(c, cursor);
      cursor += c.band + LAYOUT.siblingGap;
    }
  }
  // Children's boxes must be placed before their parent is centred over them: post-order again.
  for (let i = order.length - 1; i >= 0; i--) {
    const d = order[i];
    const start = left.get(d)!;
    if (d.children.length === 0) {
      d.x = start + (d.band - d.width) / 2;
    } else {
      const first = d.children[0];
      const last = d.children[d.children.length - 1];
      const centre = (first.x + first.width / 2 + last.x + last.width / 2) / 2;
      // Stay inside the subtree's own band, so neighbouring subtrees can never overlap.
      d.x = Math.min(Math.max(centre - d.width / 2, start), start + d.band - d.width);
    }
  }

  let maxDepth = 0;
  const nodes: DiagramNode[] = order.map((d) => {
    maxDepth = Math.max(maxDepth, d.depth);
    const slash = d.path.lastIndexOf('/');
    return Object.freeze({
      path: d.path,
      node: d.node,
      depth: d.depth,
      kind: d.kind,
      detail: d.detail,
      label: labelOf(d.node),
      category: categoryOf(d.node),
      x: d.x,
      y: LAYOUT.padding + d.depth * LAYOUT.levelGap,
      width: d.width,
      height: LAYOUT.nodeHeight,
      parent: slash === -1 ? null : d.path.slice(0, slash),
      children: d.children.map((c) => c.path),
    });
  });

  return Object.freeze({
    nodes,
    byPath: new Map(nodes.map((n) => [n.path, n])),
    width: Math.ceil(top.band + 2 * LAYOUT.padding),
    height: LAYOUT.padding * 2 + maxDepth * LAYOUT.levelGap + LAYOUT.nodeHeight,
  });
}

function contains(span: SourceSpan, offset: number): boolean {
  return offset >= span.offset && offset <= span.offset + span.length;
}

/**
 * The deepest node whose source span contains the caret (a caret just after a
 * token still counts as inside it). Null when the caret is outside every statement.
 */
export function nodeAtOffset(layout: DiagramLayout, offset: number): DiagramNode | null {
  let current = layout.byPath.get('root') ?? null;
  if (!current || !contains(current.node.span, offset)) return null;
  for (;;) {
    const next: DiagramNode | undefined = current.children
      .map((p) => layout.byPath.get(p)!)
      .find((c) => contains(c.node.span, offset));
    if (!next) return current;
    current = next;
  }
}

/** Paths from the root down to (and including) the given node. */
export function ancestry(layout: DiagramLayout, path: string): string[] {
  const out: string[] = [];
  for (let p: string | null = path; p !== null; p = layout.byPath.get(p)?.parent ?? null) out.unshift(p);
  return out;
}

export type DiagramKey = 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | 'Home';

/**
 * Keyboard movement in the diagram: Up = parent, Down = first child,
 * Left/Right = the nearest box on the same level, Home = the root.
 * Returns the same path when there is nowhere to go.
 */
export function neighbour(layout: DiagramLayout, path: string, key: DiagramKey): string {
  const here = layout.byPath.get(path);
  if (!here) return 'root';
  switch (key) {
    case 'Home': return 'root';
    case 'ArrowUp': return here.parent ?? path;
    case 'ArrowDown': return here.children[0] ?? path;
    case 'ArrowLeft':
    case 'ArrowRight': {
      const level = layout.nodes.filter((n) => n.depth === here.depth).sort((a, b) => a.x - b.x);
      const i = level.findIndex((n) => n.path === path);
      const j = key === 'ArrowLeft' ? i - 1 : i + 1;
      return level[j]?.path ?? path;
    }
  }
}
