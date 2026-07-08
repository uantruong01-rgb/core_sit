import { Page, expect } from '@playwright/test';
import { BasePage } from './BasePage';
import { fillUI5Field, submitCRWithConfirm } from '../helpers/auth';

export class CopyRequestForm extends BasePage {
  constructor(page: Page) {
    super(page);
  }

  async fillDescription(value: string): Promise<void> {
    console.log(`[CopyRequestForm] Filling Description: "${value}"`);
    await fillUI5Field(
      this.page.locator('[id$="idRqDescInput"]'),
      value
    );
  }

  async selectPriority(priority: string): Promise<void> {
    console.log(`[CopyRequestForm] Selecting Priority: ${priority}`);
    await this.page.locator('[id$="idPriorityCombo"]').click();
    await this.page.getByRoleUI5('Item', { text: priority }).click();
  }

  async selectTemplate(templateKey: string, templateName: string): Promise<void> {
    console.log(`[CopyRequestForm] Selecting Template: ${templateName}`);
    await this.page.waitForTimeout(3000);

    // Click template dropdown using UI5 Select with selectedKey
    const select = this.page.getByRoleUI5('Select', { selectedKey: templateKey });
    await expect(select).toBeVisible({ timeout: 15000 });
    await select.click();
    console.log('[CopyRequestForm] ✓ Template dropdown clicked');

    // Wait for dropdown list to appear
    await this.page.waitForTimeout(2000);

    // Select template from dropdown - use role=option for SAPUI5 list items
    const templateItem = this.page.getByRole('option', { name: templateName });
    await expect(templateItem).toBeVisible({ timeout: 15000 });
    await templateItem.click();
    console.log(`[CopyRequestForm] ✓ Template selected: ${templateName}`);
  }

  async fillNotes(value: string): Promise<void> {
    console.log(`[CopyRequestForm] Filling Notes: "${value}"`);
    const notesField = this.page.locator('.sapUiRespGrid [id*="vbox"]').filter({ hasText: 'Other reason' }).locator('textarea').first();
    await notesField.click();
    await notesField.press('Control+A');
    await notesField.fill(value);
  }

  async submit(comment = 'Requestor has submitted this request !'): Promise<string> {
    console.log('[CopyRequestForm] Submitting CR...');
    const newCR = await submitCRWithConfirm(this.page, comment);
    console.log(`[CopyRequestForm] ✅ CR submitted successfully: ${newCR}`);
    return newCR;
  }
}
