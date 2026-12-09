<?php

use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

it('saves optional purchase details and reuses places after clearing a product', function (): void {
    $this->actingAs(User::factory()->create(['role' => 'admin']));
    $category = Category::query()->create(['name' => 'Audio', 'slug' => 'audio']);
    $payload = ['category_id' => $category->id, 'name' => 'Parlante', 'price' => 10000];

    $this->post(route('admin.products.store'), $payload)->assertSessionHasNoErrors();
    $product = Product::query()->where('name', 'Parlante')->firstOrFail();
    expect($product->purchase_price)->toBeNull();
    expect($product->purchase_place)->toBeNull();

    $this->post(route('admin.products.update', $product), $payload + [
        'purchase_price' => 1250, 'purchase_place' => '  Distribuidor Merlo  ',
    ])->assertSessionHasNoErrors();
    expect($product->fresh()->purchase_price)->toBe(1250);
    expect($product->fresh()->purchase_place)->toBe('Distribuidor Merlo');
    expect($product->fresh()->toArray())->not->toHaveKeys(['purchase_price', 'purchase_place']);

    $this->get(route('admin.products.edit', $product))->assertInertia(fn (Assert $page) => $page
        ->where('product.purchase_price', 1250)
        ->where('product.purchase_place', 'Distribuidor Merlo')
        ->where('purchasePlaces', ['Distribuidor Merlo']));

    $this->post(route('admin.products.store'), array_merge($payload, [
        'name' => 'Otro parlante', 'purchase_place' => 'distribuidor merlo',
    ]))->assertSessionHasNoErrors();
    expect(DB::table('purchase_places')->count())->toBe(1);

    // Quick edits that omit these fields must preserve the existing values.
    $this->post(route('admin.products.quick_update', $product), $payload)->assertSessionHasNoErrors();
    expect($product->fresh()->purchase_price)->toBe(1250);

    $this->post(route('admin.products.update', $product), $payload + [
        'purchase_price' => '', 'purchase_place' => '',
    ])->assertSessionHasNoErrors();
    expect($product->fresh()->purchase_price)->toBeNull();
    expect($product->fresh()->purchase_place)->toBeNull();
    $this->get(route('admin.products.create'))->assertInertia(fn (Assert $page) => $page
        ->where('purchasePlaces', ['Distribuidor Merlo']));
});

it('rejects invalid purchase details without saving a place', function (): void {
    $this->actingAs(User::factory()->create(['role' => 'admin']));
    $category = Category::query()->create(['name' => 'Audio', 'slug' => 'audio']);
    foreach ([-1, 'abc', '1.234', '1250.50'] as $price) {
        $this->post(route('admin.products.store'), [
            'category_id' => $category->id, 'name' => 'Parlante', 'price' => 100,
            'purchase_price' => $price, 'purchase_place' => 'Nuevo',
        ])->assertSessionHasErrors('purchase_price');
    }
    $this->post(route('admin.products.store'), [
        'category_id' => $category->id, 'name' => 'Parlante', 'price' => 100,
        'purchase_place' => str_repeat('x', 161),
    ])->assertSessionHasErrors('purchase_place');
    expect(DB::table('purchase_places')->count())->toBe(0);
});
