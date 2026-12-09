<?php

use App\Models\Category;
use App\Models\Product;
use App\Models\User;

beforeEach(function (): void {
    $this->actingAs(User::factory()->create(['role' => 'admin']));
    $this->category = Category::query()->create(['name' => 'Audio', 'slug' => 'audio']);
});

function bulkPriceProduct(int $price, int $categoryId): Product
{
    return Product::query()->create([
        'category_id' => $categoryId, 'name' => 'Producto', 'slug' => fake()->uuid(),
        'price' => $price, 'offer_price' => 500, 'purchase_price' => 300, 'cash_price' => 400,
    ]);
}

it('increases selected sale prices and rounds upward to hundreds', function (): void {
    $first = bulkPriceProduct(1500, $this->category->id);
    $second = bulkPriceProduct(2000, $this->category->id);
    $untouched = bulkPriceProduct(1500, $this->category->id);
    $trashed = bulkPriceProduct(1500, $this->category->id);
    $trashed->delete();

    $this->post(route('admin.products.bulk'), [
        'ids' => [$first->id, $second->id, $trashed->id], 'action' => 'increase_prices', 'increase_percent' => 8,
    ])->assertSessionHasNoErrors()->assertRedirect();

    expect($first->fresh()->price)->toBe(1700); // 1500 * 1.08 = 1620.
    expect($second->fresh()->price)->toBe(2200); // 2160.
    expect($untouched->fresh()->price)->toBe(1500);
    expect(Product::withTrashed()->find($trashed->id)->price)->toBe(1500);
    expect($first->fresh()->offer_price)->toBe(500);
    expect($first->fresh()->purchase_price)->toBe(300);
    expect($first->fresh()->cash_price)->toBe(400);
});

it('keeps exact hundreds without floating point rounding errors', function (): void {
    $product = bulkPriceProduct(1000000, $this->category->id);
    $this->post(route('admin.products.bulk'), [
        'ids' => [$product->id], 'action' => 'increase_prices', 'increase_percent' => '0.29',
    ])->assertSessionHasNoErrors();
    expect($product->fresh()->price)->toBe(1002900);
});

it('rejects missing and invalid increase percentages', function (): void {
    $product = bulkPriceProduct(1500, $this->category->id);
    foreach ([null, '', 0, -10, 'abc', '0.001', 10001] as $percentage) {
        $this->post(route('admin.products.bulk'), [
            'ids' => [$product->id], 'action' => 'increase_prices', 'increase_percent' => $percentage,
        ])->assertSessionHasErrors('increase_percent');
    }
    expect($product->fresh()->price)->toBe(1500);
});

it('rolls back the entire increase if a price would overflow', function (): void {
    $first = bulkPriceProduct(1500, $this->category->id);
    $large = bulkPriceProduct(2147483600, $this->category->id);
    $this->post(route('admin.products.bulk'), [
        'ids' => [$first->id, $large->id], 'action' => 'increase_prices', 'increase_percent' => 10,
    ])->assertSessionHasErrors('increase_percent');
    expect($first->fresh()->price)->toBe(1500);
    expect($large->fresh()->price)->toBe(2147483600);
});
