﻿﻿﻿﻿﻿import { test } from '@playwright/test';
import { MyRequestPage } from '../../../pages/MyRequestPage';
import { CopyRequestForm } from '../../../pages/CopyRequestForm';
import { ProductRequestForm } from '../../../pages/forms/ProductRequestForm';
import { MyInboxPage } from '../../../pages/MyInboxPage';
import { ActivationPage } from '../../../pages/ActivationPage';
import { AdminPage } from '../../../pages/AdminPage';
import { loginAs } from '../../../helpers/auth';
import { suiteConfig, getTestData, generateTimestamp } from '../suite.config';
import { createRequestorActions } from '../../../pages/actions/RequestorActions';
import { createAdminActions } from '../../../pages/actions/AdminActions';
import { createApproverActions } from '../../../pages/actions/ApproverActions';
import { createStewardActions } from '../../../pages/actions/StewardActions';

const TD = getTestData('dup-e2e-mm-13');

test.describe('DUP-E2E-MM-13: Multi-level Approver (2 levels) with Duplication Check', () => {
  test('Full flow: Config -> Submit -> Dup Check -> Accept -> 2 Approvals -> Activate', async ({ browser }) => {
    test.setTimeout(suiteConfig.timeouts.e2eTest);

    const adminCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const requestorCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const approver1Ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const approver2Ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const stewardCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });

    const adminPage = await adminCtx.newPage();
    const requestorPage = await requestorCtx.newPage();
    const approver1Page = await approver1Ctx.newPage();
    const approver2Page = await approver2Ctx.newPage();
    const stewardPage = await stewardCtx.newPage();

    await adminPage.evaluate(() => { document.title = '[ADMIN] SimpleMDG'; });
    await requestorPage.evaluate(() => { document.title = '[REQUESTOR] SimpleMDG'; });
    await approver1Page.evaluate(() => { document.title = '[APPROVER1] SimpleMDG'; });
    await approver2Page.evaluate(() => { document.title = '[APPROVER2] SimpleMDG'; });
    await stewardPage.evaluate(() => { document.title = '[STEWARD] SimpleMDG'; });

    const admin = new AdminPage(adminPage);
    const myRequest = new MyRequestPage(requestorPage);
    const form = new CopyRequestForm(requestorPage);
    const productForm = new ProductRequestForm(requestorPage);
    const myInbox1 = new MyInboxPage(approver1Page);
    const myInbox2 = new MyInboxPage(approver2Page);
    const activation = new ActivationPage(stewardPage);

    const adminActions = createAdminActions(adminPage);
    const requestor = createRequestorActions(requestorPage);
    const approver1 = createApproverActions(approver1Page);
    const approver2 = createApproverActions(approver2Page);
    const steward = createStewardActions(stewardPage);

    let newCR = '';

    try {
      console.log('\n======================================');
      console.log('  PHASE 1: ADMIN  -  Configure Approver');
      console.log('======================================');

      await loginAs(adminPage, suiteConfig.accounts.admin.user, suiteConfig.accounts.admin.pass);
      console.log('[Admin] [OK] Logged in successfully');

      await admin.gotoProcessDesigner();
      await admin.searchTemplate('DUP_AUTO_MM01');
      await admin.openTemplate('DUP_AUTO_MM01');

      await adminActions.configureMultiApprover([TD.approverKey]);

      console.log('\n[OK] PHASE 1 COMPLETE  -  Single approver configured');
      console.log(`    Approver: ${TD.approverKey} (seq 20)`);

      console.log('\n======================================');
      console.log('  PHASE 2: REQUESTOR  -  Copy CR & Submit (with Dup Check)');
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
      console.log(`[Requestor] [OK] CR created: ${newCR}`);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      console.log(`[Requestor] CR ${newCR} -> DUPLICATE (duplication check triggered)`);

      await requestor.acceptDuplication(newCR, suiteConfig.comments.requestorAcceptDuplication);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterSubmit);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterSubmit);

      console.log(`\n[OK] PHASE 2 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.afterSubmit}`);

      console.log('\n======================================');
      console.log('  PHASE 3: APPROVER 1  -  Approve CR');
      console.log('======================================');

      await loginAs(approver1Page, suiteConfig.accounts.approver.user, suiteConfig.accounts.approver.pass);
      await myInbox1.goto();
      await myInbox1.searchCR(newCR);
      await myInbox1.page.getByRoleUI5('Link', { text: newCR }).first().click();
      await myInbox1.page.waitForTimeout(5000);
      await approver1.approve(newCR, suiteConfig.comments.approverApprove);
      await approver1.acceptDuplication(newCR, suiteConfig.comments.approverAcceptDuplication);

      console.log(`\n[OK] PHASE 3 COMPLETE  -  CR ${newCR} approved by Approver 1`);

      console.log('\n======================================');
      console.log('  PHASE 4: APPROVER 2  -  Approve CR');
      console.log('======================================');

      await loginAs(approver2Page, suiteConfig.accounts.approver2.user, suiteConfig.accounts.approver2.pass);
      await myInbox2.goto();
      await myInbox2.searchCR(newCR);
      await myInbox2.openCRDetail(newCR, 'Product', 'Product Number');
      await approver2.approve(newCR, suiteConfig.comments.approverApprove);
      await approver2.acceptDuplication(newCR, suiteConfig.comments.approverAcceptDuplication);

      console.log(`\n[OK] PHASE 4 COMPLETE  -  CR ${newCR} approved by Approver 2`);

      console.log('\n Cross-verify: Requestor verify APPROVED ');
      await myRequest.goto();
      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterApprover2);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterApprover2);
      console.log(`[OK] Cross-verify: CR ${newCR} -> ${TD.expectedStatuses.afterApprover2}`);

      console.log('\n======================================');
      console.log('  PHASE 5: STEWARD  -  Activate CR');
      console.log('======================================');

      await loginAs(stewardPage, suiteConfig.accounts.steward.user, suiteConfig.accounts.steward.pass);
      await activation.goto();
      await steward.search(newCR);
      await steward.verifyStatus('UNASSIGNED');
      await steward.assign(newCR);
      await steward.verifyStatus('ASSIGNED');

      await steward.approve(newCR);
      await steward.acceptDuplication(newCR, suiteConfig.comments.stewardAcceptDuplication);

      await steward.verifyStatus('INPROGRESS');
      await steward.waitForActivated(newCR);
      await steward.verifyStatus(TD.expectedStatuses.activationStatus);

      console.log(`\n[OK] PHASE 5 COMPLETE  -  CR ${newCR} -> ${TD.expectedStatuses.activationStatus}`);

      console.log('\n Cross-verify: Requestor verify APPROVED + ACTIVATED ');
      await myRequest.goto();
      await myRequest.searchCRForVerify(newCR);
      await myRequest.verifyBothStatuses(
        newCR,
        TD.expectedStatuses.afterApprover2,
        TD.expectedStatuses.activationStatus
      );
      console.log(`[OK] Cross-verify: CR ${newCR} -> APPROVED + ACTIVATED`);

      console.log('\n======================================');
      console.log('  PHASE 6: ADMIN  -  Reset Config');
      console.log('======================================');

      await admin.gotoProcessDesigner();
      await admin.searchTemplate('DUP_AUTO_MM01');
      await admin.openTemplate('DUP_AUTO_MM01');

      await adminActions.resetMultiApprover(TD.approverKey);

      console.log(`\n[OK] PHASE 6 COMPLETE  -  Multi-approver config reset`);

      console.log('\n======================================');
      console.log(`[OK] DUP-E2E-MM-13 PASSED  -  multi-approver-2level`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: CONFIG -> SUBMIT -> DUP CHECK -> ACCEPT -> APPROVER1 -> APPROVER2 -> ACTIVATED`);
      console.log(`   Duplication Check:  Requestor submit,  Approver1,  Approver2,  Steward`);
      console.log(`   Multi-context:  ADMIN,  REQUESTOR,  APPROVER1,  APPROVER2,  STEWARD`);
      console.log('======================================');
    } finally {
      console.log('\n[Cleanup] Closing all contexts...');
      await adminCtx.close();
      await requestorCtx.close();
      await approver1Ctx.close();
      await approver2Ctx.close();
      await stewardCtx.close();
      console.log('[Cleanup] [OK] All contexts closed');
    }
  });
});
