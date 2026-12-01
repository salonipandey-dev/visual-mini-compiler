import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { compile, type Program } from '../src/compiler';
import { SyntaxView } from '../src/ui/SyntaxView';

function ast(source: string): Program {
  const result = compile(source);
  if (!result.phases.syntax.output) throw new Error('Expected syntax output.');
  return result.phases.syntax.output;
}

describe('syntax view', () => {
  it('renders the real declarations, operations, and source positions', () => {
    const html = renderToStaticMarkup(<SyntaxView program={ast('let marks = 70; print marks + 5;')} />);
    expect(html).toContain('Let declaration: marks');
    expect(html).toContain('Integer: 70');
    expect(html).toContain('Binary: +');
    expect(html).toContain('Variable: marks');
    expect(html).toContain('Abstract syntax tree');
    expect(html).toContain('The Semantic tab checks its variable declarations; Run executes the generated instructions.');
  });

  it('renders empty programs as valid', () => {
    const html = renderToStaticMarkup(<SyntaxView program={ast('')} />);
    expect(html).toContain('Valid empty program');
    expect(html).toContain('Program');
  });

  it('renders large integers without numeric rounding', () => {
    const value = '9'.repeat(100);
    const html = renderToStaticMarkup(<SyntaxView program={ast('print ' + value + ';')} />);
    expect(html).toContain('Integer: ' + value);
  });

  it('shows parenthesized grouping as a separate tree node', () => {
    const html = renderToStaticMarkup(<SyntaxView program={ast('print (2 + 3) * 4;')} />);
    expect(html).toContain('Grouped expression');
    expect(html).toContain('Binary: *');
    expect(html).toContain('Binary: +');
  });
});

describe('syntax view: diagram display', () => {
  const program = ast('let marks = 70; print marks + 5;');
  const noop = () => {};

  it('offers Outline and Diagram only when the display can be changed', () => {
    expect(renderToStaticMarkup(<SyntaxView program={program} />)).not.toContain('Tree display');
    const html = renderToStaticMarkup(<SyntaxView program={program} display="diagram" onDisplayChange={noop} />);
    expect(html).toContain('aria-label="Tree display"');
    expect(html).toMatch(/aria-pressed="false"[^>]*>Outline/);
    expect(html).toMatch(/aria-pressed="true"[^>]*>Diagram/);
  });

  it('draws every node as a labelled, keyboard-reachable box with its source position', () => {
    const html = renderToStaticMarkup(<SyntaxView program={program} display="diagram" onDisplayChange={noop} />);
    expect(html).toContain('aria-label="Abstract syntax tree diagram"');
    expect(html).toContain('aria-label="Let declaration: marks, line 1, column 1"');
    expect(html).toContain('aria-label="Binary: +, line 1, column 23"');
    expect(html).toContain('aria-label="Integer: 5, line 1, column 31"');
    expect(html.match(/role="button"/g)).toHaveLength(7);
    expect(html.match(/tabindex="0"/g)).toHaveLength(1); // one tab stop; arrows move inside
    expect(html.match(/<path[^>]*class="ast-edge/g)).toHaveLength(6);
    expect(html).not.toContain('aria-label="Abstract syntax tree"');
  });

  it('marks the selected node and the caret path', () => {
    const caret = 'let marks = 70; print marks + 5;'.indexOf('5');
    const html = renderToStaticMarkup(
      <SyntaxView program={program} display="diagram" selectedPath="root/0" caretOffset={caret} />,
    );
    expect(html).toMatch(/data-path="root\/0" class="[^"]*is-selected[^"]*"[^>]*aria-pressed="true"/);
    expect(html).toMatch(/data-path="root\/1\/0\/1" class="[^"]*is-caret/);
    expect(html.match(/ast-edge on-caret-path/g)).toHaveLength(3); // root -> print -> + -> 5
  });

  it('disables source links and hides the caret path for stale results', () => {
    const html = renderToStaticMarkup(
      <SyntaxView program={program} display="diagram" stale caretOffset={0} />,
    );
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(7);
    expect(html).not.toContain('on-caret-path');
    expect(html).toContain('Compile again to link the diagram to the edited source.');
  });
});
