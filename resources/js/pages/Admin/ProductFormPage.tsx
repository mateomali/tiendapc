import { Link, useForm } from '@inertiajs/react';
import type { ChangeEvent, FormEvent } from 'react';
import { useRef, useState } from 'react';
import { AdminLayout } from '../../layouts/AdminLayout';
import { ui } from '../../ui';
import '../../../css/product-entry.css';

interface ProductFormData {
    category_id: number;
    name: string;
    slug: string;
    sku: string;
    short_description: string;
    description: string;
    price: number | '';
    purchase_price: number | string | null;
    purchase_place: string;
    profit_margin: number | '';
    price_calculation_mode: 'manual' | 'margin';
    offer_price: number | null;
    cash_discount_mode: string;
    cash_discount_percentage: number | null;
    cash_price: number | null;
    stock: number;
    stock_status: string;
    image_url: string;
    image_url_2: string;
    image_url_3: string;
    is_featured: boolean;
    is_active: boolean;
}

interface MediaItem {
    id: number;
    title: string;
    tags?: string | null;
    fileUrl: string;
}

interface ProductFormPageProps {
    product: (ProductFormData & { id: number }) | null;
    categories: Array<{ id: number; name: string }>;
    purchasePlaces: string[];
    defaultProfitMargin?: number;
    mediaItems: MediaItem[];
    config: {
        skuEnabled: boolean;
    };
}

type ImageSlotKey = 'image_url' | 'image_url_2' | 'image_url_3';

export default function ProductFormPage({ product, categories, purchasePlaces, defaultProfitMargin = 50, config }: ProductFormPageProps): JSX.Element {
    const [addingPurchasePlace, setAddingPurchasePlace] = useState(false);
    const placeOptions = Array.from(new Set([...purchasePlaces, ...(product?.purchase_place ? [product.purchase_place] : [])]));
    const [activeSlot, setActiveSlot] = useState<ImageSlotKey>('image_url');
    const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [uploadingSlot, setUploadingSlot] = useState<ImageSlotKey | null>(null);
    const descriptionRef = useRef<HTMLTextAreaElement | null>(null);
    const manualPriceChosen = useRef(product?.purchase_price != null && product?.price_calculation_mode === 'manual');
    const form = useForm<ProductFormData>({
        category_id: product?.category_id ?? categories[0]?.id ?? 0,
        name: product?.name ?? '',
        slug: product?.slug ?? '',
        sku: product?.sku ?? '',
        short_description: product?.short_description ?? '',
        description: product?.description ?? '',
        price: product?.price ?? 0,
        purchase_price: product?.purchase_price ?? null,
        purchase_place: product?.purchase_place ?? '',
        profit_margin: product?.profit_margin ?? defaultProfitMargin,
        price_calculation_mode: product?.price_calculation_mode ?? (product ? 'manual' : 'margin'),
        offer_price: product?.offer_price ?? null,
        cash_discount_mode: product?.cash_discount_mode ?? 'global',
        cash_discount_percentage: product?.cash_discount_percentage ?? null,
        cash_price: product?.cash_price ?? null,
        stock: product?.stock ?? 0,
        stock_status: product?.stock_status ?? 'instock',
        image_url: product?.image_url ?? '',
        image_url_2: product?.image_url_2 ?? '',
        image_url_3: product?.image_url_3 ?? '',
        is_featured: product?.is_featured ?? false,
        is_active: product?.is_active ?? true,
    });

    const imageSlots = [
        { key: 'image_url' as const, label: 'Principal' },
        { key: 'image_url_2' as const, label: 'Galeria 2' },
        { key: 'image_url_3' as const, label: 'Galeria 3' },
    ];
    const submitLabel = product ? 'Actualizar producto' : 'Guardar producto';

    function updatePricing(changes: Partial<ProductFormData>): void {
        if (changes.price_calculation_mode) manualPriceChosen.current = changes.price_calculation_mode === 'manual';
        form.setData((current) => {
            const next = { ...current, ...changes };
            if (changes.purchase_price != null && current.purchase_price == null && !manualPriceChosen.current) next.price_calculation_mode = 'margin';
            if (next.price_calculation_mode === 'margin' && next.purchase_price !== null && next.purchase_price !== '' && next.profit_margin !== '') {
                const factor = 10000 + Math.round(Number(next.profit_margin) * 100);
                next.price = Math.ceil(Number(next.purchase_price) * factor / 1000000) * 100;
            }
            return next;
        });
    }

    function submitForm(event: FormEvent<HTMLFormElement>): void {
        event.preventDefault();
        if (form.processing || uploadingSlot !== null) return;

        form.transform((data) => ({
            ...data,
            price: data.price === '' ? 0 : data.price,
        }));

        form.post(product ? route('admin.products.update', product.id) : route('admin.products.store'), {
            onFinish: () => {
                form.transform((data) => data);
            },
        });
    }

    function applyDescriptionFormat(tag: 'strong' | 'em' | 'u'): void {
        const textarea = descriptionRef.current;
        const value = form.data.description ?? '';

        if (!textarea) {
            form.setData('description', `${value}<${tag}></${tag}>`);
            return;
        }

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = value.slice(start, end);
        const fallbackText = tag === 'strong' ? 'texto en negrita' : tag === 'em' ? 'texto en cursiva' : 'texto subrayado';
        const wrappedText = `<${tag}>${selectedText || fallbackText}</${tag}>`;
        const nextValue = `${value.slice(0, start)}${wrappedText}${value.slice(end)}`;

        form.setData('description', nextValue);

        window.requestAnimationFrame(() => {
            textarea.focus();
            const selectionStart = start + tag.length + 2;
            const selectionEnd = selectionStart + (selectedText || fallbackText).length;
            textarea.setSelectionRange(selectionStart, selectionEnd);
        });
    }

    function clearImageSlot(slot: ImageSlotKey): void {
        form.setData(slot, '');
        if (activeSlot === slot) {
            setUploadError(null);
            setUploadFeedback(null);
        }
    }

    function handleDirectFileChange(slot: ImageSlotKey, event: ChangeEvent<HTMLInputElement>): void {
        const file = event.target.files?.[0] ?? null;

        if (!file) {
            return;
        }

        void uploadImageToSlot(slot, file, event.currentTarget);
    }

    async function uploadImageToSlot(slot: ImageSlotKey, file: File, input: HTMLInputElement): Promise<void> {
        const title = form.data.name.trim() || file.name;
        const payload = new FormData();
        payload.append('file', file);
        payload.append('title', title);
        payload.append('tags', 'producto');

        setActiveSlot(slot);
        setUploadingSlot(slot);
        setUploadError(null);
        setUploadFeedback(null);

        try {
            const response = await fetch(route('admin.media.upload'), {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '',
                },
                body: payload,
            });
            const data = (await response.json().catch(() => null)) as { media?: MediaItem; message?: string; errors?: Record<string, string[]> } | null;

            if (!response.ok || !data?.media) {
                const firstError = data?.errors ? Object.values(data.errors).flat()[0] : null;
                throw new Error(firstError || data?.message || 'No se pudo subir la imagen.');
            }

            const uploaded = data.media;
            const slotLabel = imageSlots.find((item) => item.key === slot)?.label ?? 'imagen';
            form.setData(slot, uploaded.fileUrl);
            setUploadFeedback(`Imagen subida y asignada a ${slotLabel}.`);
            input.value = '';
        } catch (error) {
            setUploadError(error instanceof Error ? error.message : 'No se pudo subir la imagen.');
        } finally {
            setUploadingSlot(null);
        }
    }

    const inputClass = (key: keyof ProductFormData): string => `${ui.input} ${form.errors[key] ? '!border-rose-500' : ''}`;
    const error = (key: keyof ProductFormData): JSX.Element | null => form.errors[key]
        ? <p id={`${key}-error`} className="product-entry-error">{form.errors[key]}</p> : null;
    const saving = form.processing || uploadingSlot !== null;

    return (
        <AdminLayout title={product ? 'Editar producto' : 'Nuevo producto'}>
            <form className="product-entry" onSubmit={submitForm}>
                <div className="product-entry-heading">
                    <div>
                        <Link href={route('admin.products.index')} className="product-entry-back">← Productos</Link>
                        <h2>{product ? 'Editar producto' : 'Nuevo producto'}</h2>
                    </div>
                    <details className="product-entry-help" onKeyDown={(event) => { if (event.key === 'Escape') { event.currentTarget.open = false; event.currentTarget.querySelector('summary')?.focus(); } }}>
                        <summary aria-label="Ayuda del formulario" title="Ayuda">?</summary>
                        <div className="product-entry-help-content">
                            <h3>Ayuda para cargar un producto</h3>
                            <dl>
                                <dt>Datos obligatorios</dt><dd>Los campos con * son obligatorios. Los datos de compra y las descripciones son opcionales.</dd>
                                <dt>Compra y ganancia</dt><dd>Al cargar el costo se calcula el precio de venta con el margen elegido. El margen se suma al costo: $1000 + 50% = $1500. El resultado se redondea hacia arriba cada $100.</dd>
                                <dt>Precio manual</dt><dd>Podés escribir el precio de venta directamente o elegir Precio manual. El importe manual se conserva al cambiar el costo.</dd>
                                <dt>Margen predeterminado</dt><dd>Es {defaultProfitMargin}%. Se cambia en <Link href={route('admin.settings.index')}>Configuración → Productos</Link>. Cada producto puede tener su propio margen.</dd>
                                <dt>Lugares de compra</dt><dd>Los lugares nuevos se agregan a la lista al guardar el producto. Los datos de compra son de uso interno.</dd>
                                <dt>Precio en efectivo</dt><dd>Usá el ajuste global, un porcentaje propio, un precio manual o desactivalo para este producto.</dd>
                                <dt>Publicación e imágenes</dt><dd>Visible en la tienda permite publicar u ocultar el producto. Destacado lo resalta en el catálogo. Podés subir hasta tres imágenes; la principal aparece en el listado.</dd>
                            </dl>
                        </div>
                    </details>
                </div>

                {Object.keys(form.errors).length > 0 ? (
                    <div role="alert" className="product-entry-alert">
                        <strong>Revisá los datos antes de guardar.</strong>
                        <ul>{Object.entries(form.errors).map(([key, message]) => <li key={key}><a href={`#${key}`} onClick={() => document.getElementById(key)?.focus()}>{message}</a></li>)}</ul>
                    </div>
                ) : null}

                <div className="product-entry-columns">
                    <div className="product-entry-main">
                        <section className="product-entry-section" aria-labelledby="product-information">
                            <h3 id="product-information">Información del producto</h3>
                            <div className={ui.field}>
                                <label htmlFor="name" className={ui.fieldLabel}>Nombre del producto *</label>
                                <input id="name" className={inputClass('name')} autoComplete="off" maxLength={160} required placeholder="Ej.: Auriculares inalámbricos Sony" value={form.data.name} aria-invalid={!!form.errors.name} aria-describedby={form.errors.name ? 'name-error' : undefined} onChange={(event) => form.setData('name', event.target.value)} />
                                {error('name')}
                            </div>
                            <div className="product-entry-fields">
                                <div className={ui.field}>
                                    <label htmlFor="category_id" className={ui.fieldLabel}>Categoría *</label>
                                    <select id="category_id" className={inputClass('category_id')} required value={form.data.category_id || ''} onChange={(event) => form.setData('category_id', Number(event.target.value))}>
                                        <option value="" disabled>Seleccionar categoría</option>
                                        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                                    </select>
                                    {error('category_id')}
                                </div>
                                {config.skuEnabled ? <div className={ui.field}>
                                    <label htmlFor="sku" className={ui.fieldLabel}>SKU <span className="product-entry-optional">Opcional</span></label>
                                    <input id="sku" className={inputClass('sku')} maxLength={120} placeholder="Código del producto" value={form.data.sku} onChange={(event) => form.setData('sku', event.target.value)} />
                                    {error('sku')}
                                </div> : null}
                            </div>
                        </section>

                        <section className="product-entry-section" aria-labelledby="product-purchase">
                            <div className="product-entry-section-heading"><h3 id="product-purchase">Datos de compra</h3><span className="product-entry-optional">Opcionales</span></div>
                            <div className="product-entry-fields">
                                <div className={ui.field}>
                                    <label htmlFor="purchase_price" className={ui.fieldLabel}>Precio de compra ($)</label>
                                    <div className="product-entry-money"><span aria-hidden="true">$</span><input id="purchase_price" className={inputClass('purchase_price')} type="number" min={0} step={1} inputMode="numeric" placeholder="Sin especificar" value={form.data.purchase_price ?? ''} onChange={(event) => updatePricing({ purchase_price: event.target.value === '' ? null : event.target.value })} /></div>
                                    {error('purchase_price')}
                                </div>
                                <div className={ui.field}>
                                    <label htmlFor="purchase_place" className={ui.fieldLabel}>Lugar de compra</label>
                                    <select id="purchase_place" className={inputClass('purchase_place')} value={addingPurchasePlace ? '__new__' : form.data.purchase_place} onChange={(event) => {
                                        const value = event.target.value;
                                        setAddingPurchasePlace(value === '__new__');
                                        form.setData('purchase_place', value === '__new__' ? '' : value);
                                    }}>
                                        <option value="">Sin especificar</option>
                                        {placeOptions.map((place) => <option key={place} value={place}>{place}</option>)}
                                        <option value="__new__">+ Agregar un lugar nuevo</option>
                                    </select>
                                    {addingPurchasePlace ? <>
                                        <label htmlFor="new-purchase-place" className={ui.fieldLabel}>Nombre del nuevo lugar</label>
                                        <input id="new-purchase-place" className={inputClass('purchase_place')} maxLength={160} placeholder="Nombre del proveedor o comercio" value={form.data.purchase_place} onChange={(event) => form.setData('purchase_place', event.target.value)} />
                                    </> : null}
                                    {error('purchase_place')}
                                </div>
                            </div>
                            {form.data.purchase_price !== null && form.data.purchase_price !== '' ? <>
                                <div className="product-entry-fields">
                                    <div className={ui.field}>
                                        <label htmlFor="price_calculation_mode" className={ui.fieldLabel}>Calcular precio de venta</label>
                                        <select id="price_calculation_mode" className={inputClass('price_calculation_mode')} value={form.data.price_calculation_mode} onChange={(event) => updatePricing({ price_calculation_mode: event.target.value as 'manual' | 'margin' })}>
                                            <option value="margin">Por margen de ganancia</option>
                                            <option value="manual">Precio manual</option>
                                        </select>
                                        {error('price_calculation_mode')}
                                    </div>
                                    <div className={ui.field}>
                                        <label htmlFor="profit_margin" className={ui.fieldLabel}>Margen de ganancia (%)</label>
                                        <input id="profit_margin" className={inputClass('profit_margin')} type="number" min={0} max={10000} step="0.01" required={form.data.price_calculation_mode === 'margin'} disabled={form.data.price_calculation_mode === 'manual'} value={form.data.profit_margin} onChange={(event) => updatePricing({ profit_margin: event.target.value === '' ? '' : Number(event.target.value) })} />
                                        {error('profit_margin')}
                                    </div>
                                </div>
                            </> : null}
                        </section>

                        <section className="product-entry-section" aria-labelledby="product-pricing">
                            <h3 id="product-pricing">Precio de venta y stock</h3>
                            <div className="product-entry-fields">
                                <div className={ui.field}>
                                    <label htmlFor="price" className={ui.fieldLabel}>Precio de venta ($) *</label>
                                    <div className="product-entry-money"><span aria-hidden="true">$</span><input id="price" className={inputClass('price')} type="number" min={0} step={1} required inputMode="numeric" value={form.data.price} onFocus={() => { if (form.data.price === 0) form.setData('price', ''); }} onChange={(event) => updatePricing({ price: event.target.value === '' ? '' : Number(event.target.value), price_calculation_mode: 'manual' })} /></div>
                                    {error('price')}
                                </div>
                                <div className={ui.field}>
                                    <label htmlFor="offer_price" className={ui.fieldLabel}>Precio de oferta ($) <span className="product-entry-optional">Opcional</span></label>
                                    <div className="product-entry-money"><span aria-hidden="true">$</span><input id="offer_price" className={inputClass('offer_price')} type="number" min={0} step={1} inputMode="numeric" placeholder="Sin oferta" value={form.data.offer_price ?? ''} onChange={(event) => form.setData('offer_price', event.target.value === '' ? null : Number(event.target.value))} /></div>
                                    {error('offer_price')}
                                </div>
                                <div className={ui.field}>
                                    <label htmlFor="stock" className={ui.fieldLabel}>Unidades en stock</label>
                                    <input id="stock" className={inputClass('stock')} type="number" min={0} step={1} inputMode="numeric" value={form.data.stock} onChange={(event) => form.setData('stock', Number(event.target.value))} />
                                    {error('stock')}
                                </div>
                                <div className={ui.field}>
                                    <label htmlFor="stock_status" className={ui.fieldLabel}>Disponibilidad</label>
                                    <select id="stock_status" className={inputClass('stock_status')} value={form.data.stock_status} onChange={(event) => form.setData('stock_status', event.target.value)}>
                                        <option value="instock">En stock</option><option value="outofstock">Sin stock</option><option value="onbackorder">A pedido</option>
                                    </select>
                                    {error('stock_status')}
                                </div>
                            </div>
                            <details className="product-entry-details" open={form.data.cash_discount_mode !== 'global' || !!form.errors.cash_price || !!form.errors.cash_discount_percentage || undefined}>
                                <summary>Precio en efectivo <span className="product-entry-muted">{form.data.cash_discount_mode === 'global' ? 'Ajuste global' : 'Personalizado'}</span></summary>
                                <div className="product-entry-fields">
                                    <div className={ui.field}>
                                        <label htmlFor="cash_discount_mode" className={ui.fieldLabel}>Aplicar descuento</label>
                                        <select id="cash_discount_mode" className={inputClass('cash_discount_mode')} value={form.data.cash_discount_mode} onChange={(event) => form.setData('cash_discount_mode', event.target.value)}>
                                            <option value="global">Usar ajuste global</option><option value="percentage">Porcentaje propio</option><option value="manual">Precio manual</option><option value="disabled">Sin precio en efectivo</option>
                                        </select>
                                        {error('cash_discount_mode')}
                                    </div>
                                    {form.data.cash_discount_mode === 'percentage' ? <div className={ui.field}>
                                        <label htmlFor="cash_discount_percentage" className={ui.fieldLabel}>Descuento (%)</label>
                                        <input id="cash_discount_percentage" className={inputClass('cash_discount_percentage')} type="number" min={0} max={100} step="0.1" value={form.data.cash_discount_percentage ?? ''} onChange={(event) => form.setData('cash_discount_percentage', event.target.value === '' ? null : Number(event.target.value))} />
                                        {error('cash_discount_percentage')}
                                    </div> : null}
                                    {form.data.cash_discount_mode === 'manual' ? <div className={ui.field}>
                                        <label htmlFor="cash_price" className={ui.fieldLabel}>Precio en efectivo ($)</label>
                                        <input id="cash_price" className={inputClass('cash_price')} type="number" min={0} step={1} inputMode="numeric" value={form.data.cash_price ?? ''} onChange={(event) => form.setData('cash_price', event.target.value === '' ? null : Number(event.target.value))} />
                                        {error('cash_price')}
                                    </div> : null}
                                </div>
                            </details>
                        </section>

                        <section className="product-entry-section" aria-labelledby="product-description">
                            <div className="product-entry-section-heading"><h3 id="product-description">Descripción</h3><span className="product-entry-optional">Opcional</span></div>
                            <div className={ui.field}>
                                <label htmlFor="short_description" className={ui.fieldLabel}>Descripción breve</label>
                                <textarea id="short_description" rows={2} className={ui.textarea} placeholder="Características principales en pocas palabras" value={form.data.short_description} onChange={(event) => form.setData('short_description', event.target.value)} />
                                {error('short_description')}
                            </div>
                            <div className={ui.field}>
                                <label htmlFor="description" className={ui.fieldLabel}>Descripción completa</label>
                                <div className="product-entry-editor">
                                    <div className="product-entry-format" role="toolbar" aria-label="Formato de la descripción">
                                        <button type="button" aria-label="Negrita" title="Negrita" onClick={() => applyDescriptionFormat('strong')}><strong>B</strong></button>
                                        <button type="button" aria-label="Cursiva" title="Cursiva" onClick={() => applyDescriptionFormat('em')}><em>I</em></button>
                                        <button type="button" aria-label="Subrayado" title="Subrayado" onClick={() => applyDescriptionFormat('u')}><u>U</u></button>
                                    </div>
                                    <textarea id="description" ref={descriptionRef} rows={7} placeholder="Especificaciones, contenido de la caja y otros detalles" value={form.data.description} onChange={(event) => form.setData('description', event.target.value)} />
                                </div>
                                {error('description')}
                            </div>
                        </section>
                    </div>

                    <div className="product-entry-side">
                        <section className="product-entry-section" aria-labelledby="product-publication">
                            <h3 id="product-publication">Publicación</h3>
                            <label className="product-entry-check"><input type="checkbox" checked={form.data.is_active} onChange={(event) => form.setData('is_active', event.target.checked)} /><span><strong>Visible en la tienda</strong></span></label>
                            <label className="product-entry-check"><input type="checkbox" checked={form.data.is_featured} onChange={(event) => form.setData('is_featured', event.target.checked)} /><span><strong>Producto destacado</strong></span></label>
                            {error('is_active')}{error('is_featured')}
                        </section>

                        <section className="product-entry-section" aria-labelledby="product-images">
                            <div className="product-entry-section-heading"><h3 id="product-images">Imágenes</h3><span className="product-entry-optional">Hasta 3</span></div>
                            <div className="product-entry-images">
                                {imageSlots.map((slot, index) => <div key={slot.key} className={index === 0 ? 'product-entry-image product-entry-image-main' : 'product-entry-image'}>
                                    <div className="product-entry-image-preview">
                                        {form.data[slot.key] ? <>
                                            <img src={form.data[slot.key]} alt={`Imagen ${slot.label}`} />
                                            <button type="button" className="product-entry-image-remove" aria-label={`Quitar imagen ${slot.label}`} disabled={uploadingSlot !== null} onClick={() => clearImageSlot(slot.key)}>×</button>
                                        </> : <div className="product-entry-image-empty"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="8" cy="8" r="1.5" /><path d="m3 17 5-5 4 4 4-6 5 7" /></svg><span>{index === 0 ? 'Imagen principal' : slot.label}</span></div>}
                                    </div>
                                    <label className="product-entry-upload"><span>{uploadingSlot === slot.key ? 'Subiendo…' : form.data[slot.key] ? 'Cambiar imagen' : index === 0 ? 'Subir imagen principal' : 'Subir imagen'}</span><input className="sr-only" type="file" accept="image/*" aria-label={`Subir imagen ${slot.label}`} disabled={uploadingSlot !== null || form.processing} onChange={(event) => handleDirectFileChange(slot.key, event)} /></label>
                                    {error(slot.key)}
                                </div>)}
                            </div>
                            {uploadFeedback ? <p role="status" className="text-sm text-emerald-700">{uploadFeedback}</p> : null}
                            {uploadError ? <p role="alert" className="product-entry-error">{uploadError}</p> : null}
                        </section>
                    </div>
                </div>

                <div className="product-entry-actions">
                    <p className="product-entry-muted" role="status">{uploadingSlot !== null ? 'Subiendo imagen…' : form.processing ? 'Guardando…' : form.isDirty ? 'Sin guardar' : ''}</p>
                    <div>
                        <Link href={route('admin.products.index')} className="product-entry-cancel">Cancelar</Link>
                        <button type="submit" className="product-entry-save" disabled={saving}>{form.processing ? 'Guardando…' : submitLabel}</button>
                    </div>
                </div>
            </form>
        </AdminLayout>
    );
}
