import { Page, expect } from '@playwright/test';
import { submitCRWithConfirm } from '../../helpers/workflow';

/**
 * RequestorActions - Actions thực hiện bởi Requestor role
 * Tab: My Request
 */
export class RequestorActions {
  constructor(private page: Page) {}

  /**
   * Submit CR từ form (New Request hoặc Copy Request)
   * Flow: Click submit → Dialog → fill comment → Submit → extract CR# → OK
   * @param comment - Comment cho submission
   * @returns CR number mới (vd: 'CR0000015487')
   */
  async submit(comment = 'Requestor has submitted this request !'): Promise<string> {
    console.log('[Requestor] Submitting CR...');
    const newCR = await submitCRWithConfirm(this.page, comment);
    console.log(`[Requestor] ✅ CR submitted successfully: ${newCR}`);
    return newCR;
  }

  /**
   * Cancel CR đang ở status SUBMITTED
   * Flow: Search CR → Menu → Cancel request → Confirm Yes
   * @param crNumber - CR cần cancel
   */
  async cancel(crNumber: string, reason = 'Requestor cancelled this request'): Promise<void> {
    console.log(`[Requestor] Cancelling CR: ${crNumber}`);

    const searchField = this.page.getByRoleUI5('SearchField');
    const menuButton = this.page.getByRoleUI5('Button', { text: '...' }).first();

    await searchField.fill(crNumber);
    await this.page.locator('[id$="requestHistorySearchField-search"]').click();
    await expect(menuButton).toBeVisible({ timeout: 15000 });

    await menuButton.click();
    await this.page.getByRoleUI5('MenuItem', { text: 'Cancel request' }).click();

    const dialog = this.page.locator('.sapMDialog').last();
    await expect(dialog).toBeVisible({ timeout: 10000 });
    const reasonInput = dialog.locator('textarea').first();
    await expect(reasonInput).toBeVisible({ timeout: 5000 });
    await reasonInput.fill(reason);
    await dialog.getByRoleUI5('Button', { text: 'Confirm' }).click();

    console.log(`[Requestor] ✅ CR ${crNumber} cancelled`);
  }

  /**
   * Cancel CR từ detail view (dùng cho status REWORK)
   * Flow: Search CR → Open CR detail → Wait for form → Click Cancel → Confirm Yes
   * @param crNumber - CR cần cancel
   */
  async cancelFromDetail(crNumber: string, confirmLabel = 'Business Partner', reason = 'Requestor cancelled this request'): Promise<void> {
    console.log(`[Requestor] Cancelling CR from detail: ${crNumber}`);

    // Wait for search results - menu button indicates results loaded
    const menuButton = this.page.getByRoleUI5('Button', { text: '...' }).first();
    await expect(menuButton).toBeVisible({ timeout: 15000 });

    // Wait for CR link with longer timeout
    const crLink = this.page.getByRoleUI5('Link', { text: crNumber });
    await expect(crLink).toBeVisible({ timeout: 20000 });

    // Click with retry mechanism - sometimes click doesn't register
    console.log('[Requestor] Clicking CR link...');
    let clicked = false;

    for (let attempt = 1; attempt <= 3; attempt++) {
      console.log(`[Requestor] Click attempt ${attempt}...`);
      await crLink.click({ force: attempt > 1 });

      // Wait and check if navigation started (link should disappear)
      await this.page.waitForTimeout(2000);
      const linkStillVisible = await crLink.isVisible({ timeout: 1000 }).catch(() => true);

      if (!linkStillVisible) {
        console.log('[Requestor] Navigation detected - click registered');
        clicked = true;
        break;
      }

      console.log('[Requestor] Link still visible, click may not have registered. Retrying...');
      await this.page.waitForTimeout(1000);
    }

    // Check if dialog appears (common after clicking REWORK CR)
    const navDialog = this.page.locator('.sapMDialog').last();
    if (await navDialog.isVisible({ timeout: 5000 }).catch(() => false)) {
      console.log('[Requestor] Dialog detected, clicking OK...');
      const okBtn = navDialog.getByRoleUI5('Button', { text: 'OK' }).first();
      await okBtn.click().catch(() => {});
    }

    // Wait for form to load — confirmLabel indicates form is ready
    await expect(this.page.getByRoleUI5('Label', { text: confirmLabel }).first()).toBeVisible(
      { timeout: 60000 }
    );
    console.log(`[Requestor] Form loaded - "${confirmLabel}" label visible`);

    // Click Cancel button
    await expect(this.page.getByRoleUI5('Button', { text: 'Cancel' })).toBeVisible({
      timeout: 20000,
    });
    await this.page.getByRoleUI5('Button', { text: 'Cancel' }).click();
    console.log('[Requestor] Clicked Cancel button');

    // Confirm cancellation in Comments dialog
    await this.page.waitForTimeout(1000);
    const confirmDialog = this.page.locator('.sapMDialog').last();
    await expect(confirmDialog).toBeVisible({ timeout: 10000 });
    const reasonInput = confirmDialog.locator('textarea').first();
    await expect(reasonInput).toBeVisible({ timeout: 5000 });
    await reasonInput.fill(reason);
    await confirmDialog.getByRoleUI5('Button', { text: 'Confirm' }).click();
    console.log('[Requestor] Confirmed cancellation');

    console.log(`[Requestor] ✅ CR ${crNumber} cancellation confirmed`);
  }

  /**
   * Accept Duplication Check (Requestor phase)
   * Được gọi khi CR có status DUPLICATE sau khi submit
   * Flow: Wait DUPLICATE → Click "..." menu → "Accept and submit" → Dialog fill → Submit → OK
   * @param crNumber - CR number đang ở status DUPLICATE
   * @param comment - Comment cho duplication accept (optional)
   */
  async acceptDuplication(crNumber: string, comment?: string): Promise<void> {
    console.log(`[Requestor] Accepting duplication check for CR: ${crNumber}`);

    // Wait for DUPLICATE status to appear
    await this.page.waitForTimeout(3000);

    // Navigate to My Request tab
    await this.page.getByRoleUI5('IconTabFilter', { text: 'My Request' }).click();
    await this.page.waitForTimeout(3000);

// Search for the CR
    const searchField = this.page.getByRole('searchbox').first();
    await searchField.fill(crNumber);
    await searchField.press('Enter');
    
    // Wait for page to reload after search (page reloads 2 times)
    await this.page.waitForTimeout(5000);

    // Find the specific row containing the CR number and click its "..." button
    // Using row that contains the CR number - filter for visible row
    const crRow = this.page.locator('tr').filter({ has: this.page.getByText(crNumber, { exact: true }) });
    await crRow.first().waitFor({ state: 'visible', timeout: 15000 });
    
    // Click the "..." button inside this row - use filter for visible button
    const menuButton = crRow.locator('button').filter({ hasNot: this.page.locator('.sapUiHidden') }).first();
    await menuButton.waitFor({ state: 'visible', timeout: 15000 });
    await menuButton.click();
    console.log('[Requestor] Clicked "..." menu for CR: ' + crNumber);

    // Wait for menu popover to render
    await this.page.waitForTimeout(2000);

    // Click "Accept and submit" menu item
    const menuItem = this.page.getByRoleUI5('MenuItem', { text: 'Accept and submit' });
    await expect(menuItem).toBeVisible({ timeout: 10000 });
    await menuItem.click();
    console.log('[Requestor] Clicked "Accept and submit"');

    // Wait for dialog and handle textarea
    await this.page.waitForTimeout(1000);

    // Click on TextArea in dialog (following codegen: locateUI5('//TextArea[1]'))
    const dialogTextArea = this.page.locator('textarea').first();
    await expect(dialogTextArea).toBeVisible({ timeout: 5000 });
    await dialogTextArea.click();
    console.log('[Requestor] Clicked TextArea in dialog');

    // Fill comment if provided
    if (comment) {
      await dialogTextArea.fill(comment);
      console.log(`[Requestor] Filled comment: ${comment}`);
    }

    // Click Submit button in dialog
    await this.page.getByRoleUI5('Button', { text: 'Submit' }).first().click();
    console.log('[Requestor] Clicked Submit in dialog');

    // Click OK to confirm
    await this.page.getByRoleUI5('Button', { text: 'OK' }).first().click();
    await this.page.waitForTimeout(1000);

    console.log(`[Requestor] ✅ Duplication accepted for CR ${crNumber}`);
  }

  /**
   * Mở form Copy Request từ CR number
   * Flow: Search CR → Menu → Copy request → Wait form load
   * @param crNumber - CR nguồn để copy
   */
  async copyRequest(crNumber: string): Promise<void> {
    console.log(`[Requestor] Copying CR: ${crNumber}`);

    const searchField = this.page.getByRoleUI5('SearchField');
    const menuButton = this.page.getByRoleUI5('Button', { text: '...' }).first();

    await searchField.fill(crNumber);
    await this.page.locator('[id$="requestHistorySearchField-search"]').click();
    await expect(menuButton).toBeVisible({ timeout: 15000 });

    await menuButton.click();
    await this.page.getByRoleUI5('MenuItem', { text: 'Copy request' }).click();

    // Đợi form load — Label Business Partner là signal
    // Wait for slow rendering (60s timeout)
    await expect(this.page.getByRoleUI5('Label', { text: 'Business Partner' }).first()).toBeVisible(
      {
        timeout: 60000,
      }
    );

    console.log(`[Requestor] ✅ Copy form opened for CR ${crNumber}`);
  }

  /**
   * Copy from Master Data (on premise) — Business Partner.
   * Flow: Master Data menu → Select object type → Search BP → Copy → Switch template (optional)
   * @param bpNumber - On-premise BP number (e.g. '3130')
   * @param templateName - Template name to switch to (optional)
   */
  async copyFromMasterData(bpNumber: string, templateName?: string): Promise<void> {
    console.log(`[Requestor] Copying from Master Data: BP ${bpNumber}`);

    await this.page.getByRoleUI5('IconTabFilter', { text: 'Master Data' }).click();
    // Wait for Search Help panel to load
    await this.page.waitForSelector('.sapUiLocalBusyIndicator', { state: 'hidden', timeout: 30000 }).catch(() => {});
    await this.page.waitForTimeout(2000);

    await this.page.locator('[id$="objecttype-arrow"]').click();
    await this.page.getByRole('option', { name: 'Business Partner' }).click();
    console.log('[Requestor] Selected object type: Business Partner');

    // Select Search Method = SEARCH
    await this.page.locator('[id$="variantMana-arrow"]').click();
    await this.page.getByRole('option', { name: 'SEARCH', exact: true }).click();
    console.log('[Requestor] Selected Search Method: SEARCH');

    // Wait for filter fields to appear after selecting SEARCH
    await this.page.waitForTimeout(2000);

    // Fill BP number in the filter input under "Business Partner" label
    const bpInput = this.page.locator('[id$="filterBarID"] input[type="text"]').first();
    await expect(bpInput).toBeVisible({ timeout: 15000 });
    await bpInput.click();
    await bpInput.fill(bpNumber);

    await this.page.getByRoleUI5('Button', { text: 'Search' }).first().click();

    const menuButton = this.page.getByRoleUI5('Button', { text: '...' }).first();
    await expect(menuButton).toBeVisible({ timeout: 30000 });
    console.log('[Requestor] Search results ready');

    await expect(this.page.getByRoleUI5('Text', { text: bpNumber })).toBeVisible({
      timeout: 10000,
    });
    console.log(`[Requestor] Verified Business Partner: ${bpNumber}`);

    await expect(this.page.getByRoleUI5('ObjectStatus', { text: 'ACTIVATED' })).toBeVisible({
      timeout: 10000,
    });

    await menuButton.click();

    await this.page.getByRole('menuitem', { name: 'Copy' }).click();

    if (templateName) {
      console.log(`[Requestor] Switching to template: ${templateName}`);

      const switchBtn = this.page.getByRoleUI5('Button', { text: 'Switch templates' });
      await expect(switchBtn).toBeVisible({ timeout: 30000 });
      await expect(switchBtn).toBeEnabled({ timeout: 60000 });
      await switchBtn.click();

      const templateSearch = this.page.getByRole('searchbox', { name: 'Search' });
      await expect(templateSearch).toBeVisible({ timeout: 10000 });
      await templateSearch.fill(templateName);

      await this.page.locator('[id$="templateChangeListTab-searchField-search"]').click();

      await this.page.getByText(templateName, { exact: true }).click();

      await expect(
        this.page.locator('label').filter({ hasText: 'Business Partner' }).first()
      ).toBeVisible({ timeout: 60000 });

      await this.page
        .waitForSelector('.sapUiLocalBusyIndicator', { state: 'hidden', timeout: 60000 })
        .catch(() => {});
      await this.page.waitForTimeout(5000);
    }

    console.log(`[Requestor] Copied from Master Data: BP ${bpNumber}`);
  }

  /**
   * Copy from Master Data (on premise) — Product.
   * Flow: Master Data menu → Select Product → Fill Product ID → Search → Copy → Switch template
   * @param productNumber - On-premise Product number (e.g. '87712')
   * @param templateName - Template name to switch to (optional)
   * @param confirmLabel - Label text to wait for after form loads (default: 'Material Number')
   */
  async copyFromMasterDataProduct(
    productNumber: string,
    templateName?: string,
    confirmLabel = 'Product Number'
  ): Promise<void> {
    console.log(`[Requestor] Copying from Master Data: Product ${productNumber}`);

    await this.page.getByRoleUI5('IconTabFilter', { text: 'Master Data' }).click();

    await this.page.waitForTimeout(3000);

    await this.page.waitForTimeout(2000);
    await this.page.locator('[id$="objecttype-arrow"]').click();

    await this.page.waitForTimeout(2000);

    await this.page.getByRole('option', { name: 'Product' }).click();
    console.log('[Requestor] Selected object type: Product');

    await this.page.waitForTimeout(2000);

    // Select Search Method = Material Number
    await this.page.waitForTimeout(2000);
    await this.page.locator('[id$="variantMana-arrow"]').click();
    await this.page.getByRole('option', { name: 'Material Number', exact: true }).click();
    console.log('[Requestor] Selected Search Method: Material Number');

    await this.page.waitForTimeout(2000);

    const searchInput = this.page.locator('[id$="filterBarID"] input[type="text"]').first();
    await expect(searchInput).toBeVisible({ timeout: 15000 });
    await searchInput.click();
    await searchInput.fill(productNumber);

    await this.page.getByRoleUI5('Button', { text: 'Search' }).click();

    await this.page
      .getByRole('button', { name: '...' })
      .waitFor({ state: 'visible', timeout: 30000 });
    console.log('[Requestor] Search results ready');

    await expect(this.page.getByRoleUI5('Text', { text: productNumber })).toBeVisible({
      timeout: 10000,
    });
    console.log(`[Requestor] Verified Product: ${productNumber}`);

    await expect(this.page.getByRoleUI5('ObjectStatus', { text: 'ACTIVATED' })).toBeVisible({
      timeout: 10000,
    });

    await this.page.getByRole('button', { name: '...' }).click();

    await this.page.getByRole('menuitem', { name: 'Copy' }).click();

    if (templateName) {
      console.log(`[Requestor] Switching to template: ${templateName}`);

      const switchBtn = this.page.getByRoleUI5('Button', { text: 'Switch templates' });
      await expect(switchBtn).toBeVisible({ timeout: 30000 });
      await expect(switchBtn).toBeEnabled({ timeout: 60000 });
      await switchBtn.click();

      const templateSearch = this.page.getByRole('searchbox', { name: 'Search' });
      await expect(templateSearch).toBeVisible({ timeout: 10000 });
      await templateSearch.fill(templateName);

      await this.page.locator('[id$="templateChangeListTab-searchField-search"]').click();

      await this.page.getByText(templateName, { exact: true }).click();

      await expect(
        this.page.locator('label').filter({ hasText: confirmLabel }).first()
      ).toBeVisible({ timeout: 60000 });

      await this.page
        .waitForSelector('.sapUiLocalBusyIndicator', { state: 'hidden', timeout: 60000 })
        .catch(() => {});
      await this.page.waitForTimeout(5000);
    }

    console.log(`[Requestor] Copied from Master Data: Product ${productNumber}`);
  }
}

export function createRequestorActions(page: Page): RequestorActions {
  return new RequestorActions(page);
}
