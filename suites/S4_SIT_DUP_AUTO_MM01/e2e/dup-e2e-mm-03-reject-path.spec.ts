﻿﻿﻿﻿﻿import { test } from '@playwright/test';
import { MyRequestPage } from '../../../pages/MyRequestPage';
import { CopyRequestForm } from '../../../pages/CopyRequestForm';
import { ProductRequestForm } from '../../../pages/forms/ProductRequestForm';
import { MyInboxPage } from '../../../pages/MyInboxPage';
import { loginAs } from '../../../helpers/auth';
import { suiteConfig, getTestData, generateTimestamp } from '../suite.config';
import { createRequestorActions } from '../../../pages/actions/RequestorActions';
import { createApproverActions } from '../../../pages/actions/ApproverActions';

const TD = getTestData('dup-e2e-mm-03');

test.describe('DUP-E2E-MM-03: Copy CR -> Duplication Check -> Approver Reject', () => {
  test('Full flow: Copy CR -> Dup Check -> Approver Reject', async ({ browser }) => {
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

    const requestor = createRequestorActions(requestorPage);
    const approver = createApproverActions(approverPage);

    let newCR = '';

    try {
      console.log('\n======================================');
      console.log('  PHASE 1: REQUESTOR  -  Copy CR & Submit (with Dup Check)');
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
      newCR = await form.submit(suiteConfig.comments.requestorSubmit);
      console.log(`[Requestor] CR created: ${newCR}`);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      console.log(`[Requestor] CR ${newCR} -> DUPLICATE (duplication check triggered)`);

      await requestor.acceptDuplication(newCR, suiteConfig.comments.requestorAcceptDuplication);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterSubmit);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterSubmit);

      console.log(`\n[OK] PHASE 1 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterSubmit}`);

      console.log('\n======================================');
      console.log('  PHASE 2: APPROVER  -  Reject CR');
      console.log('======================================');

      await loginAs(approverPage, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');
      await approver.reject(newCR, suiteConfig.comments.approverReject);
      await myInbox.verifyCRLeft(newCR);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} rejected`);

      console.log('\n Cross-verify: Requestor verify REJECTED ');
      await myRequest.goto();
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterReject);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterReject);
      console.log(`[OK] Cross-verify: CR ${newCR} -> ${TD.expectedStatuses.afterReject}`);

      console.log('\n======================================');
      console.log(`[OK] DUP-E2E-MM-03 PASSED  -  reject-path`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: COPY CR -> SUBMITTED -> REJECTED`);
      console.log(`   Duplication Check:  Requestor submit`);
      console.log(`   Cross-role verify:  REJECTED`);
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
