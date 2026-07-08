import { Page, expect } from '@playwright/test';
import { BasePage } from '../BasePage';
import { fillUI5Field, getFieldByLabel, getFieldByLabelText } from '../../helpers/ui5';

/**
 * ProductRequestForm — Product (MM01) specific form fields
 */
export class ProductRequestForm extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  /**
   * Copy Language Description row → tạo duplicate → khiến submit FAILED.
   *
   * Flow:
   *   1. Click checkbox row 0 để chọn dòng Language Description gốc.
   *   2. Click button Copy (icon: copy).
   */
  async copyLanguageDescription(): Promise<void> {
    console.log('[ProductRequestForm] Copying Language Description (duplicate)...');

    const descTable = this.page.locator('.sapUiTable').filter({ has: this.page.locator('.sapMTitle').filter({ hasText: 'Description' }) });
    await descTable.locator('.sapUiTableRowSelectionCell').first().click();
    console.log('[ProductRequestForm] Clicked row 0 checkbox');

    await this.page.getByRoleUI5('Button', { icon: 'sap-icon://copy' }).first().click();
    console.log('[ProductRequestForm] Clicked Copy button');

    await this.page.waitForTimeout(1000);
  }

  _getDescriptionTable() {
    return this.page.locator('.sapUiTable').filter({ has: this.page.locator('.sapMTitle').filter({ hasText: 'Description' }) });
  }

  async updateLanguageDescriptionByRow(rowIndex: number, value: string): Promise<void> {
    console.log(`[ProductRequestForm] Updating Language Description (row ${rowIndex}): "${value}"`);
    const table = this._getDescriptionTable();
    const editBtns = table.getByRoleUI5('Button', { icon: 'sap-icon://open-command-field' });
    const editBtn = editBtns.nth(rowIndex);
    await expect(editBtn).toBeVisible({ timeout: 10000 });
    await editBtn.click();

    await this.page.waitForTimeout(1500);

    const dialog = this.page.locator('.sapMDialog').last();
    const descTextarea = dialog.locator('textarea').first();
    await expect(descTextarea).toBeVisible({ timeout: 10000 });
    await fillUI5Field(descTextarea, value);

    await this.page.waitForTimeout(500);

    await dialog.getByRoleUI5('Button', { text: 'Update' }).first().click();
    await this.page.waitForTimeout(800);
    console.log(`[ProductRequestForm] Updated Language Description (row ${rowIndex}): "${value}"`);
  }

  async updateLanguageDescription(value: string): Promise<void> {
    console.log(`[ProductRequestForm] Updating Language Description (row 0): "${value}"`);
    await this.updateLanguageDescriptionByRow(0, value);
    console.log(`[ProductRequestForm] Updated Language Description (row 0): "${value}"`);
  }

  async updateAllLanguageDescriptions(value: string): Promise<void> {
    console.log(`[ProductRequestForm] Updating ALL Language Descriptions: "${value}"`);
    const table = this._getDescriptionTable();
    const drillBtns = table.locator('button[aria-label="Drill down"]');
    const count = await drillBtns.count();
    for (let i = 0; i < count; i++) {
      await this.page.waitForTimeout(500);
      await drillBtns.nth(i).click();

      await this.page.waitForTimeout(2000);

      const dialog = this.page.locator('.sapMDialog:visible').first();
      const descTextarea = dialog.locator('textarea').first();
      await expect(descTextarea).toBeVisible({ timeout: 10000 });
      await fillUI5Field(descTextarea, value);

      await this.page.waitForTimeout(500);

      await dialog.getByRoleUI5('Button', { text: 'Update' }).first().click();

      await this.page.waitForTimeout(1000);
    }
    console.log(`[ProductRequestForm] Updated all ${count} Language Descriptions`);
  }

  /**
   * Update Old_Material_Number by label locator.
   */
  async updateOldMaterialNumber(value: string): Promise<void> {
    console.log(`[ProductRequestForm] Updating Old_Material_Number: "${value}"`);

    const fieldByFor = this.page.getByRoleUI5('Label', { text: 'Old Material Number' }).and(this.page.locator('label[for]')).first();
    const hasForAttr = await fieldByFor.getAttribute('for').catch(() => null);

    if (hasForAttr) {
      const field = this.page.locator(`[id="${hasForAttr}"]`);
      await field.waitFor({ state: 'visible', timeout: 5000 });
      await field.click();
      await field.press('ControlOrMeta+a');
      await field.fill(value);
      console.log(`[ProductRequestForm] Filled Old_Material_Number via label[for]: "${value}"`);
    } else {
      const field = getFieldByLabelText(this.page, 'Old Material Number', 'input');
      const isVisible = await field.isVisible({ timeout: 5000 }).catch(() => false);

      if (isVisible) {
        await fillUI5Field(field, value);
        console.log(`[ProductRequestForm] Filled Old_Material_Number via label text: "${value}"`);
      } else {
        throw new Error(
          `[ProductRequestForm] Could not locate Old_Material_Number field for value: "${value}"`
        );
      }
    }

    await this.page.waitForTimeout(500);
  }

  /**
   * Update Basic Text / Language textarea using label locator.
   */
  async updateBasicTextLanguage(value: string): Promise<void> {
    console.log(`[ProductRequestForm] Updating Basic Text / Language: "${value}"`);

    const field = await getFieldByLabel(this.page, 'Basic Text / Language').catch(() => null);
    if (field) {
      await fillUI5Field(field, value);
    } else {
      const fallback = getFieldByLabelText(this.page, 'Language', 'textarea');
      await expect(fallback).toBeVisible({ timeout: 10000 });
      await fillUI5Field(fallback, value);
    }
    console.log(`[ProductRequestForm] Filled Basic Text / Language: "${value}"`);

    await this.page.waitForTimeout(500);
  }
}
