import { expect, test } from '@playwright/test';

test('product form supports optional purchase fields and responsive entry', async ({ page }) => {
    // Exercise the compiled page with fixture props without touching local accounts or records.
    const response = await page.request.get('/login');
    const html = await response.text();
    const match = html.match(/<script data-page="app" type="application\/json">([\s\S]*?)<\/script>/);
    if (!match) throw new Error('Missing Inertia bootstrap');
    const bootstrap = JSON.parse(match[1]);
    bootstrap.component = 'Admin/ProductFormPage';
    bootstrap.url = '/admin/productos/nuevo';
    Object.assign(bootstrap.props, {
        auth: { user: { id: 1, name: 'Administrador', email: 'admin@example.test', role: 'admin' } },
        product: null, categories: [{ id: 1, name: 'Audio' }], purchasePlaces: ['Proveedor habitual'],
        mediaItems: [], config: { skuEnabled: true }, errors: {},
    });
    const fixture = html.replace(match[0], `<script data-page="app" type="application/json">${JSON.stringify(bootstrap).replace(/</g, '\\u003c')}</script>`);
    await page.route('**/admin/productos/nuevo', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: fixture }));
    await page.goto('/admin/productos/nuevo');
    await expect(page.getByRole('heading', { name: 'Información del producto' })).toBeVisible();
    expect(await page.locator('#product-purchase').evaluate((heading) => !!(heading.compareDocumentPosition(document.getElementById('product-pricing')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
    await expect(page.getByRole('heading', { name: 'Ayuda para cargar un producto' })).toBeHidden();
    await page.getByLabel('Ayuda del formulario').click();
    await expect(page.getByRole('heading', { name: 'Ayuda para cargar un producto' })).toBeVisible();
    await page.getByLabel('Ayuda del formulario').press('Escape');
    await expect(page.getByRole('heading', { name: 'Ayuda para cargar un producto' })).toBeHidden();
    await page.getByLabel('Nombre del producto').fill('Producto de prueba de interfaz');
    await page.getByLabel('Precio de compra ($)', { exact: true }).fill('1250.50');
    expect(await page.locator('#purchase_price').evaluate((input: HTMLInputElement) => input.validity.stepMismatch)).toBe(true);
    await page.getByLabel('Precio de compra ($)', { exact: true }).fill('1250');
    await expect(page.getByLabel('Margen de ganancia (%)')).toHaveValue('50');
    await expect(page.locator('#price')).toHaveValue('1900');
    await page.getByLabel('Margen de ganancia (%)').fill('60');
    await expect(page.locator('#price')).toHaveValue('2000');
    await page.locator('#price').fill('1777');
    await expect(page.getByLabel('Calcular precio de venta')).toHaveValue('manual');
    await page.getByLabel('Precio de compra ($)', { exact: true }).fill('1400');
    await expect(page.locator('#price')).toHaveValue('1777');
    await page.getByLabel('Calcular precio de venta').selectOption('margin');
    await expect(page.locator('#price')).toHaveValue('2300');
    await page.getByLabel('Lugar de compra', { exact: true }).selectOption('__new__');
    await expect(page.getByLabel('Nombre del nuevo lugar')).toBeVisible();
    await page.getByLabel('Nombre del nuevo lugar').fill('Proveedor de prueba');
    await page.locator('summary').filter({ hasText: 'Precio en efectivo' }).click();
    await page.getByLabel('Aplicar descuento').selectOption('manual');
    await expect(page.getByLabel('Precio en efectivo ($)', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.screenshot({ path: 'tmp/product-form-desktop.png', fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByLabel('Nombre del producto')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(page.getByRole('button', { name: 'Guardar producto', exact: true })).toBeInViewport();
    await page.screenshot({ path: 'tmp/product-form-mobile.png', fullPage: true });
});
