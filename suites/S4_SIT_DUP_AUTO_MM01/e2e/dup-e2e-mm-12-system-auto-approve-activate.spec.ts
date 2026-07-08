﻿﻿﻿﻿﻿import { test } from '@playwright/test';
import { MyRequestPage } from '../../../pages/MyRequestPage';
import { CopyRequestForm } from '../../../pages/CopyRequestForm';
import { ProductRequestForm } from '../../../pages/forms/ProductRequestForm';
import { AdminPage } from '../../../pages/AdminPage';
import { loginAs } from '../../../helpers/auth';
import { suiteConfig, getTestData, generateTimestamp } from '../suite.config';
import { createAdminActions } from '../../../pages/actions/AdminActions';
import { createRequestorActions } from '../../../pages/actions/RequestorActions';

const TD = getTestData('dup-e2e-mm-12');

test.describe('DUP-E2E-MM-12: Admin Config - System Approve + System Activate (with Dup Check)', () => {
  test('Full flow: Config auto -> Submit -> Dup Check -> Accept -> Verify ACTIVATED', async ({ browser }) => {
    test.setTimeout(600000);

    const adminCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const requestorCtx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });

    const adminPage = await adminCtx.newPage();
    const requestorPage = await requestorCtx.newPage();

    await adminPage.evaluate(() => { document.title = '[ADMIN] SimpleMDG'; });
    await requestorPage.evaluate(() => { document.title = '[REQUESTOR] SimpleMDG'; });

    const admin = new AdminPage(adminPage);
    const myRequest = new MyRequestPage(requestorPage);
    const form = new CopyRequestForm(requestorPage);
    const productForm = new ProductRequestForm(requestorPage);

    const adminActions = createAdminActions(adminPage);

    let newCR = '';

    try {
      console.log('\n======================================');
      console.log('  PHASE 1: ADMIN  -  Enable Auto Config');
      console.log('======================================');

      await loginAs(adminPage, suiteConfig.accounts.admin.user, suiteConfig.accounts.admin.pass);
      console.log('[Admin] Logged in successfully');

      await adminPage.getByText('Process Designer', { exact: true }).click();
      await adminPage.waitForTimeout(5000);

      await admin.searchTemplate('DUP_AUTO_MM01');
      await admin.openTemplate('DUP_AUTO_MM01');

      await admin.gotoWorkflowSettings();
      await admin.gotoConditionSettings();
      await admin.searchConditionTable(TD.conditionType);
      await admin.clickEditConditionTable(TD.conditionType);
      await adminActions.enableSystemApprove();
      await admin.navigateBack();
      await adminPage.waitForTimeout(2000);

      await admin.gotoTemplateSettings();
      await adminActions.enableSystemActivate();
      await admin.saveTemplate();
      await admin.activateTemplate();

      console.log('\n[OK] PHASE 1 COMPLETE - Auto Approve + Auto Activate enabled');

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
      console.log(`[Requestor] CR created: ${newCR}`);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      await myRequest.verifyStatus(newCR, TD.expectedStatuses.afterDuplicationCheck);
      console.log(`[Requestor] CR ${newCR} -> DUPLICATE (duplication check triggered)`);

      const requestor = createRequestorActions(requestorPage);
      await requestor.acceptDuplication(newCR, suiteConfig.comments.requestorAcceptDuplication);

      await myRequest.waitForStatus(newCR, TD.expectedStatuses.activationStatus);
      await myRequest.searchCRForVerify(newCR);
      await myRequest.verifyBothStatuses(
        newCR,
        TD.expectedStatuses.afterApprove,
        TD.expectedStatuses.activationStatus
      );

      console.log(`\n[OK] PHASE 2 COMPLETE - CR ${newCR} -> ${TD.expectedStatuses.activationStatus}`);

      console.log('\n======================================');
      console.log('  PHASE 3: ADMIN  -  Reset Config');
      console.log('======================================');

      await admin.gotoProcessDesigner();
      await admin.searchTemplate('DUP_AUTO_MM01');
      await admin.openTemplate('DUP_AUTO_MM01');

      await admin.gotoWorkflowSettings();
      await admin.gotoConditionSettings();
      await admin.searchConditionTable(TD.conditionType);
      await admin.clickEditConditionTable(TD.conditionType);
      await adminActions.disableSystemApprove();
      await admin.navigateBack();
      await adminPage.waitForTimeout(2000);

      await admin.gotoTemplateSettings();
      await adminActions.disableSystemActivate();
      await admin.saveTemplate();
      await admin.activateTemplate();

      console.log('\n[OK] PHASE 3 COMPLETE - Config reset to default');

      console.log('\n======================================');
      console.log(`[OK] DUP-E2E-MM-12 PASSED  -  system-auto-approve-activate`);
      console.log(`   CR: ${newCR}`);
      console.log(`   Flow: CONFIG AUTO -> SUBMIT -> DUP CHECK -> ACCEPT -> ACTIVATED`);
      console.log('======================================');
    } finally {
      console.log('\n[Cleanup] Closing all contexts...');
      await adminCtx.close();
      await requestorCtx.close();
      console.log('[Cleanup] [OK] All contexts closed');
    }
  });
});
