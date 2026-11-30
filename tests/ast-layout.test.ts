import { describe, expect, it } from 'vitest';
import { compile, type Program } from '../src/compiler';
import {
  abbreviate, ancestry, boxText, LAYOUT, layoutAst, neighbour, nodeAtOffset, type DiagramLayout,
} from '../src/ui/astTree';

function ast(source: string): Program {
  const result = compile(source);
  if (!result.phases.syntax.output) throw new Error('Expected syntax output for: ' + source);
  return result.phases.syntax.output;
}

const node = (layout: DiagramLayout, path: string) => {
  const n = layout.byPath.get(path);
  if (!n) throw new Error('No node at ' + path);
  return n;
};
const centre = (layout: DiagramLayout, path: string) => node(layout, path).x + node(layout, path).width / 2;

describe('AST diagram layout', () => {
  it('lays out the real tree in pre-order with parent and child links', () => {
    const layout = layoutAst(ast('let marks = 70; print marks + 5;'));
    expect(layout.nodes.map((n) => `${n.path} ${n.label}`)).toEqual([
      'root Program',
      'root/0 Let declaration: marks',
      'root/0/0 Integer: 70',
      'root/1 Print statement',
      'root/1/0 Binary: +',
      'root/1/0/0 Variable: marks',
      'root/1/0/1 Integer: 5',
    ]);
    expect(node(layout, 'root').parent).toBeNull();
    expect(node(layout, 'root/1/0').parent).toBe('root/1');
    expect(node(layout, 'root/1/0').children).toEqual(['root/1/0/0', 'root/1/0/1']);
    expect(layout.nodes.map((n) => n.category)).toEqual([
      'program', 'statement', 'literal', 'statement', 'operator', 'variable', 'literal',
    ]);
  });

  it('puts each depth on its own row and keeps the drawing inside its bounds', () => {
    const layout = layoutAst(ast('print -(1 + 2) * 3;'));
    for (const n of layout.nodes) {
      expect(n.y).toBe(LAYOUT.padding + n.depth * LAYOUT.levelGap);
      expect(n.x >= LAYOUT.padding - 0.001).toBe(true);
      expect(n.x + n.width <= layout.width - LAYOUT.padding + 0.001).toBe(true);
      expect(n.y + n.height <= layout.height).toBe(true);
    }
  });

  it('never overlaps boxes on the same level, even in wide and lopsided trees', () => {
    const sources = [
      'let a = 1; let b = 2; let c = a + b * (a - b); print a; print b; print c; print -(-(a));',
      'print 1 + 2 + 3 + 4 + 5 + 6 + 7 + 8;',
      'print 1 * (2 + (3 * (4 + (5 * 6))));',
      `let averylongvariablename = ${'9'.repeat(100)}; print averylongvariablename * 2;`,
      'print 1; print 22; print 333; print 4444; print 55555;',
    ];
    for (const source of sources) {
      const layout = layoutAst(ast(source));
      const rows = new Map<number, { x: number; width: number }[]>();
      for (const n of layout.nodes) rows.set(n.depth, [...(rows.get(n.depth) ?? []), n]);
      for (const row of rows.values()) {
        const sorted = [...row].sort((a, b) => a.x - b.x);
        for (let i = 1; i < sorted.length; i++) {
          expect(sorted[i].x >= sorted[i - 1].x + sorted[i - 1].width).toBe(true);
        }
      }
    }
  });

  it('centres a parent above its first and last child when there is room', () => {
    const layout = layoutAst(ast('print 10 + 20;'));
    expect(centre(layout, 'root/0/0')).toBeCloseTo((centre(layout, 'root/0/0/0') + centre(layout, 'root/0/0/1')) / 2);
    expect(centre(layout, 'root/0')).toBeCloseTo(centre(layout, 'root/0/0'));
  });

  it('handles an empty program and very deep nesting', () => {
    const empty = layoutAst(ast(''));
    expect(empty.nodes).toHaveLength(1);
    expect(boxText(empty.nodes[0].node)).toEqual({ kind: 'program', detail: '0 statements' });

    const deep = layoutAst(ast('print ' + '-'.repeat(49) + '1;'));
    expect(deep.nodes).toHaveLength(2 + 50);
    expect(Math.max(...deep.nodes.map((n) => n.depth))).toBe(51);
  });

  it('abbreviates long literals and names but keeps the full label for screen readers', () => {
    const value = '1234567890'.repeat(10);
    const layout = layoutAst(ast(`print ${value};`));
    const literal = node(layout, 'root/0/0');
    expect(literal.detail).toBe('1234567…567890');
    expect(literal.kind).toBe('integer · 100 digits');
    expect(literal.label).toBe('Integer: ' + value);
    expect(literal.width <= LAYOUT.maxWidth).toBe(true);
    expect(abbreviate('short')).toBe('short');
    expect([...abbreviate('x'.repeat(40))].length).toBe(14);
  });
});

describe('AST diagram caret and keyboard helpers', () => {
  const source = 'let marks = 70;\nprint marks + 5;';
  const layout = layoutAst(ast(source));

  it('finds the deepest node under the caret, including just after a token', () => {
    expect(nodeAtOffset(layout, source.indexOf('70'))?.path).toBe('root/0/0');
    expect(nodeAtOffset(layout, source.indexOf('70') + 2)?.path).toBe('root/0/0');
    expect(nodeAtOffset(layout, source.lastIndexOf('marks') + 1)?.path).toBe('root/1/0/0');
    expect(nodeAtOffset(layout, source.indexOf('+'))?.path).toBe('root/1/0');
    expect(nodeAtOffset(layout, source.indexOf('print'))?.path).toBe('root/1');
    expect(nodeAtOffset(layout, source.length + 5)).toBeNull();
  });

  it('lists the path from the root to a node', () => {
    expect(ancestry(layout, 'root/1/0/1')).toEqual(['root', 'root/1', 'root/1/0', 'root/1/0/1']);
    expect(ancestry(layout, 'root')).toEqual(['root']);
  });

  it('moves up, down, along a level, and home', () => {
    expect(neighbour(layout, 'root', 'ArrowDown')).toBe('root/0');
    expect(neighbour(layout, 'root/0', 'ArrowRight')).toBe('root/1');
    expect(neighbour(layout, 'root/1', 'ArrowRight')).toBe('root/1');
    expect(neighbour(layout, 'root/1', 'ArrowDown')).toBe('root/1/0');
    expect(neighbour(layout, 'root/1/0', 'ArrowLeft')).toBe('root/0/0'); // across subtrees on one level
    expect(neighbour(layout, 'root/1/0/0', 'ArrowUp')).toBe('root/1/0');
    expect(neighbour(layout, 'root/1/0/1', 'ArrowDown')).toBe('root/1/0/1');
    expect(neighbour(layout, 'root', 'ArrowUp')).toBe('root');
    expect(neighbour(layout, 'root/1/0/1', 'Home')).toBe('root');
    expect(neighbour(layout, 'missing', 'ArrowLeft')).toBe('root');
  });
});
