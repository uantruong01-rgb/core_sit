import { test } from '@playwright/test';
import { MyRequestPage } from '../../../pages/MyRequestPage';
import { CopyRequestForm } from '../../../pages/CopyRequestForm';
import { ProductRequestForm } from '../../../pages/forms/ProductRequestForm';
import { MyInboxPage } from '../../../pages/MyInboxPage';
import { ActivationPage } from '../../../pages/ActivationPage';
import { loginAs } from '../../../helpers/auth';
import { suiteConfig, getTestData, generateTimestamp } from '../suite.config';
import { createApproverActions } from '../../../pages/actions/ApproverActions';
import { createStewardActions } from '../../../pages/actions/StewardActions';

const TD = getTestData('e2e-mm-08');

test.describe('E2E-MM-08: Copy Request -> Approver edits data -> Approve -> Activate', () => {
  test('Full flow: Copy CR -> Approver edits data + priority -> Approve -> Steward Activate', async ({ browser }) => {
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
    const approverProductForm = new ProductRequestForm(approverPage);
    const myInbox = new MyInboxPage(approverPage);
    const activation = new ActivationPage(stewardPage);

    const approver = createApproverActions(approverPage);
    const steward = createStewardActions(stewardPage);

    let newCR = '';

    try {
      console.log('\n======================================');
      console.log('  PHASE 1: REQUESTOR  -  Copy CR & Submit');
      console.log('======================================');

      const timestamp = generateTimestamp();
      const langDesc = `${TD.languageDescriptionPrefix}${timestamp}`;

      await myRequest.login();
      await myRequest.goto();
      await myRequest.openCopyRequest(suiteConfig.sourceCRs.default, 'Product Number');

      await myRequest.fillHeader({
        description: TD.description,
        priority: TD.priority,
        reason: TD.reason,
        notes: TD.notes,
      });

      await productForm.updateLanguageDescription(langDesc);
      // Note: For environments with Old Material Number field
      // await productForm.updateOldMaterialNumber(timestamp);
      newCR = await form.submit(suiteConfig.comments.requestorSubmit);
      console.log(`[Requestor] CR created: ${newCR}`);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterSubmit);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterSubmit);

      console.log(`\n[OK] PHASE 1 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterSubmit}`);

      console.log('\n======================================');
      console.log('  PHASE 2: APPROVER  -  Edit data + priority + Approve');
      console.log('======================================');

      await loginAs(approverPage, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');

      // Approver changes priority
      console.log(`[Approver] Changing priority to ${TD.editData.priority}...`);
      await approver.changePriority(TD.editData.priority);
      console.log(`[Approver] [OK] Priority changed to ${TD.editData.priority}`);

      // Approver edits Language Description
      console.log(`[Approver] Editing Language Description to "${TD.editData.languageDescription}"...`);
      await approverProductForm.updateLanguageDescription(TD.editData.languageDescription);
      console.log(`[Approver] [OK] Language Description updated`);

      // // Approver updates Basic Text / Language
      // console.log(`[Approver] Updating Basic Text / Language to "${TD.editData.basicTextLanguage}"...`);
      // await approverProductForm.updateBasicTextLanguage(TD.editData.basicTextLanguage);
      // console.log(`[Approver] [OK] Basic Text / Language updated`);

      await approver.approve(newCR, suiteConfig.comments.approverApprove);
      await myInbox.verifyCRLeft(newCR);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterApprove}`);

      console.log('\n======================================');
      console.log('  PHASE 3: STEWARD  -  Assign & Activate');
      console.log('======================================');

      await loginAs(stewardPage, suiteConfig.accounts.steward.user, suiteConfig.accounts.steward.pass);
      await activation.goto();
      await steward.search(newCR);
      await steward.verifyStatus('UNASSIGNED');
      await steward.assign(newCR);
      await steward.verifyStatus('ASSIGNED');
      await steward.approve(newCR);
      await steward.waitForActivated(newCR);

      console.log(`\n[OK] PHASE 3 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.activationStatus}`);

      console.log('\n======================================');
      console.log(`[OK] E2E-MM-08 PASSED`);
      console.log(`   CR: ${newCR}`);
      console.log('   Flow: COPY CR -> SUBMITTED -> EDITED -> APPROVED -> ACTIVATED');
      console.log('   Multi-context: [OK] REQUESTOR, [OK] APPROVER, [OK] STEWARD');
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

