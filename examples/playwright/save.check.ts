import { test } from '@playwright/test';
import { openProject, saveProject } from './save';

test('saves the project', async ({ page }) => {
  await openProject(page);
  await saveProject(page);
});
