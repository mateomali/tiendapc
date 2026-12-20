import { expect, test } from '@playwright/test';

test('bulk actions show scope, preview, applicable counts and refreshed prices', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const response = await page.request.get('/login');
    const html = await response.text();
    const match = html.match(/<script data-page="app" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match) throw new Error('Missing Inertia bootstrap');
    const bootstrap = JSON.parse(match[1]);
    bootstrap.component = 'Admin/ProductsPage';
    bootstrap.url = '/admin/productos';
    const base = { category_id: 1, price: 1500, effective_price: 1500, is_active: true, is_featured: false, validation: [], category: { id: 1, name: 'Audio' }, stock: 1, stock_status: 'instock', offer_price: null, deleted_at: null };
    const products = [
        { ...base, id: 1, name: 'Parlante', slug: 'parlante' },
        { ...base, id: 2, name: 'Auriculares', slug: 'auriculares', is_active: false },
        { ...base, id: 3, name: 'En papelera', slug: 'papelera', deleted_at: '2026-12-01' },
        { ...base, id: 4, name: 'Sin precio', slug: 'sin-precio', price: 0 },
    ];
    Object.assign(bootstrap.props, {
        auth: { user: { id: 1, name: 'Administrador', email: 'admin@example.test', role: 'admin' } },
        products, filters: { include_deleted: true }, categories: [{ id: 1, name: 'Audio', product_count: 4 }, { id: 2, name: 'Cables', product_count: 0 }],
        validationSummary: {}, stats: { total: 3, active: 2, offers: 0, featured: 0, trashed: 1 }, config: { skuEnabled: true, autosaveDefault: false }, errors: {},
    });
    const fixture = html.replace(match[0], `<script data-page="app" type="application/json">${JSON.stringify(bootstrap).replace(/</g, '\\u003c')}</script>`);
    await page.route('**/admin/productos', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: fixture }));
    let submitted: any = null;
    await page.route('**/admin/productos/masivo', async (route) => {
        submitted = route.request().postDataJSON();
        const updated = products.map((p) => p.id <= 2 ? { ...p, price: 1700, effective_price: 1700 } : p);
        await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'X-Inertia': 'true' }, body: JSON.stringify({ ...bootstrap, props: { ...bootstrap.props, products: updated, flash: { success: '2 productos actualizados.' } } }) });
    });
    await page.goto('/admin/productos');
    const bulk = page.locator('#acciones-masivas');
    const toggle = page.getByRole('button', { name: 'Acciones masivas', exact: true });
    await expect(bulk).toHaveCount(0);
    await toggle.click();
    await expect(bulk.getByRole('heading', { name: 'Acciones masivas' })).toBeVisible();
    expect((await bulk.boundingBox())!.height).toBeLessThan(240);
    await bulk.getByRole('button', { name: 'Cerrar', exact: true }).click();
    await expect(bulk).toHaveCount(0);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await toggle.click();
    await toggle.click();
    await expect(bulk).toHaveCount(0);
    await toggle.click();
    await bulk.getByLabel('Seleccionar los 4 resultados del filtro').check();
    await bulk.getByRole('combobox', { name: /^Acción/ }).selectOption('restore');
    await expect(bulk.getByRole('button', { name: 'Aplicar a 1 producto(s)' })).toBeEnabled();
    await bulk.getByRole('combobox', { name: /^Acción/ }).selectOption('set_category');
    await expect(bulk.getByRole('button', { name: /Aplicar a/ })).toBeDisabled();
    await bulk.getByLabel('Categoría de destino').selectOption('1');
    await expect(bulk.getByText('Esta acción no corresponde', { exact: false })).toBeVisible();
    await bulk.getByRole('combobox', { name: /^Acción/ }).selectOption('increase_prices');
    await bulk.getByLabel('Porcentaje de aumento (%)').fill('8');
    await expect(bulk.getByRole('button', { name: 'Aplicar a 2 producto(s)' })).toBeEnabled();
    await expect(bulk.locator('tbody')).toContainText('1.700');
    const firstPrice = page.locator('[data-admin-product-row]').first().getByLabel('Precio', { exact: true });
    await firstPrice.fill('1600');
    await expect(bulk.getByRole('button', { name: 'Aplicar a 2 producto(s)' })).toBeDisabled();
    await expect(bulk.getByText('Guardalos o descartalos', { exact: false })).toBeVisible();
    await firstPrice.press('Escape');
    await expect(bulk.getByRole('button', { name: 'Aplicar a 2 producto(s)' })).toBeEnabled();
    await page.screenshot({ path: 'tmp/products-bulk-desktop.png', fullPage: true });
    await bulk.getByRole('button', { name: 'Aplicar a 2 producto(s)' }).click();
    await expect(bulk.getByRole('status').first()).toContainText('0 seleccionados');
    expect(submitted.ids).toEqual([1, 2, 3, 4]);
    expect(submitted.action).toBe('increase_prices');
    await expect(page.locator('[data-admin-product-row]').first().getByLabel('Nombre', { exact: true })).toHaveValue('Parlante');
    await expect(page.locator('[data-admin-product-row]').first().getByLabel('Precio', { exact: true })).toHaveValue('1700');
    await expect(page.getByText('producto(s) con edición sin guardar.', { exact: false })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await bulk.getByLabel('Seleccionar los 4 resultados del filtro').check();
    await bulk.getByRole('combobox', { name: /^Acción/ }).selectOption('apply_offer');
    await bulk.getByLabel('Porcentaje de descuento (%)').fill('10');
    await expect(bulk.getByRole('button', { name: 'Aplicar a 2 producto(s)' })).toBeEnabled();
    await expect(page.getByRole('link', { name: 'Acciones masivas ↑', exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: 'tmp/products-bulk-mobile.png', fullPage: true });
});
