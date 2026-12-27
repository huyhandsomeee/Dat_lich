import { test, expect, type Page } from '@playwright/test';

type Fixtures = { email: string; password: string; serviceId: string; staffId: string; tomorrow: string; dayAfter: string; past: string; tomorrowId: string };
let fixtures: Fixtures;
let browserErrors: string[];

async function login(page: Page) {
  await page.goto('/admin');
  await page.getByLabel(/Email quản trị/i).fill(fixtures.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(fixtures.password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
}

test.beforeEach(async ({ page, request }) => {
  // Keep browser runs local: don't fetch Google Fonts or provider imagery.
  await page.route('https://**/*', route => route.abort());
  const response = await request.post('/__e2e/reset');
  expect(response.ok()).toBeTruthy();
  fixtures = await response.json();
  browserErrors = [];
  page.on('pageerror', error => browserErrors.push(error.message));
});

test.afterEach(async () => { expect(browserErrors).toEqual([]); });
test.afterAll(async ({ request }) => { await request.post('/__e2e/cleanup'); });

test('default upcoming shows tomorrow and day-after bookings without staff controls, with details', async ({ page }) => {
  await login(page);
  const row = page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' });
  await expect(row).toBeVisible();
  await expect(page.getByRole('columnheader', { name: /Thợ/i })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Thợ|Quản lý thợ/ })).toHaveCount(0);
  await expect(page.getByRole('combobox', { name: /Phân thợ/i })).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2EDAYAFTER' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2EPAST' })).toHaveCount(0);
  await row.getByRole('button', { name: /Chi tiết/i }).click();
  await expect(page.getByRole('dialog')).toContainText('Giữ mái dài, cắt gọn hai bên.');
  await expect(page.getByRole('dialog')).toContainText('0912345678');
  await page.getByRole('button', { name: /Đóng chi tiết/i }).click();
  await page.screenshot({ path: 'test-results/admin-desktop.png', fullPage: true });
});

test('exact day and all-days views include the correct appointment dates', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  await page.getByRole('button', { name: /^Theo ngày$/ }).click();
  await page.getByLabel('Ngày kiểm kê', { exact: true }).fill(fixtures.tomorrow);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2EDAYAFTER' })).toHaveCount(0);
  await page.getByRole('button', { name: /^Tất cả ngày$/ }).click();
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2EPAST' })).toBeVisible();
});

test('an external customer booking appears automatically without reloading', async ({ page, request }) => {
  await login(page);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  const response = await request.post('/api/public/bookings', { data: { serviceId: fixtures.serviceId, customerName: 'Khách Tự Cập Nhật', phone: '0987654321', date: fixtures.tomorrow, startTime: '13:00', payOnline: false } });
  expect(response.status()).toBe(201);
  await expect(page.getByRole('row').filter({ hasText: 'Khách Tự Cập Nhật' })).toBeVisible({ timeout: 25000 });
});

test('a real customer form submission appears in the open admin page', async ({ page, context }) => {
  await login(page);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  const customer = await context.newPage();
  customer.on('pageerror', error => browserErrors.push(error.message));
  await customer.route('https://**/*', route => route.abort());
  await customer.goto('/');
  await customer.getByLabel('Chọn ngày khác', { exact: true }).fill(fixtures.tomorrow);
  await customer.getByRole('button', { name: '14:00', exact: true }).click();
  await customer.getByLabel('Họ và tên', { exact: true }).fill('Khách Đặt Từ Giao Diện');
  await customer.getByLabel('Số điện thoại', { exact: true }).fill('0987654321');
  await customer.getByLabel(/Ghi chú kiểu tóc/).fill('Giữ mái theo ảnh tham khảo.');
  await customer.getByRole('button', { name: 'Xác nhận đặt lịch', exact: true }).click();
  await expect(customer.getByText('Đặt lịch thành công!', { exact: true }).filter({ visible: true })).toBeVisible();
  await page.bringToFront();
  await expect(page.getByRole('row').filter({ hasText: 'Khách Đặt Từ Giao Diện' })).toBeVisible({ timeout: 25000 });
  await customer.close();
});

test('daily totals remain unchanged by customer search', async ({ page }) => {
  await login(page);
  await page.getByLabel('Ngày kiểm kê', { exact: true }).fill(fixtures.tomorrow);
  const expectedTile = page.locator('.kpi-card').filter({ hasText: 'Tổng doanh thu dự kiến' });
  await expect(expectedTile).toContainText('100.000đ');
  await page.getByPlaceholder('Tìm tên, SĐT, mã đơn...').fill('không-có-khách-này');
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toHaveCount(0);
  await expect(expectedTile).toContainText('100.000đ');
});

test('network/server failure keeps session and allows retry', async ({ page }) => {
  let fail = false;
  await page.route('**/api/admin/appointments/list?*', async route => {
    if (fail) await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'Lỗi mạng kiểm thử — thử làm mới.' }) });
    else await route.continue();
  });
  await login(page);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  fail = true;
  await page.getByRole('button', { name: /Làm mới/i }).first().click();
  await expect(page.getByRole('alert')).toContainText('Lỗi mạng kiểm thử');
  await expect(page.getByRole('button', { name: 'Đăng xuất', exact: true })).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: /Làm mới|Thử lại/i }).first().click();
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
});

test('expired session returns to login without showing stale private data', async ({ page }) => {
  let expired = false;
  await page.route('**/api/admin/appointments/list?*', async route => {
    if (expired) await route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Phiên hết hạn kiểm thử.' }) });
    else await route.continue();
  });
  await login(page);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  expired = true;
  await page.getByRole('button', { name: /Làm mới/i }).first().click();
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await expect(page.getByText('Khách Ngày Mai', { exact: true })).toHaveCount(0);
});

test('cancellation requires confirmation, restoration keeps the slot, and collecting cash updates the row', async ({ page }) => {
  await login(page);
  const row = page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' });
  await expect(row).toBeVisible();
  const status = row.getByRole('combobox', { name: 'Trạng thái đơn MOCE2ETOMORROW', exact: true });
  await status.selectOption('CANCELLED');
  const cancelDialog = page.getByRole('dialog');
  await expect(cancelDialog).toContainText('MOCE2ETOMORROW');
  await cancelDialog.getByRole('button', { name: 'Giữ lịch hẹn', exact: true }).click();
  await expect(status).toHaveValue('CONFIRMED');
  await status.selectOption('CANCELLED');
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận hủy lịch', exact: true }).click();
  await expect(status).toHaveValue('CANCELLED');
  await expect(row.getByRole('button', { name: 'Thu tiền', exact: true })).toHaveCount(0);
  await status.selectOption('CONFIRMED');
  await expect(status).toHaveValue('CONFIRMED');
  await row.getByRole('button', { name: 'Thu tiền', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('100.000đ');
  await page.getByRole('dialog').getByRole('button', { name: 'Đã thu tiền mặt tại quầy', exact: true }).click();
  await expect(row).toContainText('Đã thu tiền mặt');
  await expect(status).toHaveValue('COMPLETED');
});

test('services can be edited and hidden without deleting existing appointments', async ({ page, request }) => {
  await login(page);
  await page.getByRole('button', { name: /^Dịch vụ$/ }).click();
  await page.getByRole('button', { name: 'Sửa dịch vụ Cắt tóc kiểm thử', exact: true }).click();
  await page.getByLabel('Tên dịch vụ', { exact: true }).fill('Cắt tóc đã chỉnh sửa');
  await page.getByLabel('Giá (VNĐ)', { exact: true }).fill('120000');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Ẩn dịch vụ Cắt tóc đã chỉnh sửa', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Ẩn dịch vụ Cắt tóc đã chỉnh sửa', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Mở dịch vụ Cắt tóc đã chỉnh sửa', exact: true })).toBeVisible();
  const services = await (await request.get('/api/public/services')).json();
  expect(services).toEqual([]);
  await page.getByRole('button', { name: /Lịch.*Kiểm kê/ }).click();
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
});

test('a slow response from an old date filter cannot overwrite a newer all-days view', async ({ page }) => {
  await login(page);
  await expect(page.getByRole('row').filter({ hasText: 'MOCE2ETOMORROW' })).toBeVisible();
  let release!: () => void;
  let signalStarted!: () => void;
  let signalDelivered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { signalStarted = resolve; });
  const delivered = new Promise<void>(resolve => { signalDelivered = resolve; });
  let staleResponseWasDelivered = false;
  await page.route('**/api/admin/appointments/list?*', async route => {
    if (new URL(route.request().url()).searchParams.get('scope') !== 'day') { await route.continue(); return; }
    const response = await route.fetch();
    signalStarted();
    await gate;
    try { await route.fulfill({ response }); staleResponseWasDelivered = true; } catch { /* An aborted stale request is expected. */ }
    signalDelivered();
  });
  try {
    await page.getByRole('button', { name: /^Theo ngày$/ }).click();
    await started;
    await page.getByRole('button', { name: /^Tất cả ngày$/ }).click();
    await expect(page.getByRole('row').filter({ hasText: 'MOCE2EPAST' })).toBeVisible();
    release();
    await delivered;
    if (staleResponseWasDelivered) {
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    }
    await expect(page.getByRole('row').filter({ hasText: 'MOCE2EPAST' })).toBeVisible();
  } finally { release(); }
});

test('mobile admin renders without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page);
  await expect(page.getByText('Khách Ngày Mai', { exact: true }).filter({ visible: true })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  expect(overflow).toBe(false);
  await page.screenshot({ path: 'test-results/admin-mobile.png', fullPage: true });
});

test('public shop info shows new address, Maps search and a truthful barber introduction', async ({ page }) => {
  await page.goto('/thong-tin');
  await expect(page.getByText('244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội', { exact: true }).first()).toBeVisible();
  const map = page.getByRole('link', { name: /Google Maps/i });
  await expect(map).toBeVisible();
  const href = await map.getAttribute('href');
  expect(href).toBeTruthy();
  const url = new URL(href!);
  expect(url.hostname).toBe('www.google.com');
  expect(url.searchParams.get('api')).toBe('1');
  expect(url.searchParams.get('query')).toBe('244, Cụm 5, Tân Lập, Đan Phượng, Hà Nội');
  await expect(page.getByRole('heading', { name: /người thợ|thợ cắt/i }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/shop-info-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)).toBe(false);
  await page.screenshot({ path: 'test-results/shop-info-mobile.png', fullPage: true });
});
