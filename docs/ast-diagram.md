# Syntax tab: AST diagram walkthrough

## What changed

The Syntax tab can now draw the parser's Program AST as a tree diagram, next to
the existing nested outline. Use the **Outline / Diagram** switch above the tree.
The outline stays the default, and the workbench keeps your choice while you
switch tabs or compile again.

The diagram shows the same frozen AST the outline shows. It does not parse,
evaluate, or change anything: every box is one AST node, and every line joins a
node to one of its children.

## Reading the diagram

| Box | AST node | Colour (same family as the token table) |
| --- | --- | --- |
| program · n statements | Program | teal, like the brand |
| let *name*, print | LetDeclaration, PrintStatement | indigo, like keywords |
| binary +, unary - | BinaryExpression, UnaryExpression | neutral outline, like operators |
| integer *value* | IntegerLiteral | amber, like literals |
| variable *name* | Identifier | light fill with a dark outline, like identifiers |
| group ( ) | GroupingExpression | dashed outline |

Long literals and names are shortened in the box (100-digit literals keep their
first and last digits and show the digit count). The full text is in each box's
tooltip and accessible name.

For print 2 + 3 * 4; the diagram shows binary + under print, with integer 2 on
its left and binary * on its right. That is precedence: * sits deeper in the
tree, so it is evaluated first. For print (2 + 3) * 4; the group box puts + under *.

## Linking the diagram to the source

- **Click a box** (or focus it and press Enter or Space) to highlight that node's
  whole source span in the editor, as the token, symbol, and instruction tables do.
- **Caret path:** move the editor caret and the diagram outlines the deepest node
  that contains it, and draws the path from the root to that node in amber. A
  caret just after a token still counts as inside it.
- **Stale results:** after an edit, the boxes are disabled and the caret path is
  hidden until you compile again, the same rule every other tab follows.

## Keyboard

The diagram is one Tab stop. Inside it:

| Key | Moves to |
| --- | --- |
| Up | parent |
| Down | first child |
| Left / Right | nearest box on the same level, also across subtrees |
| Home | the Program root |
| Enter / Space | highlight this node's source |

Zoom with the − and + buttons (50% to 150%). The board scrolls in both directions
for large programs.

## How the layout works

src/ui/astTree.ts computes the layout without React or the DOM, so it is unit-tested
in tests/ast-layout.test.ts:

1. **Size:** each box's width comes from its text length, between 64 and 220 units.
2. **Bands (post-order):** each subtree reserves a horizontal band as wide as the
   larger of its own box and its children's bands placed side by side.
3. **Placement (pre-order):** children's bands are laid out left to right inside the
   parent's band. A leaf is centred in its band. A parent is centred over its first and
   last child, but clamped to its own band.
4. **Rows:** y depends only on depth.

Every node stays inside its own subtree's band, and sibling bands never overlap,
so boxes on the same level can never overlap. The tests check this on wide,
lopsided, long-literal, and 50-level-deep trees. The walk is iterative, so deep
unary nesting cannot overflow the call stack.

src/ui/AstDiagram.tsx draws the layout as SVG: curved edges, one box per node, a
roving tab index for the keyboard, and the caret path from nodeAtOffset() and
ancestry(). With reduced motion turned off, edges draw downwards and levels fade
in one after another.

## Checks

| # | Check | How | Status |
| --- | --- | --- | --- |
| 1 | Diagram shows every node and replaces the outline | ast-diagram.spec.ts | Automated |
| 2 | Clicking a box highlights its source and marks it selected | ast-diagram.spec.ts | Automated |
| 3 | Arrow keys, Home, Enter and Space work; one tab stop | ast-diagram.spec.ts | Automated |
| 4 | Caret path follows the caret; stale results disable boxes | ast-diagram.spec.ts | Automated |
| 5 | Zoom limits; the display choice survives tab switches and recompiles | ast-diagram.spec.ts | Automated |
| 6 | Diagram looks correct in Firefox and Edge | Desktop browsers | Pending |
| 7 | Screen reader reads box names and positions | NVDA or Narrator | Pending |
