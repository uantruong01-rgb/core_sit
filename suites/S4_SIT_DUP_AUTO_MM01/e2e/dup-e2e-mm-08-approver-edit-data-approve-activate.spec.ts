﻿﻿﻿import { test } from '@playwright/test';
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

const TD = getTestData('dup-e2e-mm-08');

test.describe('DUP-E2E-MM-08: Copy CR -> Dup Check -> Approver Edits Data -> Approve -> Activate', () => {
  test('Full flow: Copy CR -> Dup Check -> Approver edits data -> Approve -> Activate', async ({ browser }) => {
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

    const requestor = createRequestorActions(requestorPage);
    const approver = createApproverActions(approverPage);
    const steward = createStewardActions(stewardPage);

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
      console.log('  PHASE 2: APPROVER  -  Edit Data & Approve');
      console.log('======================================');

      await loginAs(approverPage, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox.goto();
      await myInbox.searchCR(newCR);
      await myInbox.openCRDetail(newCR, 'Product', 'Product Number');

      console.log(`[Approver] Changing priority to ${TD.editData.priority}...`);
      await approver.changePriority(TD.editData.priority);
      console.log(`[Approver] [OK] Priority changed to ${TD.editData.priority}`);

      // Note: For environments where updating Basic Text / Language from Approver is not applicable
      // console.log(`[Approver] Updating Basic Text / Language to "${TD.editData.basicTextLanguage}"...`);
      // await approverProductForm.updateBasicTextLanguage(TD.editData.basicTextLanguage);
      // console.log(`[Approver] [OK] Basic Text / Language updated`);

      await approver.approve(newCR);
      await approver.acceptDuplication(newCR, suiteConfig.comments.approverAcceptDuplication);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} approved with edits`);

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
      console.log(`[OK] DUP-E2E-MM-08 PASSED  -  approver-edit-data-approve-activate`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: COPY CR -> SUBMITTED -> APPROVED (edited) -> ACTIVATED`);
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
