import { expect, type Locator, type Page } from '@playwright/test';

// No recorder dependency in the shared flow. Keep the assertions here so
// an unsuccessful save fails both the ordinary test and the recording.
export async function openProject(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('Unsaved changes');
}

export async function saveProject(page: Page, click = (target: Locator) => target.click()) {
  await click(page.getByRole('button', { name: 'Save changes' }));
  await expect(page.getByRole('status')).toHaveText('Changes saved');
}
