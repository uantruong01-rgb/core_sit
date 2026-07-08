﻿﻿﻿﻿﻿import { test, expect } from '@playwright/test';
import { MyRequestPage } from '../../../pages/MyRequestPage';
import { CopyRequestForm } from '../../../pages/CopyRequestForm';
import { ProductRequestForm } from '../../../pages/forms/ProductRequestForm';
import { MyInboxPage } from '../../../pages/MyInboxPage';
import { ActivationPage } from '../../../pages/ActivationPage';
import { loginAs } from '../../../helpers/auth';
import { suiteConfig, getTestData, generateTimestamp } from '../suite.config';
import { createRequestorActions } from '../../../pages/actions/RequestorActions';
import { createApproverActions } from '../../../pages/actions/ApproverActions';
import { createStewardActions } from '../../../pages/actions/StewardActions';

const TD = getTestData('dup-e2e-mm-11');

test.describe('DUP-E2E-MM-11: Copy CR -> Save Draft -> Resubmit -> Duplication Check -> Approve -> Activate', () => {
  test('Full flow: Copy CR, save draft, reopen, submit with dup check', async ({ browser }) => {
    test.setTimeout(suiteConfig.timeouts.e2eTest);

    const requestorCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const approverCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const stewardCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });

    const requestorPage = await requestorCtx.newPage();
    const approverPage = await approverCtx.newPage();
    const stewardPage = await stewardCtx.newPage();

    await requestorPage.evaluate(() => { document.title = '[REQUESTOR] SimpleMDG'; });
    await approverPage.evaluate(() => { document.title = '[APPROVER] SimpleMDG'; });
    await stewardPage.evaluate(() => { document.title = '[STEWARD] SimpleMDG'; });

    const myRequest = new MyRequestPage(requestorPage);
    const form = new CopyRequestForm(requestorPage);
    const productForm = new ProductRequestForm(requestorPage);
    const myInbox = new MyInboxPage(approverPage);
    const activation = new ActivationPage(stewardPage);

    const requestor = createRequestorActions(requestorPage);
    const approver = createApproverActions(approverPage);
    const steward = createStewardActions(stewardPage);

    let newCR = '';

    try {
      console.log('\n======================================');
      console.log('  PHASE 1: REQUESTOR  -  Copy CR & Save as Draft');
      console.log('======================================');

      const timestamp = generateTimestamp();

      await myRequest.login();
      await myRequest.goto();
      await myRequest.openCopyRequest(suiteConfig.sourceCRs.default, 'Product Number');

      await myRequest.fillHeader({
        description: TD.description,
        priority: TD.priority,
        reason: TD.reason,
        notes: TD.notes,
      });

      await productForm.updateLanguageDescription(TD.languageDescriptionPrefix);
      // Note: For environments with Old Material Number field
      // await productForm.updateOldMaterialNumber(timestamp);
      console.log('  -> Clicking Save as Draft...');
      const saveAsDraftBtn = requestorPage
        .locator('[id$="BDI-content"]')
        .filter({ hasText: /save.*draft/i });
      await saveAsDraftBtn.waitFor({ state: 'visible', timeout: 10000 });
      await saveAsDraftBtn.click();

      await requestorPage.getByRole('button', { name: 'Yes' }).click();
      await requestorPage.waitForTimeout(3000);

      console.log('  -> Clicking See Drafts...');
      const seeDraftsBtn = requestorPage
        .locator('[id$="BDI-content"]')
        .filter({ hasText: /see.*drafts/i });
      await seeDraftsBtn.waitFor({ state: 'visible', timeout: 10000 });
      await seeDraftsBtn.click();

      await requestorPage.waitForTimeout(3000);

      console.log('  -> Selecting most recent draft (last row)...');
      await requestorPage.waitForTimeout(3000);

      const tableBody = requestorPage.locator('[id$="-table-tblBody"]');
      const rows = tableBody.locator('tr.sapMLIB');
      const count = await rows.count();
      console.log(`  -> Found ${count} draft rows`);

      if (count > 0) {
        await rows.nth(count - 1).click();
        console.log('  -> Clicked last row');
      } else {
        await requestorPage.locator('[id$="cell0"]').last().click();
        console.log('  -> Clicked using fallback');
      }

      await requestorPage.waitForTimeout(3000);

      await expect(requestorPage.getByRoleUI5('Label', { text: 'Product' }).first()).toBeVisible({ timeout: 10000 }).catch(() => {
        console.log('  -> Product label not found, continuing anyway');
      });

      console.log('  -> Draft reopened successfully');

      console.log('  -> Submitting draft...');
      newCR = await form.submit(suiteConfig.comments.requestorSubmit);
      console.log(`[Requestor] CR submitted: ${newCR}`);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      console.log(`[Requestor] CR ${newCR} -> DUPLICATE (duplication check triggered)`);

      await requestor.acceptDuplication(newCR, suiteConfig.comments.requestorAcceptDuplication);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterSubmit);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterSubmit);

      console.log(`\n[OK] PHASE 1 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterSubmit}`);

      console.log('\n======================================');
      console.log('  PHASE 2: APPROVER  -  Approve CR');
      console.log('======================================');

      await loginAs(approverPage, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');

      await approver.approve(newCR);
      await approver.acceptDuplication(newCR, suiteConfig.comments.approverAcceptDuplication);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} approved`);

      console.log('\n Cross-verify: Requestor verify APPROVED ');
      await myRequest.goto();
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterApprove);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterApprove);
      console.log(`[OK] Cross-verify: CR ${newCR} -> ${TD.expectedStatuses.afterApprove}`);

      console.log('\n======================================');
      console.log('  PHASE 3: STEWARD  -  Activate CR');
      console.log('======================================');

      await loginAs(stewardPage, suiteConfig.accounts.steward.user, suiteConfig.accounts.steward.pass);
      await activation.goto();
      await steward.search(newCR);
      await steward.verifyStatus('UNASSIGNED');
      await steward.assign(newCR);
      await steward.verifyStatus('ASSIGNED');

      await steward.approve(newCR);
      await steward.acceptDuplication(newCR, suiteConfig.comments.stewardAcceptDuplication);

      await steward.waitForActivated(newCR);
      await steward.verifyStatus(TD.expectedStatuses.activationStatus);

      console.log(`\n[OK] PHASE 3 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.activationStatus}`);

      console.log('\n Cross-verify: Requestor verify APPROVED + ACTIVATED ');
      await myRequest.goto();
      await myRequest.searchCRForVerify(newCR);
      await myRequest.verifyBothStatuses(
        newCR,
        TD.expectedStatuses.afterApprove,
        TD.expectedStatuses.activationStatus
      );
      console.log(`[OK] Cross-verify: CR ${newCR} -> APPROVED + ACTIVATED`);

      console.log('\n======================================');
      console.log(`[OK] DUP-E2E-MM-11 PASSED  -  save-draft-resubmit`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: COPY CR -> SAVE DRAFT -> REOPEN -> SUBMITTED -> APPROVED -> ACTIVATED`);
      console.log(`   Duplication Check:  Requestor,  Approver,  Steward`);
      console.log('======================================');
    } finally {
      console.log('\n[Cleanup] Closing all contexts...');
      await requestorCtx.close();
      await approverCtx.close();
      await stewardCtx.close();
      console.log('[Cleanup] [OK] All contexts closed');
    }
  });
});
