import { Page, Locator, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { DialogHelper, createDialogHelper } from '../helpers/dialog';

export class MyInboxPage extends BasePage {
  private dialog: DialogHelper;

  constructor(page: Page) {
    super(page);
    this.dialog = createDialogHelper(page);
  }

  async goto(): Promise<void> {
    console.log('[MyInbox] Navigating to My Inbox tab...');
    await this.navigateTo('My Inbox');
    console.log('[MyInbox] My Inbox tab loaded');
  }

  async searchCR(crNumber: string): Promise<void> {
    console.log(`[MyInbox] Searching for CR: ${crNumber}`);
    const searchField = this.page.locator('[id$="myInboxSearch-I"]');
    await expect(searchField).toBeVisible({ timeout: 10000 });
    await searchField.fill(crNumber);
    await this.page.locator('[id$="myInboxSearch-search"]').click();
    console.log(`[MyInbox] Search executed for: ${crNumber}`);
  }

  async waitForCR(crNumber: string): Promise<void> {
    console.log(`[MyInbox] Waiting for CR ${crNumber} to appear in inbox...`);
    await expect
      .poll(
        async () => {
          return await this.page.getByRoleUI5('Link', { text: crNumber }).count();
        },
        {
          message: `Waiting for CR ${crNumber} to appear in My Inbox`,
          timeout: 15000,
        }
      )
      .toBeGreaterThan(0);
    console.log(`[MyInbox] CR ${crNumber} found in inbox`);
  }

  async verifyStatusInInbox(crNumber: string, status: string): Promise<void> {
    console.log(`[MyInbox] Verifying CR ${crNumber} has status ${status} in inbox`);
    await expect
      .poll(
        async () => {
          return await this.page
            .getByRoleUI5('ColumnListItem')
            .filter({ hasText: crNumber })
            .count();
        },
        { message: `Waiting for CR ${crNumber} row`, timeout: 10000 }
      )
      .toBeGreaterThan(0);
    const crRow = this.page.getByRoleUI5('ColumnListItem').filter({ hasText: crNumber });
    await expect(crRow).toBeVisible({ timeout: 10000 });
    await this.page.waitForTimeout(500);
    await expect(crRow.getByRoleUI5('ObjectStatus', { text: status })).toBeVisible();
    console.log(`[MyInbox] ✅ CR ${crNumber} verified with status: ${status}`);
  }

  async openCRDetail(crNumber: string, objectType = 'BusinessPartner', confirmLabel = 'Business Partner'): Promise<void> {
    const BASE_URL = process.env.BASE_URL || '';
    console.log(`[MyInbox] Opening CR detail via direct navigation: ${crNumber} (objectType: ${objectType})`);
    await this.page.goto(`${BASE_URL}/main/index.html#/myInboxDetail/${objectType}/${crNumber}`);
    await this.page.waitForLoadState('domcontentloaded');

    // Wait for page fully loaded - check confirmLabel
    console.log(`[MyInbox] Waiting for "${confirmLabel}" label...`);
    const label = this.page.locator('bdi').filter({ hasText: confirmLabel }).first();
    await expect(label).toBeVisible({ timeout: 60000 });
    console.log(`[MyInbox] CR detail page loaded — ${confirmLabel} label visible`);
  }

  async verifyCRLeft(crNumber: string): Promise<void> {
    console.log(`[MyInbox] Verifying CR ${crNumber} has left My Inbox...`);

    // Navigate back to list view first (currently in detail view after approval)
    await this.goto();
    await this.page.waitForTimeout(2000);

    const inboxSearch = this.page.locator('[id$="myInboxSearch-I"]');
    await expect(inboxSearch).toBeVisible({ timeout: 10000 });
    await inboxSearch.fill(crNumber);

    // Đợi BusyIndicator biến mất trước khi click search button
    await this.page
      .waitForSelector('.sapUiLocalBusyIndicator', {
        state: 'hidden',
        timeout: 15000,
      })
      .catch(() => {});

    await this.page.locator('[id$="myInboxSearch-search"]').click();

    await expect(this.page.locator('[id$="tableMyInbox-nodata-text"]')).toBeVisible({
      timeout: 30000,
    });
    console.log(`[MyInbox] ✅ CR ${crNumber} has left My Inbox — approval processed`);
  }
}
