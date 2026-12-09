<?php

use App\Models\Category;
use App\Models\Product;
use App\Models\SiteGlobalConfig;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

beforeEach(function (): void {
    SiteGlobalConfig::putValue('product_profit_margin', '50');
    $this->actingAs(User::factory()->create(['role' => 'admin']));
    $category = Category::query()->create(['name' => 'Audio', 'slug' => 'audio']);
    $this->payload = ['category_id' => $category->id, 'name' => 'Parlante', 'price' => 0, 'purchase_price' => 1000, 'price_calculation_mode' => 'margin'];
});

afterEach(function (): void {
    SiteGlobalConfig::putValue('product_profit_margin', null);
});

it('defaults to fifty percent and persists the calculated price', function (): void {
    $this->get(route('admin.products.create'))->assertInertia(fn (Assert $page) => $page->where('defaultProfitMargin', 50));
    $this->post(route('admin.products.store'), $this->payload)->assertSessionHasNoErrors();
    $product = Product::query()->firstOrFail();
    expect($product->price)->toBe(1500);
    expect($product->profit_margin)->toBe(50.0);
    expect($product->price_calculation_mode)->toBe('margin');
    $this->get(route('admin.products.edit', $product))->assertInertia(fn (Assert $page) => $page
        ->where('product.profit_margin', 50)
        ->where('product.price_calculation_mode', 'margin'));
});

it('uses the configurable default and accepts a product specific margin', function (): void {
    $this->post(route('admin.settings.save'), ['settings' => [
        'whatsapp_number' => '541100000000', 'product_profit_margin' => '60',
    ]])->assertSessionHasNoErrors();
    $this->get(route('admin.products.create'))->assertInertia(fn (Assert $page) => $page->where('defaultProfitMargin', 60));
    $this->post(route('admin.products.store'), $this->payload)->assertSessionHasNoErrors();
    $product = Product::query()->firstOrFail();
    expect($product->price)->toBe(1600);
    $this->post(route('admin.products.update', $product), array_merge($this->payload, [
        'purchase_price' => 1200, 'profit_margin' => 35,
    ]))->assertSessionHasNoErrors();
    expect($product->fresh()->price)->toBe(1700); // 1620 rounded upwards.
    expect($product->fresh()->profit_margin)->toBe(35.0);
});

it('keeps manual prices and preserves existing products when quick editing', function (): void {
    $this->post(route('admin.products.store'), $this->payload)->assertSessionHasNoErrors();
    $product = Product::query()->firstOrFail();
    $this->post(route('admin.products.update', $product), array_merge($this->payload, [
        'price_calculation_mode' => 'manual', 'price' => 1777, 'profit_margin' => 50,
    ]))->assertSessionHasNoErrors();
    expect($product->fresh()->price)->toBe(1777);
    $this->post(route('admin.products.quick_update', $product), [
        'name' => 'Nuevo nombre', 'category_id' => $this->payload['category_id'], 'price' => 2000,
    ])->assertSessionHasNoErrors();
    expect($product->fresh()->price)->toBe(2000);
    expect($product->fresh()->price_calculation_mode)->toBe('manual');
});

it('keeps bulk increases when a margin product is reopened and saved', function (): void {
    $this->post(route('admin.products.store'), $this->payload)->assertSessionHasNoErrors();
    $product = Product::query()->firstOrFail();
    $this->post(route('admin.products.bulk'), [
        'ids' => [$product->id], 'action' => 'increase_prices', 'increase_percent' => 10,
    ])->assertSessionHasNoErrors();
    expect($product->fresh()->price)->toBe(1700);
    expect($product->fresh()->price_calculation_mode)->toBe('manual');
});

it('rejects invalid margins and prices exceeding the storage limit', function (): void {
    foreach ([-1, 'abc', 10001, '1.234'] as $margin) {
        $this->post(route('admin.products.store'), $this->payload + ['profit_margin' => $margin])
            ->assertSessionHasErrors('profit_margin');
    }
    $this->post(route('admin.products.store'), array_merge($this->payload, [
        'purchase_price' => 2147483647, 'profit_margin' => 50,
    ]))->assertSessionHasErrors('profit_margin');
    expect(Product::query()->count())->toBe(0);
});
