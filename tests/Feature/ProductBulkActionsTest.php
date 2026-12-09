<?php

use App\Models\Category;
use App\Models\Product;
use App\Models\User;

beforeEach(function (): void {
    $this->actingAs(User::factory()->create(['role' => 'admin']));
    $this->category = Category::query()->create(['name' => 'Audio', 'slug' => 'bulk-audio']);
    $this->target = Category::query()->create(['name' => 'Cables', 'slug' => 'bulk-cables']);
    $this->product = Product::query()->create([
        'category_id' => $this->category->id, 'name' => 'Parlante', 'slug' => 'bulk-parlante',
        'price' => 1500, 'is_active' => false,
    ]);
});

it('publishes hides moves trashes and restores selected products', function (): void {
    $ids = [$this->product->id];
    $this->post(route('admin.products.bulk'), ['ids' => $ids, 'action' => 'activate'])
        ->assertSessionHasNoErrors()->assertSessionHas('success', '1 producto(s) actualizado(s).');
    expect($this->product->fresh()->is_active)->toBeTrue();
    $this->post(route('admin.products.bulk'), ['ids' => $ids, 'action' => 'deactivate'])->assertSessionHasNoErrors();
    expect($this->product->fresh()->is_active)->toBeFalse();
    $this->post(route('admin.products.bulk'), ['ids' => $ids, 'action' => 'set_category', 'category_id' => $this->target->id])->assertSessionHasNoErrors();
    expect($this->product->fresh()->category_id)->toBe($this->target->id);
    $this->post(route('admin.products.bulk'), ['ids' => $ids, 'action' => 'trash'])->assertSessionHasNoErrors();
    expect(Product::query()->find($this->product->id))->toBeNull();
    $this->post(route('admin.products.bulk'), ['ids' => $ids, 'action' => 'restore'])->assertSessionHasNoErrors();
    expect($this->product->fresh()->deleted_at)->toBeNull();
    expect($this->product->fresh()->is_active)->toBeFalse();
});

it('applies valid offers and clears their scheduling fields', function (): void {
    $this->product->update(['offer_end_at' => now()->subDay()]);
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'apply_offer', 'offer_percent' => 10])->assertSessionHasNoErrors();
    expect($this->product->fresh()->offer_price)->toBe(1350);
    expect($this->product->fresh()->offer_end_at)->toBeNull();
    expect($this->product->fresh()->offerIsActive())->toBeTrue();
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'clear_offer'])->assertSessionHasNoErrors();
    expect($this->product->fresh()->offer_price)->toBeNull();
    expect($this->product->fresh()->offer_start_at)->toBeNull();
});

it('never creates an offer equal to its sale price', function (): void {
    $this->product->update(['price' => 2]);
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'apply_offer', 'offer_percent' => '0.01'])->assertSessionHasNoErrors();
    expect($this->product->fresh()->offer_price)->toBe(1);
});

it('requires action parameters and a nonempty unique valid selection', function (): void {
    foreach (['set_category' => 'category_id', 'apply_offer' => 'offer_percent', 'increase_prices' => 'increase_percent'] as $action => $field) {
        $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => $action])->assertSessionHasErrors($field);
    }
    $this->post(route('admin.products.bulk'), ['ids' => [], 'action' => 'activate'])->assertSessionHasErrors('ids');
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id, $this->product->id], 'action' => 'activate'])->assertSessionHasErrors('ids.0');
    $this->post(route('admin.products.bulk'), ['ids' => [9999999], 'action' => 'activate'])->assertSessionHasErrors('ids.0');
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'unknown'])->assertSessionHasErrors('action');
    $this->target->delete();
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'set_category', 'category_id' => $this->target->id])->assertSessionHasErrors('category_id');
    expect($this->product->fresh()->category_id)->toBe($this->category->id);
});

it('reports skipped products and rejects actions with no applicable selection', function (): void {
    $other = $this->product->replicate();
    $other->slug = 'bulk-other';
    $other->is_active = true;
    $other->save();
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id, $other->id], 'action' => 'activate'])
        ->assertSessionHasNoErrors()->assertSessionHas('success', '1 producto(s) actualizado(s). 1 sin cambios porque la acción no correspondía.');
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'activate'])->assertSessionHasErrors('action');
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'restore'])->assertSessionHasErrors('action');
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'clear_offer'])->assertSessionHasErrors('action');
    $this->product->delete();
    $this->post(route('admin.products.bulk'), ['ids' => [$this->product->id], 'action' => 'activate'])->assertSessionHasErrors('action');
});
