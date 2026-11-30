import { expect, test, type Page } from '@playwright/test';

const PROGRAM = 'let marks = 70;\nlet bonus = 5;\nprint marks + bonus;';

async function openDiagram(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('textbox', { name: 'Source program' }).fill(PROGRAM);
  await page.getByRole('button', { name: 'Compile', exact: true }).click();
  await page.getByRole('tab', { name: /Syntax/ }).click();
  await page.getByRole('button', { name: 'Diagram', exact: true }).click();
  await expect(page.getByRole('group', { name: 'Abstract syntax tree diagram' })).toBeVisible();
  return errors;
}

const node = (page: Page, label: RegExp) =>
  page.getByRole('group', { name: 'Abstract syntax tree diagram' }).getByRole('button', { name: label });
const highlighted = (page: Page) => page.locator('.editor-layer mark.hl-token');

test('draws the syntax tree and links a clicked node to its source', async ({ page }) => {
  const errors = await openDiagram(page);
  await expect(page.locator('[aria-label="Abstract syntax tree"]')).toHaveCount(0);
  await expect(page.locator('.ast-dnode')).toHaveCount(9);

  await node(page, /^Binary: \+,/).click();
  await expect(node(page, /^Binary: \+,/)).toHaveAttribute('aria-pressed', 'true');
  await expect(highlighted(page)).toHaveText('marks + bonus');

  await node(page, /^Let declaration: bonus,/).click();
  await expect(highlighted(page)).toHaveText('let bonus = 5;');
  await expect(node(page, /^Binary: \+,/)).toHaveAttribute('aria-pressed', 'false');
  expect(errors).toEqual([]);
});

test('arrow keys walk the tree and Enter selects', async ({ page }) => {
  await openDiagram(page);
  await node(page, /^Program,/).focus();
  const focused = () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? '');

  await page.keyboard.press('ArrowDown');
  expect(await focused()).toMatch(/^Let declaration: marks,/);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toMatch(/^Print statement,/);
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  expect(await focused()).toMatch(/^Variable: bonus,/);
  await page.keyboard.press('Enter');
  await expect(highlighted(page)).toHaveText('bonus');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press(' ');
  await expect(highlighted(page)).toHaveText('marks + bonus');
  await page.keyboard.press('Home');
  expect(await focused()).toMatch(/^Program,/);

  // One tab stop: Tab leaves the diagram instead of visiting all nine boxes.
  await expect(page.locator('.ast-dnode[tabindex="0"]')).toHaveCount(1);
});

test('the caret path follows the editor caret and turns off for stale results', async ({ page }) => {
  await openDiagram(page);
  const source = page.getByRole('textbox', { name: 'Source program' });
  await source.focus();
  await source.press('Control+End');
  await source.press('ArrowLeft'); // just after "bonus" on the last line
  await expect(page.locator('.ast-dnode.is-caret')).toHaveAttribute('aria-label', /^Variable: bonus,/);
  await expect(page.locator('.ast-edge.on-caret-path')).toHaveCount(3);

  await source.press('Control+Home'); // inside "let marks"
  await expect(page.locator('.ast-dnode.is-caret')).toHaveAttribute('aria-label', /^Let declaration: marks,/);

  await source.press('End');
  await source.press('Space');
  await expect(page.locator('.ast-edge.on-caret-path')).toHaveCount(0);
  await expect(page.locator('.ast-dnode[aria-disabled="true"]')).toHaveCount(9);
  await expect(page.getByText('Compile again to link the diagram to the edited source.')).toBeVisible();
  await node(page, /^Integer: 70,/).click({ force: true }); // disabled: must do nothing
  await expect(highlighted(page)).toHaveCount(0);
});

test('display choice and zoom', async ({ page }) => {
  await openDiagram(page);
  const svg = page.locator('svg.ast-svg');
  const width = Number(await svg.getAttribute('width'));
  await page.getByRole('button', { name: 'Zoom in' }).click();
  await expect(page.locator('.zoom-level')).toHaveText('125%');
  expect(Number(await svg.getAttribute('width'))).toBeGreaterThan(width);
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Zoom out' }).click();
  await expect(page.locator('.zoom-level')).toHaveText('50%');
  await expect(page.getByRole('button', { name: 'Zoom out' })).toBeDisabled();

  // The choice survives switching tabs and recompiling.
  await page.getByRole('tab', { name: /Semantic/ }).click();
  await page.getByRole('tab', { name: /Syntax/ }).click();
  await expect(page.getByRole('button', { name: 'Diagram', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Compile', exact: true }).click();
  await expect(svg).toBeVisible();

  await page.getByRole('button', { name: 'Outline', exact: true }).click();
  await expect(page.locator('[aria-label="Abstract syntax tree"]')).toContainText('Let declaration: marks');
  await expect(svg).toHaveCount(0);
});
