<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Http\Requests\Admin\ProductRequest;
use App\Models\Category;
use App\Models\MediaAsset;
use App\Models\Product;
use App\Models\SiteGlobalConfig;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function index(Request $request): Response
    {
        $routeName = (string) $request->route()?->getName();
        $skuEnabled = $this->productSkuEnabled();
        $filters = $request->validate([
            'q' => ['nullable', 'string'],
            'category_id' => ['nullable', 'integer'],
            'estado' => ['nullable', 'string'],
            'include_deleted' => ['nullable', 'boolean'],
            'missing' => ['nullable', 'string'],
            'quick' => ['nullable', 'string'],
            'issue' => ['nullable', 'string'],
            'sort' => ['nullable', 'string'],
            'order' => ['nullable', 'string'],
        ]);

        $query = Product::query()->with('category');

        if ((bool) ($filters['include_deleted'] ?? false)) {
            $query->withTrashed();
        }

        if (($filters['q'] ?? '') !== '') {
            $search = '%' . trim((string) $filters['q']) . '%';
            $query->where(function ($subQuery) use ($search, $skuEnabled): void {
                $subQuery
                    ->where('name', 'like', $search)
                    ->orWhere('slug', 'like', $search);

                if ($skuEnabled) {
                    $subQuery->orWhere('sku', 'like', $search);
                }
            });
        }

        if (($filters['category_id'] ?? null) !== null) {
            $query->where('category_id', (int) $filters['category_id']);
        }

        if (($filters['estado'] ?? '') !== '') {
            $query->where('is_active', (string) $filters['estado'] === '1');
        }

        if (($filters['missing'] ?? '') === 'images') {
            $query->where(function ($subQuery): void {
                $subQuery->whereNull('image_url')->orWhere('image_url', '');
            });
        }

        if ($skuEnabled && ($filters['missing'] ?? '') === 'sku') {
            $query->where(function ($subQuery): void {
                $subQuery->whereNull('sku')->orWhere('sku', '');
            });
        }

        match ((string) ($filters['quick'] ?? '')) {
            'active' => $query->where('is_active', true),
            'offers' => $query->whereNotNull('offer_price')->where('offer_price', '>', 0),
            'featured' => $query->where('is_featured', true),
            'trashed' => $query->onlyTrashed(),
            default => null,
        };

        match ((string) ($filters['issue'] ?? '')) {
            'missing_image' => $query->where(function ($subQuery): void {
                $subQuery->whereNull('image_url')->orWhere('image_url', '');
            }),
            'missing_sku' => $skuEnabled ? $query->where(function ($subQuery): void {
                $subQuery->whereNull('sku')->orWhere('sku', '');
            }) : null,
            'missing_category' => $query->where(function ($subQuery): void {
                $subQuery->whereNull('category_id')->orWhereDoesntHave('category');
            }),
            'invalid_price' => $query->where('price', '<=', 0),
            'invalid_offer' => $query
                ->whereNotNull('offer_price')
                ->where('offer_price', '>', 0)
                ->where(function ($subQuery): void {
                    $subQuery->where('price', '<=', 0)->orWhereColumn('offer_price', '>=', 'price');
                }),
            default => null,
        };

        $sort = (string) ($filters['sort'] ?? 'created_at');
        $order = (string) ($filters['order'] ?? 'desc') === 'asc' ? 'asc' : 'desc';
        $sortMap = [
            'id' => 'id',
            'product' => 'name',
            'category' => 'category_id',
            'price' => 'price',
            'offer' => 'offer_price',
            'status' => 'is_active',
            'created_at' => 'created_at',
        ];

        $query->orderBy($sortMap[$sort] ?? 'created_at', $order);
        if ($sort !== 'id') {
            $query->orderByDesc('id');
        }

        $products = $query->get();
        $allProducts = Product::query()->withTrashed()->with('category')->get();
        $validationSummary = [
            'missing_image' => 0,
            'missing_sku' => 0,
            'missing_category' => 0,
            'invalid_price' => 0,
            'invalid_offer' => 0,
        ];

        foreach ($products as $product) {
            foreach ($this->validationWarnings($product) as $warning) {
                $validationSummary[$warning['code']]++;
            }
        }

        $categories = Category::query()
            ->withCount(['products' => fn ($categoryProducts) => $categoryProducts->whereNull('products.deleted_at')])
            ->orderBy('sort_order')
            ->get()
            ->map(fn (Category $category): array => [
                'id' => $category->id,
                'name' => $category->name,
                'group_key' => $category->group_key,
                'product_count' => $category->products_count,
            ]);
        $stats = [
            'total' => $allProducts->filter(fn (Product $product): bool => $product->deleted_at === null)->count(),
            'active' => $allProducts->filter(fn (Product $product): bool => $product->deleted_at === null && $product->is_active)->count(),
            'offers' => $allProducts->filter(fn (Product $product): bool => $product->deleted_at === null && $product->offerIsActive())->count(),
            'featured' => $allProducts->filter(fn (Product $product): bool => $product->deleted_at === null && $product->is_featured)->count(),
            'trashed' => $allProducts->filter(fn (Product $product): bool => $product->deleted_at !== null)->count(),
        ];
        $config = [
            'autosaveDefault' => SiteGlobalConfig::value('admin_products_autosave', '0') === '1',
            'skuEnabled' => $skuEnabled,
        ];

        if ($routeName === 'admin.products.missing_images') {
            return Inertia::render('Admin/ProductMissingImagesPage', [
                'items' => $products
                    ->filter(fn (Product $product): bool => collect($this->validationWarnings($product))->contains(fn (array $warning): bool => $warning['code'] === 'missing_image'))
                    ->values()
                    ->map(fn (Product $product): array => $this->serializeMissingImageProduct($product)),
                'urls' => [
                    'products' => route('admin.products.index'),
                ],
            ]);
        }

        if ($routeName === 'admin.products.missing_sku') {
            if (! $skuEnabled) {
                return Inertia::render('Admin/ProductMissingSkusPage', [
                    'items' => collect(),
                    'urls' => [
                        'products' => route('admin.products.index'),
                    ],
                ]);
            }

            return Inertia::render('Admin/ProductMissingSkusPage', [
                'items' => $products
                    ->filter(fn (Product $product): bool => collect($this->validationWarnings($product))->contains(fn (array $warning): bool => $warning['code'] === 'missing_sku'))
                    ->values()
                    ->map(fn (Product $product): array => $this->serializeMissingSkuProduct($product)),
                'urls' => [
                    'products' => route('admin.products.index'),
                ],
            ]);
        }

        return Inertia::render('Admin/ProductsPage', [
            'filters' => $filters,
            'products' => $products->map(fn (Product $product): array => $this->serializeProduct($product)),
            'categories' => $categories,
            'validationSummary' => $validationSummary,
            'stats' => $stats,
            'config' => $config,
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('Admin/ProductFormPage', [
            'product' => null,
            'purchasePlaces' => DB::table('purchase_places')->orderBy('name')->pluck('name'),
            'defaultProfitMargin' => (float) SiteGlobalConfig::value('product_profit_margin', '50'),
            'categories' => Category::query()->orderBy('sort_order')->get(['id', 'name']),
            'mediaItems' => $this->serializeMediaItems(),
            'config' => [
                'skuEnabled' => $this->productSkuEnabled(),
            ],
        ]);
    }

    public function store(ProductRequest $request): RedirectResponse
    {
        Product::query()->create($this->normalizePayload($request->validated()));

        return redirect()->route('admin.products.index')->with('success', 'Producto creado.');
    }

    public function quickStore(ProductRequest $request): RedirectResponse
    {
        return $this->store($request);
    }

    public function saveRotation(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'catalog_product_image_rotation_ms' => ['required', 'integer', 'min:2000', 'max:20000'],
        ]);

        SiteGlobalConfig::putValue('catalog_product_image_rotation_ms', (string) $validated['catalog_product_image_rotation_ms']);

        return back()->with('success', 'Rotacion del catalogo actualizada.');
    }

    public function edit(Product $product): Response
    {
        return Inertia::render('Admin/ProductFormPage', [
            'product' => $this->serializeProduct($product, true),
            'purchasePlaces' => DB::table('purchase_places')->orderBy('name')->pluck('name'),
            'defaultProfitMargin' => (float) SiteGlobalConfig::value('product_profit_margin', '50'),
            'categories' => Category::query()->orderBy('sort_order')->get(['id', 'name']),
            'mediaItems' => $this->serializeMediaItems(),
            'config' => [
                'skuEnabled' => $this->productSkuEnabled(),
            ],
        ]);
    }

    public function update(ProductRequest $request, Product $product): RedirectResponse
    {
        $product->update($this->normalizePayload($request->validated(), $product));

        return redirect()->route('admin.products.index')->with('success', 'Producto actualizado.');
    }

    public function quickUpdate(ProductRequest $request, Product $product): RedirectResponse|JsonResponse
    {
        $product->update($this->normalizePayload($request->validated(), $product));
        $product->load('category');

        if ($request->expectsJson() || $request->wantsJson() || $request->ajax()) {
            return response()->json([
                'ok' => true,
                'message' => 'Producto guardado.',
                'product' => $this->serializeProduct($product),
            ]);
        }

        return redirect()->route('admin.products.index')->with('success', 'Producto actualizado.');
    }

    public function destroy(Product $product): RedirectResponse
    {
        $product->delete();

        return back()->with('success', 'Producto movido a papelera.');
    }

    public function duplicate(Product $product): RedirectResponse
    {
        $copy = $product->replicate();
        $copy->name = $product->name . ' (Copia)';
        $copy->slug = Str::slug($copy->name . '-' . Str::lower(Str::random(4)));
        $copy->is_active = false;
        $copy->save();

        return back()->with('success', 'Producto duplicado.');
    }

    public function bulkUpdate(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'min:1'],
            'ids.*' => ['integer', 'distinct', 'exists:products,id'],
            'action' => ['required', 'string', 'in:activate,deactivate,set_category,apply_offer,increase_prices,clear_offer,trash,restore'],
            'category_id' => ['exclude_unless:action,set_category', 'required', 'integer', 'exists:categories,id,deleted_at,NULL'],
            'offer_percent' => ['exclude_unless:action,apply_offer', 'required', 'numeric', 'gt:0', 'lt:100', 'decimal:0,2'],
            'increase_percent' => ['exclude_unless:action,increase_prices', 'required', 'numeric', 'gt:0', 'max:10000', 'decimal:0,2'],
        ], [
            'ids.required' => 'Seleccioná al menos un producto.',
            'ids.min' => 'Seleccioná al menos un producto.',
            'ids.*.exists' => 'Uno de los productos seleccionados ya no está disponible. Actualizá el listado.',
            'ids.*.distinct' => 'La selección contiene productos repetidos.',
            'action.in' => 'Elegí una acción válida.',
            'category_id.required' => 'Elegí la categoría de destino.',
            'category_id.exists' => 'La categoría elegida no está disponible.',
            'offer_percent.required' => 'Ingresá el porcentaje de descuento.',
            'offer_percent.gt' => 'El descuento debe ser mayor que 0%.',
            'offer_percent.lt' => 'El descuento debe ser menor que 100%.',
            'increase_percent.required' => 'Ingresá el porcentaje de aumento.',
            'increase_percent.gt' => 'El aumento debe ser mayor que 0%.',
            'increase_percent.max' => 'El aumento no puede superar el 10000%.',
            '*.numeric' => 'Ingresá un número válido.',
            '*.decimal' => 'El porcentaje admite hasta dos decimales.',
        ]);

        $changed = DB::transaction(function () use ($validated): int {
            $action = $validated['action'];
            $query = Product::query()->whereIn('id', $validated['ids']);
            if ($action === 'restore') $query->onlyTrashed();
            match ($action) {
                'activate' => $query->where('is_active', false),
                'deactivate' => $query->where('is_active', true),
                'set_category' => $query->where(fn ($q) => $q->whereNull('category_id')->orWhere('category_id', '!=', $validated['category_id'])),
                'apply_offer' => $query->where('price', '>', 1),
                'increase_prices' => $query->where('price', '>', 0),
                'clear_offer' => $query->where(fn ($q) => $q->whereNotNull('offer_price')->orWhereNotNull('offer_start_at')->orWhereNotNull('offer_end_at')),
                default => null,
            };
            $ids = $query->lockForUpdate()->pluck('id')->all();
            if ($ids === []) {
                throw ValidationException::withMessages(['action' => 'La acción no se aplica a los productos seleccionados. Revisá su estado y los datos ingresados.']);
            }
            $target = Product::withTrashed()->whereIn('id', $ids);
            match ($action) {
                'activate' => $target->update(['is_active' => true]),
                'deactivate' => $target->update(['is_active' => false]),
                'set_category' => $target->update(['category_id' => (int) $validated['category_id']]),
                'apply_offer' => $this->applyOfferPercentage($ids, (float) $validated['offer_percent']),
                'increase_prices' => $this->increasePrices($ids, (float) $validated['increase_percent']),
                'clear_offer' => $target->update(['offer_price' => null, 'offer_start_at' => null, 'offer_end_at' => null]),
                'trash' => $target->delete(),
                'restore' => $target->restore(),
            };
            return count($ids);
        });

        $skipped = count($validated['ids']) - $changed;
        return back()->with('success', $changed . ' producto(s) actualizado(s).' . ($skipped > 0 ? ' ' . $skipped . ' sin cambios porque la acción no correspondía.' : ''));
    }

    private function increasePrices(array $ids, float $percentage): void
    {
        // Integer arithmetic avoids floating point errors at exact multiples of 100.
        $factor = 10000 + (int) round($percentage * 100);

        DB::transaction(function () use ($ids, $factor): void {
            $products = Product::query()->whereIn('id', $ids)->lockForUpdate()->get();
            foreach ($products as $product) {
                $price = intdiv((int) $product->price * $factor + 999999, 1000000) * 100;
                if ($price > 2147483647) {
                    throw ValidationException::withMessages([
                        'increase_percent' => 'El incremento supera el precio máximo permitido. No se modificaron los precios.',
                    ]);
                }
                $product->update(['price' => $price, 'price_calculation_mode' => 'manual']);
            }
        });
    }

    private function normalizePayload(array $payload, ?Product $product = null): array
    {
        if (($payload['price_calculation_mode'] ?? null) === 'margin') {
            $cost = array_key_exists('purchase_price', $payload) ? $payload['purchase_price'] : $product?->purchase_price;
            $margin = $payload['profit_margin'] ?? (float) SiteGlobalConfig::value('product_profit_margin', '50');
            $payload['profit_margin'] = $margin;
            if ($cost !== null) {
                $factor = 10000 + (int) round((float) $margin * 100);
                $price = intdiv((int) $cost * $factor + 999999, 1000000) * 100;
                if ($price > 2147483647) {
                    throw ValidationException::withMessages(['profit_margin' => 'El margen supera el precio máximo permitido.']);
                }
                $payload['price'] = $price;
            }
        } elseif (! array_key_exists('price_calculation_mode', $payload) && $product !== null && (int) $payload['price'] !== $product->price) {
            $payload['price_calculation_mode'] = 'manual';
        }

        if (array_key_exists('purchase_place', $payload)) {
            $place = trim((string) $payload['purchase_place']);
            if ($place !== '') {
                $existing = DB::table('purchase_places')->whereRaw('LOWER(name) = ?', [mb_strtolower($place)])->value('name');
                if ($existing === null) {
                    DB::table('purchase_places')->insertOrIgnore(['name' => $place]);
                }
                $payload['purchase_place'] = $existing ?? $place;
            } else {
                $payload['purchase_place'] = null;
            }
        }

        $payload['slug'] = trim((string) ($payload['slug'] ?? '')) !== ''
            ? Str::slug((string) $payload['slug'])
            : Str::slug((string) $payload['name']);
        $payload['stock_status'] = $payload['stock_status'] ?? 'instock';
        $payload['is_featured'] = (bool) ($payload['is_featured'] ?? false);
        $payload['is_active'] = (bool) ($payload['is_active'] ?? true);
        $cashDiscountMode = (string) ($payload['cash_discount_mode'] ?? 'global');
        $payload['cash_discount_mode'] = in_array($cashDiscountMode, ['global', 'percentage', 'manual', 'disabled'], true)
            ? $cashDiscountMode
            : 'global';

        if ($payload['cash_discount_mode'] !== 'percentage') {
            $payload['cash_discount_percentage'] = null;
        }

        if ($payload['cash_discount_mode'] !== 'manual') {
            $payload['cash_price'] = null;
        }

        foreach (['cash_discount_percentage', 'cash_discount_mode', 'cash_price'] as $cashColumn) {
            if (! Schema::hasColumn('products', $cashColumn)) {
                unset($payload[$cashColumn]);
            }
        }

        if ($product !== null && $payload['slug'] === $product->slug) {
            return $payload;
        }

        $baseSlug = $payload['slug'];
        $suffix = 1;
        while (Product::query()->where('slug', $payload['slug'])->when($product !== null, fn ($query) => $query->where('id', '!=', $product->id))->exists()) {
            $payload['slug'] = $baseSlug . '-' . $suffix;
            $suffix++;
        }

        return $payload;
    }

    private function serializeProduct(Product $product, bool $full = false): array
    {
        return [
            'id' => $product->id,
            'category_id' => $product->category_id,
            'name' => $product->name,
            'slug' => $product->slug,
            'sku' => $product->sku,
            'short_description' => $product->short_description,
            'description' => $product->description,
            'price' => $product->price,
            'purchase_price' => $product->purchase_price,
            'purchase_place' => $product->purchase_place,
            'profit_margin' => $product->profit_margin,
            'price_calculation_mode' => $product->price_calculation_mode,
            'offer_price' => $product->offer_price,
            'offer_start_at' => optional($product->offer_start_at)->format('Y-m-d\TH:i'),
            'offer_end_at' => optional($product->offer_end_at)->format('Y-m-d\TH:i'),
            'cash_discount_percentage' => $product->cash_discount_percentage,
            'cash_discount_mode' => $product->cashDiscountMode(),
            'cash_price' => $product->cash_price,
            'cash_effective_price' => $product->cashPrice(),
            'cash_discount_applies' => $product->cashDiscountApplies(),
            'cash_discount_effective_percentage' => $product->cashDiscountPercentage(),
            'stock' => $product->stock,
            'stock_status' => $product->stock_status,
            'image_url' => $product->image_url,
            'image_url_2' => $product->image_url_2,
            'image_url_3' => $product->image_url_3,
            'is_featured' => $product->is_featured,
            'is_active' => $product->is_active,
            'offer_is_active' => $product->offerIsActive(),
            'effective_price' => $product->effectivePrice(),
            'deleted_at' => optional($product->deleted_at)->format('Y-m-d H:i'),
            'validation' => $this->validationWarnings($product),
            'category' => $product->category?->only(['id', 'name']),
            'gallery' => $full ? $product->gallery() : null,
        ];
    }

    private function validationWarnings(Product $product): array
    {
        $warnings = [];
        $images = array_filter($product->gallery(), fn (?string $url): bool => trim((string) $url) !== '');

        if ($images === []) {
            $warnings[] = ['code' => 'missing_image', 'label' => 'sin imagen'];
        }

        if ($this->productSkuEnabled() && trim((string) $product->sku) === '') {
            $warnings[] = ['code' => 'missing_sku', 'label' => 'sin sku'];
        }

        if ($product->category_id === null || $product->category === null) {
            $warnings[] = ['code' => 'missing_category', 'label' => 'sin categoria'];
        }

        if ((int) $product->price <= 0) {
            $warnings[] = ['code' => 'invalid_price', 'label' => 'precio invalido'];
        }

        if ($product->offer_price !== null && (int) $product->offer_price > 0 && ((int) $product->price <= 0 || (int) $product->offer_price >= (int) $product->price)) {
            $warnings[] = ['code' => 'invalid_offer', 'label' => 'oferta invalida'];
        }

        return $warnings;
    }

    /**
     * @param array<int, int> $ids
     */
    private function applyOfferPercentage(array $ids, float $percentage): void
    {
        Product::query()
            ->whereIn('id', $ids)
            ->get()
            ->each(function (Product $product) use ($percentage): void {
                $price = (int) $product->price;

                if ($price <= 1) {
                    return;
                }

                $offerPrice = min($price - 1, max(1, (int) round($price - ($price * ($percentage / 100)))));

                $product->update([
                    'offer_price' => $offerPrice,
                    'offer_start_at' => now(),
                    'offer_end_at' => null,
                ]);
            });
    }

    private function productSkuEnabled(): bool
    {
        return SiteGlobalConfig::value('product_sku_enabled', '1') === '1';
    }

    private function serializeMissingImageProduct(Product $product): array
    {
        $googleQuery = trim($product->name . ' ' . ($product->sku ?? ''));

        return [
            'id' => $product->id,
            'name' => $product->name,
            'categoryName' => (string) ($product->category?->name ?? 'Sin categoria'),
            'sku' => (string) ($product->sku ?? ''),
            'isActive' => (bool) $product->is_active,
            'imageStatus' => $product->image_url ? 'present' : 'missing',
            'currentImageUrl' => $product->image_url,
            'imagePreviewUrl' => $product->image_url ?: $product->image_url_2 ?: $product->image_url_3,
            'googleQuery' => $googleQuery,
            'googleImagesUrl' => 'https://www.google.com/search?tbm=isch&q=' . rawurlencode($googleQuery),
            'notes' => $product->short_description ?: $product->description ?: '',
            'saveAction' => route('admin.products.quick_update', $product),
            'editUrl' => route('admin.products.edit', $product),
            'payload' => $this->serializeProduct($product, true),
        ];
    }

    private function serializeMissingSkuProduct(Product $product): array
    {
        return [
            'id' => $product->id,
            'name' => $product->name,
            'categoryName' => (string) ($product->category?->name ?? 'Sin categoria'),
            'price' => (int) $product->price,
            'priceLabel' => number_format((int) $product->price, 0, ',', '.'),
            'isActive' => (bool) $product->is_active,
            'imageUrl' => $product->image_url,
            'updateAction' => route('admin.products.quick_update', $product),
            'editUrl' => route('admin.products.edit', $product),
            'payload' => $this->serializeProduct($product, true),
        ];
    }

    private function serializeMediaItems(): array
    {
        return MediaAsset::query()
            ->latest()
            ->limit(60)
            ->get()
            ->map(fn (MediaAsset $media): array => [
                'id' => $media->id,
                'title' => $media->title,
                'tags' => $media->tags,
                'fileUrl' => $media->file_url,
            ])
            ->all();
    }
}
