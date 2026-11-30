/**
 * AstDiagram: the parser's tree drawn as a diagram.
 *
 * - Click a box (or press Enter/Space) to highlight that node's source in the editor.
 * - Arrow keys walk the tree: Up = parent, Down = first child, Left/Right = same level.
 * - The path from the root to the node containing the editor caret is drawn in orange,
 *   so moving the caret through `print a + b * 2;` shows exactly which branch you are in.
 * The layout itself is the pure layoutAst() in astTree.ts.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { Program, SourceSpan } from '../compiler';
import { ancestry, layoutAst, neighbour, nodeAtOffset, type DiagramKey, type DiagramNode } from './astTree';

export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5] as const;
const KEYS: readonly string[] = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home'];

interface Props {
  program: Program;
  /** Results no longer match the editor text, so source links are disabled. */
  stale: boolean;
  selectedPath: string | null;
  onSelect: (path: string, span: SourceSpan) => void;
  /** Editor caret offset, or null when it should not be shown (e.g. stale results). */
  caretOffset: number | null;
}

export function AstDiagram({ program, stale, selectedPath, onSelect, caretOffset }: Props) {
  const layout = useMemo(() => layoutAst(program), [program]);
  const [zoomIndex, setZoomIndex] = useState(ZOOM_STEPS.indexOf(1));
  const [focusPath, setFocusPath] = useState('root');
  const svgRef = useRef<SVGSVGElement>(null);
  const moved = useRef(false);
  const zoom = ZOOM_STEPS[zoomIndex];

  const caretNode = caretOffset === null ? null : nodeAtOffset(layout, caretOffset);
  const caretPath = useMemo(
    () => new Set(caretNode ? ancestry(layout, caretNode.path) : []),
    [layout, caretNode],
  );
  const roving = layout.byPath.has(focusPath) ? focusPath : 'root';

  // After an arrow key, move real focus to the new box and keep it in view.
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    const el = svgRef.current?.querySelector<SVGGElement>(`[data-path="${roving}"]`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [roving]);

  function choose(n: DiagramNode) {
    setFocusPath(n.path);
    if (!stale) onSelect(n.path, n.node.span);
  }

  function onKeyDown(event: KeyboardEvent<SVGGElement>, n: DiagramNode) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      choose(n);
    } else if (KEYS.includes(event.key)) {
      event.preventDefault(); // arrows would otherwise scroll the panel
      const next = neighbour(layout, n.path, event.key as DiagramKey);
      if (next === n.path) return;
      moved.current = true;
      setFocusPath(next);
    }
  }

  return (
    <div className="ast-diagram">
      <div className="ast-diagram-bar">
        <div className="ast-legend">
          <span className="legend-item cat-program">program</span>
          <span className="legend-item cat-statement">statement</span>
          <span className="legend-item cat-operator">operator</span>
          <span className="legend-item cat-literal">integer</span>
          <span className="legend-item cat-variable">variable</span>
          <span className="legend-item cat-group">group</span>
          <span className="legend-item legend-caret">caret path</span>
        </div>
        <div className="zoom" role="group" aria-label="Diagram zoom">
          <button
            type="button"
            className="btn-icon"
            aria-label="Zoom out"
            disabled={zoomIndex === 0}
            onClick={() => setZoomIndex((i) => Math.max(0, i - 1))}
          >
            −
          </button>
          <span className="zoom-level" aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            className="btn-icon"
            aria-label="Zoom in"
            disabled={zoomIndex === ZOOM_STEPS.length - 1}
            onClick={() => setZoomIndex((i) => Math.min(ZOOM_STEPS.length - 1, i + 1))}
          >
            +
          </button>
        </div>
      </div>
      <p className="ast-diagram-hint" id="ast-diagram-hint">
        {stale
          ? 'Compile again to link the diagram to the edited source.'
          : 'Click a node to highlight its source. Arrow keys move between nodes: up to the parent, down to the first child, left and right along a level.'}
      </p>
      <div className="ast-diagram-scroll">
        <svg
          ref={svgRef}
          className="ast-svg"
          role="group"
          aria-label="Abstract syntax tree diagram"
          aria-describedby="ast-diagram-hint"
          width={Math.ceil(layout.width * zoom)}
          height={Math.ceil(layout.height * zoom)}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
        >
          <g className="ast-edges" aria-hidden="true">
            {layout.nodes.map((n) => {
              if (n.parent === null) return null;
              const p = layout.byPath.get(n.parent)!;
              const x1 = p.x + p.width / 2;
              const y1 = p.y + p.height;
              const x2 = n.x + n.width / 2;
              const y2 = n.y;
              const mid = (y1 + y2) / 2;
              return (
                <path
                  key={n.path}
                  className={caretPath.has(n.path) ? 'ast-edge on-caret-path' : 'ast-edge'}
                  d={`M ${x1} ${y1} C ${x1} ${mid}, ${x2} ${mid}, ${x2} ${y2}`}
                  pathLength={1}
                  style={{ '--depth': n.depth } as CSSProperties}
                />
              );
            })}
          </g>
          {layout.nodes.map((n) => {
            const selected = n.path === selectedPath;
            const classes = [
              'ast-dnode',
              `cat-${n.category}`,
              selected && 'is-selected',
              caretNode?.path === n.path && 'is-caret',
              caretPath.has(n.path) && 'on-caret-path',
            ].filter(Boolean).join(' ');
            const where = `line ${n.node.span.line}, column ${n.node.span.column}`;
            return (
              <g
                key={n.path}
                data-path={n.path}
                className={classes}
                transform={`translate(${n.x} ${n.y})`}
                style={{ '--depth': n.depth } as CSSProperties}
                role="button"
                tabIndex={n.path === roving ? 0 : -1}
                aria-label={`${n.label}, ${where}`}
                aria-pressed={selected}
                aria-disabled={stale || undefined}
                onClick={() => choose(n)}
                onKeyDown={(e) => onKeyDown(e, n)}
                onFocus={() => setFocusPath(n.path)}
              >
                <title>{`${n.label} (${where})`}</title>
                <rect className="ast-focus-ring" x={-5} y={-5} width={n.width + 10} height={n.height + 10} rx={12} />
                <rect className="ast-box" width={n.width} height={n.height} rx={9} />
                {n.detail ? (
                  <>
                    <text className="ast-kind" x={n.width / 2} y={17}>{n.kind}</text>
                    <text className="ast-detail" x={n.width / 2} y={35}>{n.detail}</text>
                  </>
                ) : (
                  <text className="ast-kind ast-kind-only" x={n.width / 2} y={28}>{n.kind}</text>
                )}
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
