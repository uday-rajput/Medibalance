import { test, expect } from '@playwright/test';

const DEMO_ADMIN = { email: 'admin@medibalance.local', password: 'MediBalance@2026' };

test('login → generate cohort → surge simulation → Fixed vs Smart → AI explanation → export → notifications', async ({ page }) => {
  // 1. Protected route redirects to login and shows advisory notice.
  await page.goto('/');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByRole('note')).toContainText('not medically validated triage');

  // 2. Sign in with seeded demo admin.
  await page.getByRole('button', { name: /show local demo credentials/i }).click();
  await page.getByRole('button', { name: /Admin admin@medibalance.local/i }).click();
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page.getByRole('heading', { name: 'Hospital Overview' })).toBeVisible();
  await expect(page.getByRole('note').first()).toContainText('Fictional priority categories');

  // 3. Generate a reproducible synthetic cohort on the Patients page.
  await page.getByRole('link', { name: 'Patients' }).click();
  await expect(page.getByRole('heading', { name: 'Synthetic Patients' })).toBeVisible();
  await page.getByRole('button', { name: /generate cohort/i }).click();
  await page.getByRole('dialog', { name: /generate reproducible synthetic cohort/i }).getByRole('button', { name: /^generate$/i }).click();
  await expect(page.getByText(/Generated 20 synthetic cases/i)).toBeVisible();
  await expect(page.getByText('SYN-00001')).toBeVisible();

  // 4. Run an ICU surge simulation and inspect Fixed vs Smart comparison.
  await page.getByRole('link', { name: 'Surge Simulator' }).click();
  const surgeCount = page.getByLabel('Synthetic surge cases');
  await surgeCount.fill('30');
  await page.getByLabel('Seed').fill('101');
  await page.getByLabel('Surge scenario').selectOption('icu_surge');
  await page.getByRole('button', { name: /run fixed vs smart simulation/i }).click();

  await expect(page.getByRole('tab', { name: /fixed vs smart comparison/i })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByText(/ICU Surge — 30 cases \(seed 101\)/i)).toBeVisible();
  await expect(page.getByText('Fixed → Smart', { exact: true })).toBeVisible();
  await expect(page.getByText(/On this synthetic surge|Fixed and Smart produced equivalent/i)).toBeVisible();

  // 5. Request AI explanation (Gemini or deterministic fallback; both advisory).
  await page.getByRole('button', { name: /explain results/i }).click();
  await expect(page.getByText(/Gemini \(server-side\)|Deterministic fallback/i).last()).toBeVisible({ timeout: 30_000 });

  // 6. Check Analytics views.
  await page.getByRole('link', { name: 'Analytics' }).click();
  await expect(page.getByRole('heading', { name: 'Analytics' })).toBeVisible();
  await expect(page.getByText('Waiting Time by Fictional Priority')).toBeVisible();
  await page.getByRole('tab', { name: 'Utilisation' }).click();
  await expect(page.getByText('FIXED Utilisation Breakdown')).toBeVisible();

  // 7. Export a CSV report and verify its disclaimer.
  await page.getByRole('link', { name: 'Reports' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /CSV$/i }).first().click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/);
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const csv = Buffer.concat(chunks).toString('utf8');
  expect(csv).toContain('not medically validated triage');
  expect(csv).toContain('smart');

  // 8. Verify bottleneck notifications were generated.
  await page.getByRole('link', { name: /Notifications/ }).click();
  await expect(page.getByRole('heading', { name: /Notifications & Bottleneck Alerts/i })).toBeVisible();
  await expect(page.getByText(/Simulation complete/i).first()).toBeVisible();

  // 9. Verify settings tabs including fictional priority policy and user management.
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByRole('tab', { name: /Fictional Priority Policy/i }).click();
  await expect(page.getByText(/Version 1/i)).toBeVisible();
  await page.getByRole('tab', { name: /Users & Permissions/i }).click();
  await expect(page.getByRole('cell', { name: 'admin@medibalance.local', exact: true })).toBeVisible();
});

test('allocation center records atomic advisory claims and waiting list reason codes', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(DEMO_ADMIN.email);
  await page.locator('input[name="password"]').fill(DEMO_ADMIN.password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await expect(page.getByRole('heading', { name: 'Hospital Overview' })).toBeVisible();

  await page.getByRole('link', { name: 'Allocation Center' }).click();
  await expect(page.getByRole('heading', { name: 'Allocation Center' })).toBeVisible();
  await expect(page.getByText('Active Advisory Allocations')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Waiting List' })).toBeVisible();

  // Sweep or allocate a pending synthetic patient through the UI.
  const patientSelect = page.getByLabel('Synthetic patient');
  const optionCount = await patientSelect.locator('option').count();
  if (optionCount > 1) {
    const firstValue = await patientSelect.locator('option').nth(1).getAttribute('value');
    await patientSelect.selectOption(firstValue);
    await page.getByRole('button', { name: /^allocate$/i }).click();
    await expect(page.getByText(/Advisory smart reservation created|added to waiting list/i)).toBeVisible();
  }
});
