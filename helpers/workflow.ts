import { Page, Locator, expect } from '@playwright/test';
import { fillUI5Field } from './ui5';
import { createDialogHelper } from './dialog';

/**
 * Submit CR và extract CR number từ toast message
 * Flow: Submit button → Confirm Dialog (fill comment) → Submit → Toast → OK
 *
 * @param confirmComment - Comment điền vào Dialog
 * @returns CR number mới (vd: 'CR0000015487')
 */
export async function submitCRWithConfirm(
  page: Page,
  confirmComment = 'Requestor has submitted this request !'
): Promise<string> {
  await page.locator('[id$="submitButton"]').click();

  // Wait for Confirm Dialog to appear
  const dialogHelper = createDialogHelper(page);
  await dialogHelper.waitForDialog(15000);
  await page.waitForTimeout(500);

  // Fill comment and click Submit (NOT clicking OK here - we need it for toast)
  const textArea = await dialogHelper.getDialogTextArea();
  const count = await textArea.count().catch(() => 0);

  if (count > 0) {
    await expect(textArea).toBeVisible({ timeout: 10000 });
    const { fillUI5Field } = await import('./ui5');
    await fillUI5Field(textArea, confirmComment);
  } else {
    const legacyTextArea = await dialogHelper.getDialogTextAreaLegacy();
    await expect(legacyTextArea).toBeVisible({ timeout: 10000 });
    const { fillUI5Field } = await import('./ui5');
    await fillUI5Field(legacyTextArea, confirmComment);
  }

  // Click Submit button in dialog
  await page.getByRoleUI5('Button', { text: 'Submit' }).first().click();

  // Wait for Confirm Dialog to close and Toast to appear
  await page.waitForTimeout(2000);

  const toastLocator = page.getByText(/CR\d{10}\s(is|has)/).first();
  await expect(toastLocator).toBeVisible({ timeout: 20000 });
  const toastText = (await toastLocator.textContent()) || '';
  const crMatch = toastText.match(/CR\d{10}/);
  const newCR = crMatch ? crMatch[0] : '';
  expect(newCR, 'Could not extract CR number from toast').toBeTruthy();
  console.log(`✅ New CR created: ${newCR}`);

  // Dismiss toast
  await page.getByRoleUI5('Button', { text: 'OK' }).first().click();

  // Wait for toast to close
  await page.waitForTimeout(1000);

  return newCR;
}

/**
 * Poll và đợi CR chuyển sang status mong đợi
 *
 * Dùng cho tất cả status transition:
 *   SUBMITTING → SUBMITTED
 *   SUBMITTED  → CANCELLED
 *   SUBMITTED  → APPROVED
 *   APPROVED   → ACTIVATED
 *
 * @param maxWaitMs      - Timeout tối đa (mặc định: 180000ms)
 * @param pollIntervalMs - Khoảng cách poll (mặc định: 3000ms)
 */
export async function waitForCRStatus(
  page: Page,
  searchField: Locator,
  crNumber: string,
  targetStatus: string,
  maxWaitMs = 180000,
  pollIntervalMs = 3000
): Promise<void> {
  const startTime = Date.now();
  console.log(`⏳ Waiting for CR ${crNumber} to reach ${targetStatus}...`);

  while (true) {
    await fillUI5Field(searchField, crNumber);
    await searchField.press('Enter');

    // Wait for My Request view's search button to be visible
    // Use specific ID suffix for My Request view: requestHistorySearchField-search
    const searchBtn = page.locator('[id$="requestHistorySearchField-search"]');
    await expect(searchBtn).toBeVisible({
      timeout: 10000,
    });

    const crRow = page.getByRoleUI5('ColumnListItem').filter({ hasText: crNumber });
    const isTarget = await crRow.getByRoleUI5('ObjectStatus', { text: targetStatus }).first().isVisible();

    if (isTarget) {
      console.log(`✅ CR ${crNumber} has reached ${targetStatus}`);
      return;
    }

    const elapsed = Date.now() - startTime;
    if (elapsed >= maxWaitMs) {
      throw new Error(`CR ${crNumber} did not reach ${targetStatus} after ${maxWaitMs / 1000}s`);
    }

    console.log(`⏳ Still waiting... ${Math.round((maxWaitMs - elapsed) / 1000)}s remaining`);
    await page.waitForTimeout(pollIntervalMs);
  }
}

/**
 * Verify CR row trong bảng có đúng status
 * Dùng sau waitForCRStatus để assert lần cuối
 */
export async function verifyCRStatus(page: Page, crNumber: string, status: string): Promise<void> {
  const crRow = page.getByRoleUI5('ColumnListItem').filter({ hasText: crNumber }).first();
  await expect(crRow).toBeVisible({ timeout: 10000 });
  await expect(crRow.getByRoleUI5('ObjectStatus', { text: status }).first()).toBeVisible();
  console.log(`✅ Verified: CR ${crNumber} has status ${status}`);
}
