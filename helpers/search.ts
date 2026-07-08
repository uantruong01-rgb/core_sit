import { Page, Locator } from '@playwright/test';
import { fillUI5Field } from './ui5';

/**
 * Fill SearchField và click Search button — My Request tab
 * id suffix: requestHistorySearchField-search
 *
 * ❌ '#__xmlview2--requestHistorySearchField-search' — dynamic prefix
 * ✅ '[id$="requestHistorySearchField-search"]'      — stable suffix
 */
export async function searchAndClick(
  page: Page,
  searchField: Locator,
  keyword: string
): Promise<void> {
  await fillUI5Field(searchField, keyword);
  await page.locator('[id$="requestHistorySearchField-search"]').click();
}

/**
 * Search trong My Inbox tab
 * id suffix: myInboxSearch-search
 */
export async function searchInMyInbox(
  page: Page,
  searchField: Locator,
  keyword: string
): Promise<void> {
  await fillUI5Field(searchField, keyword);
  await page.locator('[id$="myInboxSearch-search"]').click();
}

/**
 * Search trong Activation tab
 * id suffix: activateRequestSearchFields-search
 */
export async function searchInActivation(
  page: Page,
  searchField: Locator,
  keyword: string
): Promise<void> {
  await fillUI5Field(searchField, keyword);
  await page.locator('[id$="activateRequestSearchFields-search"]').click();
}
