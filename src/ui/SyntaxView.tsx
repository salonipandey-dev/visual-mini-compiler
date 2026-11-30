import type { AstNode, Program, SourceSpan } from '../compiler';
import { AstDiagram } from './AstDiagram';
import { childrenOf, labelOf } from './astTree';

export type SyntaxDisplay = 'outline' | 'diagram';

interface Props {
  program: Program;
  /** Outline (nested list) or Diagram (drawn tree). Defaults to the outline. */
  display?: SyntaxDisplay;
  onDisplayChange?: (display: SyntaxDisplay) => void;
  /** Results no longer match the editor text, so source links are disabled. */
  stale?: boolean;
  selectedPath?: string | null;
  onSelect?: (path: string, span: SourceSpan) => void;
  /** Editor caret offset for the diagram's caret path; null hides it. */
  caretOffset?: number | null;
}

export function SyntaxView({
  program,
  display = 'outline',
  onDisplayChange,
  stale = false,
  selectedPath = null,
  onSelect = () => {},
  caretOffset = null,
}: Props) {
  return (
    <div className="syntax">
      <div className="syntax-head">
        <p className="ast-description">
          The parser built this tree from your source. The Semantic tab checks its variable declarations; Run executes the generated instructions.
        </p>
        {onDisplayChange && (
          <div className="segmented" role="group" aria-label="Tree display">
            <button type="button" aria-pressed={display === 'outline'} onClick={() => onDisplayChange('outline')}>
              Outline
            </button>
            <button type="button" aria-pressed={display === 'diagram'} onClick={() => onDisplayChange('diagram')}>
              Diagram
            </button>
          </div>
        )}
      </div>
      {program.statements.length === 0 && <p className="muted">Valid empty program: no statements.</p>}
      {display === 'diagram' ? (
        <AstDiagram
          program={program}
          stale={stale}
          selectedPath={selectedPath}
          onSelect={onSelect}
          caretOffset={stale ? null : caretOffset}
        />
      ) : (
        <div aria-label="Abstract syntax tree">
          <AstBranch node={program} />
        </div>
      )}
    </div>
  );
}

function AstBranch({ node }: { node: AstNode }) {
  const children = childrenOf(node);
  return (
    <details className="ast-node" open>
      <summary>
        <span className="ast-label">{labelOf(node)}</span>
        <span className="ast-position">Line {node.span.line}, column {node.span.column}</span>
      </summary>
      {children.map((child, index) => (
        <div className="ast-child" key={index}><AstBranch node={child} /></div>
      ))}
    </details>
  );
}
