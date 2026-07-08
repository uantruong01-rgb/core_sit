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
import { createRequestorActions } from '../../../pages/actions/RequestorActions';

const TD = getTestData('e2e-mm-05');

test.describe('E2E-MM-05: Copy Request -> Approve -> Steward Rework -> Requestor Cancel', () => {
  test('Full flow: Copy CR -> Approve -> Steward Rework -> Requestor Cancel', async ({ browser }) => {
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

    const approver = createApproverActions(approverPage);
    const steward = createStewardActions(stewardPage);
    const requestorActions = createRequestorActions(requestorPage);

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
      console.log('  PHASE 2: APPROVER  -  Approve CR');
      console.log('======================================');

      await loginAs(approverPage, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');
      await approver.approve(newCR);
      await myInbox.verifyCRLeft(newCR);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} approved`);

      console.log('\n-- Cross-verify: Requestor verify APPROVED --');
      await myRequest.goto();
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterApprove);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterApprove);
      console.log(`[OK] Cross-verify: CR ${newCR} -> ${TD.expectedStatuses.afterApprove}`);

      console.log('\n======================================');
      console.log('  PHASE 3: STEWARD  -  Assign & Rework CR');
      console.log('======================================');

      await loginAs(stewardPage, suiteConfig.accounts.steward.user, suiteConfig.accounts.steward.pass);
      await activation.goto();
      await steward.search(newCR);
      await steward.verifyStatus('UNASSIGNED');
      await steward.assign(newCR);
      await steward.verifyStatus('ASSIGNED');
      await steward.rework(newCR, 'Steward rework this CR to requestor !');
      await steward.verifyStatus('REWORK');

      console.log(`\n[OK] PHASE 3 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterRework}`);

      console.log('\n======================================');
      console.log('  PHASE 4: REQUESTOR  -  Cancel CR');
      console.log('======================================');

      await myRequest.goto();
      await myRequest.searchCR(newCR);
      await requestorActions.cancelFromDetail(newCR, 'Product Number');
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterCancel);

      console.log(`\n[OK] PHASE 4 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterCancel}`);

      console.log('\n======================================');
      console.log(`[OK] E2E-MM-05 PASSED`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: COPY CR -> SUBMITTED -> APPROVED -> REWORK -> CANCELLED`);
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

