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

const TD = getTestData('e2e-mm-07');

test.describe('E2E-MM-07: Copy Request -> Approver Rework -> Resubmit -> Approve -> Activate', () => {
  test('Full flow: Copy CR -> Approver Rework to Requestor -> Resubmit -> Approve -> Activate', async ({ browser }) => {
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
      console.log('  PHASE 2: APPROVER  -  Rework to Requestor');
      console.log('======================================');

      await loginAs(approverPage, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');
      await approver.reworkToRequestor(newCR, suiteConfig.comments.approverRework);
      await myInbox.verifyCRLeft(newCR);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} -> REWORK (sent to Requestor)`);

      console.log('\n-- Cross-verify: Requestor verify REWORK --');
      await myRequest.goto();
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterRework);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterRework);
      console.log(`[OK] Cross-verify: CR ${newCR} -> ${TD.expectedStatuses.afterRework}`);

      console.log('\n======================================');
      console.log('  PHASE 3: REQUESTOR  -  Resubmit CR');
      console.log('======================================');

      await myRequest.resubmit(newCR, suiteConfig.comments.requestorSubmit, 'Product Number');
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterResubmit);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterResubmit);

      console.log(`\n[OK] PHASE 3 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterResubmit}`);

      console.log('\n======================================');
      console.log('  PHASE 4: APPROVER  -  Approve CR');
      console.log('======================================');

      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');
      await approver.approve(newCR, suiteConfig.comments.approverApprove);
      await myInbox.verifyCRLeft(newCR);

      console.log(`\n[OK] PHASE 4 COMPLETE  -  CR ${newCR} approved`);

      console.log('\n-- Cross-verify: Requestor verify APPROVED --');
      await myRequest.goto();
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterApprove);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterApprove);
      console.log(`[OK] Cross-verify: CR ${newCR} -> ${TD.expectedStatuses.afterApprove}`);

      console.log('\n======================================');
      console.log('  PHASE 5: STEWARD  -  Assign & Activate');
      console.log('======================================');

      await loginAs(stewardPage, suiteConfig.accounts.steward.user, suiteConfig.accounts.steward.pass);
      await activation.goto();
      await steward.search(newCR);
      await steward.verifyStatus('UNASSIGNED');
      await steward.assign(newCR);
      await steward.verifyStatus('ASSIGNED');
      await steward.approve(newCR);
      await steward.waitForActivated(newCR);

      console.log(`\n[OK] PHASE 5 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.activationStatus}`);

      console.log('\n======================================');
      console.log(`[OK] E2E-MM-07 PASSED`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: COPY CR -> SUBMITTED -> REWORK -> PENDING_APPROVAL -> APPROVED -> ACTIVATED`);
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

