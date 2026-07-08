import { Page, expect } from '@playwright/test';
import dotenv from 'dotenv';
import path from 'path';

// Ensure .env is loaded
dotenv.config({ path: path.resolve(__dirname, '..', '.env') });

/**
 * Login vào SimpleMDG QAS qua SAP IAS (2-step auth)
 * Flow: navigate → email → password → Continue → click Application
 *
 * LƯU Ý: SAPLogin() built-in KHÔNG dùng được cho app này vì SAP IAS
 * có login flow riêng khác với Fiori Launchpad chuẩn.
 *
 * LƯU Ý: Token SAP IAS thay đổi mỗi lần login → KHÔNG reuse storageState.
 */
export async function loginToSimpleMDG(page: Page): Promise<void> {
  const BASE_URL = process.env.BASE_URL || '';
  const SAP_USER = process.env.SAP_USER || '';
  const SAP_PASS = process.env.SAP_PASS || '';
  console.log('[login] BASE_URL:', BASE_URL, 'user:', SAP_USER);
  await page.context().clearCookies();
  await page.goto(BASE_URL);
  await page.getByRole('textbox', { name: 'Email or User Name' }).fill(SAP_USER);
  await page.getByRole('textbox', { name: 'Password' }).fill(SAP_PASS);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('link', { name: 'Application' }).click();
  await page.waitForURL('**/main/index.html');
  await page.waitForLoadState('domcontentloaded');
  await page
    .waitForSelector('.sapUiLocalBusyIndicator', {
      state: 'hidden',
      timeout: 60000,
    })
    .catch(() => {});
  await page
    .waitForSelector('.sapMIBar', {
      state: 'visible',
      timeout: 30000,
    })
    .catch(() => {});
  console.log('[Auth] Login successful — dashboard ready');
}

/**
 * Login vào SimpleMDG với credentials tùy chỉnh
 * Dùng cho multi-role testing: Approver, Steward dùng account riêng
 */
export async function loginAs(page: Page, user: string, pass: string): Promise<void> {
  const BASE_URL = process.env.BASE_URL || '';
  console.log('[loginAs] BASE_URL:', BASE_URL, 'user:', user);
  await page.context().clearCookies();
  await page.goto(BASE_URL);
  await page.getByRole('textbox', { name: 'Email or User Name' }).fill(user);
  await page.getByRole('textbox', { name: 'Password' }).fill(pass);
  await page.getByRole('button', { name: 'Continue' }).click();

  // Wait for post-login page to load
  await page.waitForLoadState('domcontentloaded');
  await page.waitForTimeout(2000);

  // Check if admin user to navigate to admin page
  const isAdmin = user === (process.env.ADMIN_USER || '');
  if (isAdmin) {
    console.log('[Auth] Admin user detected, navigating to admin page...');
    // Navigate to admin URL (default page is Global Settings)
    await page.goto(`${process.env.BASE_URL || ''}/admin/index.html`, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });
    await page.waitForTimeout(5000);
    console.log(`[Auth] Admin page loaded: ${page.url()}`);
  } else {
    const appLink = page.getByRole('link', { name: 'Application' });
    await expect(appLink).toBeVisible({ timeout: 30000 });
    await appLink.click();
    await page.waitForURL('**/main/index.html', { timeout: 60000 });
  }

  await page.waitForLoadState('domcontentloaded');
  await page
    .waitForSelector('.sapUiLocalBusyIndicator', {
      state: 'hidden',
      timeout: 60000,
    })
    .catch(() => {});
  await page
    .waitForSelector('.sapMIBar', {
      state: 'visible',
      timeout: 30000,
    })
    .catch(() => {});
  console.log('[Auth] Login successful — dashboard ready');
}
