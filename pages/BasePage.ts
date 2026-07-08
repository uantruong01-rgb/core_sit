import { Page, Locator, expect } from '@playwright/test';
import { loginToSimpleMDG, loginAs } from '../helpers/login';

/**
 * BasePage — class cơ sở cho tất cả Page Objects
 * Chứa các methods dùng chung giữa các page
 */
export class BasePage {
  readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  /**
   * Login với Requestor account (default)
   */
  async login(): Promise<void> {
    await loginToSimpleMDG(this.page);
  }

  /**
   * Login với account tùy chỉnh (Approver, Steward)
   */
  async loginAs(user: string, pass: string): Promise<void> {
    await loginAs(this.page, user, pass);
  }

  /**
   * Navigate đến tab bằng text
   */
  async navigateTo(tabText: string): Promise<void> {
    await this.waitForBusy();
    const tab = this.page.getByRoleUI5('IconTabFilter', { text: tabText }).first();
    await expect(tab).toBeVisible({ timeout: 5000 });
    await tab.click();
    await this.waitForBusy();
  }

  /**
   * Đợi BusyIndicator biến mất
   */
  async waitForBusy(timeout = 30000): Promise<void> {
    await this.page
      .waitForSelector('.sapUiLocalBusyIndicator', { state: 'hidden', timeout })
      .catch(() => {}); // Ignore nếu không có BusyIndicator
  }
}
