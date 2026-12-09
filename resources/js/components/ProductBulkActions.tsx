import { useForm } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import type { FormEvent } from 'react';
import { formatCurrency } from '../utils';
import '../../css/product-bulk.css';

interface Item {
    id: number;
    name: string;
    price: number;
    category_id: number | null;
    is_active: boolean;
    deleted_at?: string | null;
    offer_price?: number | null;
    offer_start_at?: string | null;
    offer_end_at?: string | null;
}
const actions = [
    { key: 'increase_prices', label: 'Aumentar precios', hint: 'Porcentaje y redondeo cada $100' },
    { key: 'apply_offer', label: 'Aplicar oferta', hint: 'Descuento sobre el precio de venta' },
    { key: 'clear_offer', label: 'Quitar ofertas', hint: 'Eliminar oferta y sus fechas' },
    { key: 'set_category', label: 'Cambiar categoría', hint: 'Mover a otra categoría' },
    { key: 'activate', label: 'Publicar', hint: 'Mostrar productos inactivos' },
    { key: 'deactivate', label: 'Ocultar', hint: 'Dejar de mostrar en la tienda' },
    { key: 'trash', label: 'Mover a papelera', hint: 'Se pueden restaurar después' },
    { key: 'restore', label: 'Restaurar', hint: 'Recuperar desde la papelera' },
] as const;
type Action = typeof actions[number]['key'];
interface Payload { ids: number[]; action: string; category_id: string; offer_percent: string; increase_percent: string }

export function ProductBulkActions({ products, selectedIds, categories, onSelectionChange, pendingCount }: {
    products: Item[];
    selectedIds: number[];
    categories: { id: number; name: string }[];
    onSelectionChange: (ids: number[]) => void;
    pendingCount: number;
}): JSX.Element {
    const form = useForm<Payload>({ ids: [], action: '', category_id: '', offer_percent: '', increase_percent: '' });
    const selected = products.filter((p) => selectedIds.includes(p.id));
    const checkbox = useRef<HTMLInputElement>(null);
    const allSelected = products.length > 0 && selected.length === products.length;
    useEffect(() => { if (checkbox.current) checkbox.current.indeterminate = selected.length > 0 && !allSelected; }, [selected.length, allSelected]);

    function applicable(p: Item, action: string): boolean {
        if (action === 'restore') return !!p.deleted_at;
        if (p.deleted_at) return false;
        switch (action) {
            case 'activate': return !p.is_active;
            case 'deactivate': return p.is_active;
            case 'apply_offer': return p.price > 1;
            case 'increase_prices': return p.price > 0;
            case 'clear_offer': return p.offer_price != null || !!p.offer_start_at || !!p.offer_end_at;
            case 'set_category': return form.data.action !== 'set_category' || form.data.category_id === '' || p.category_id !== Number(form.data.category_id);
            case 'trash': return true;
            default: return false;
        }
    }
    const eligible = selected.filter((p) => applicable(p, form.data.action));
    const action = actions.find((a) => a.key === form.data.action);
    const percent = Number(form.data.action === 'increase_prices' ? form.data.increase_percent : form.data.offer_percent);
    const parametersValid = form.data.action === 'increase_prices' ? form.data.increase_percent !== '' && percent > 0 && percent <= 10000
        : form.data.action === 'apply_offer' ? form.data.offer_percent !== '' && percent > 0 && percent < 100
        : form.data.action === 'set_category' ? form.data.category_id !== '' : !!action;

    function result(p: Item): string {
        switch (form.data.action as Action) {
            case 'increase_prices': return formatCurrency(Math.ceil(p.price * (10000 + Math.round(percent * 100)) / 1000000) * 100);
            case 'apply_offer': return formatCurrency(Math.min(p.price - 1, Math.max(1, Math.round(p.price * (1 - percent / 100)))));
            case 'clear_offer': return 'Sin oferta';
            case 'set_category': return categories.find((c) => c.id === Number(form.data.category_id))?.name ?? '';
            case 'activate': return 'Visible en tienda';
            case 'deactivate': return 'Oculto en tienda';
            case 'trash': return 'En papelera';
            case 'restore': return p.is_active ? 'Restaurado · Visible' : 'Restaurado · Oculto';
        }
    }
    function submit(event: FormEvent): void {
        event.preventDefault();
        if (!parametersValid || eligible.length === 0 || pendingCount > 0 || form.processing) return;
        if (form.data.action === 'trash' && !window.confirm(`Mover ${eligible.length} producto(s) a la papelera? Podés restaurarlos después.`)) return;
        form.transform((data) => ({ ...data, ids: selected.map((p) => p.id) }));
        form.post(route('admin.products.bulk'), { preserveScroll: true, onSuccess: () => { onSelectionChange([]); form.reset(); } });
    }
    const descriptions: Record<string, string> = {
        increase_prices: 'Aumenta el precio de venta y redondea hacia arriba cada $100 ($1620 → $1700). Conserva ofertas, precio en efectivo manual y costo de compra. El precio de venta pasa a modo manual.',
        apply_offer: 'Calcula la oferta desde el precio de venta guardado. Reemplaza la oferta anterior y la activa desde hoy, sin fecha de fin.',
        clear_offer: 'Elimina el precio de oferta y sus fechas. Se vuelve a usar el precio de venta habitual.',
        set_category: 'Cambia la categoría de los productos seleccionados.',
        activate: 'Publica los productos inactivos. Los productos en papelera se restauran con la acción Restaurar.',
        deactivate: 'Oculta los productos publicados. Los mantiene en el administrador.',
        trash: 'Quita los productos de la tienda y los mueve a la papelera. Podés recuperarlos con Restaurar.',
        restore: 'Recupera los productos de la papelera conservando su estado de publicación anterior.',
    };

    return <section id="acciones-masivas" className="product-bulk" aria-labelledby="bulk-heading">
        <div className="product-bulk-heading"><div><h3 id="bulk-heading">Acciones masivas</h3><p>1. Seleccioná productos · 2. Elegí una acción · 3. Revisá y aplicá</p></div><strong role="status">{selected.length} seleccionados</strong></div>
        <div className="product-bulk-selection">
            <label><input ref={checkbox} type="checkbox" checked={allSelected} disabled={products.length === 0 || form.processing} onChange={(event) => onSelectionChange(event.target.checked ? products.map((p) => p.id) : [])} />Seleccionar los {products.length} resultados del filtro</label>
            <button type="button" disabled={selected.length === 0 || form.processing} onClick={() => onSelectionChange([])}>Quitar selección</button>
        </div>
        <form onSubmit={submit}>
            <fieldset disabled={form.processing}>
                <legend className="sr-only">Elegir acción masiva</legend>
                <div className="product-bulk-options">{actions.map((a) => {
                    const count = selected.filter((p) => applicable(p, a.key)).length;
                    return <button key={a.key} type="button" aria-pressed={form.data.action === a.key} onClick={() => { form.setData('action', a.key); form.clearErrors(); }}>
                        <strong>{a.label}</strong><span>{a.hint}</span>{selected.length > 0 ? <span>{count} aplicable(s)</span> : null}
                    </button>;
                })}</div>
                {action ? <div className="product-bulk-detail">
                    <h4>{action.label}</h4><p>{descriptions[action.key]}</p>
                    {action.key === 'set_category' ? <label className="product-bulk-field">Categoría de destino<select required value={form.data.category_id} onChange={(event) => form.setData('category_id', event.target.value)}><option value="">Elegir categoría</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label> : null}
                    {action.key === 'apply_offer' || action.key === 'increase_prices' ? <label className="product-bulk-field">{action.key === 'apply_offer' ? 'Porcentaje de descuento (%)' : 'Porcentaje de aumento (%)'}<input required type="number" min="0.01" max={action.key === 'apply_offer' ? '99.99' : '10000'} step="0.01" placeholder="Ej.: 10" value={action.key === 'apply_offer' ? form.data.offer_percent : form.data.increase_percent} onChange={(event) => form.setData(action.key === 'apply_offer' ? 'offer_percent' : 'increase_percent', event.target.value)} /></label> : null}
                    {selected.length === 0 ? <p>Seleccioná productos en las casillas del listado o usá “Seleccionar los resultados del filtro”.</p>
                        : eligible.length === 0 ? <p role="status">Esta acción no corresponde a los productos seleccionados.</p>
                            : <p role="status"><strong>{eligible.length} producto(s) para actualizar.</strong> {selected.length - eligible.length > 0 ? `${selected.length - eligible.length} sin cambios: están en otro estado o ya tienen el valor elegido.` : ''}</p>}
                    {parametersValid && eligible.length > 0 ? <div className="product-bulk-preview"><p>Vista previa{eligible.length > 5 ? ` · Primeros 5 de ${eligible.length}` : ''}</p><div><table><thead><tr><th>Producto</th><th>{action.key === 'increase_prices' || action.key === 'apply_offer' ? 'Precio de venta actual' : 'Estado actual'}</th><th>Resultado</th></tr></thead><tbody>{eligible.slice(0, 5).map((p) => <tr key={p.id}><td>{p.name}</td><td>{action.key === 'increase_prices' || action.key === 'apply_offer' ? formatCurrency(p.price) : action.key === 'set_category' ? categories.find((c) => c.id === p.category_id)?.name ?? 'Sin categoría' : action.key === 'clear_offer' ? p.offer_price == null ? 'Con fechas de oferta' : formatCurrency(p.offer_price) : p.deleted_at ? 'En papelera' : p.is_active ? 'Visible' : 'Oculto'}</td><td>{result(p)}</td></tr>)}</tbody></table></div></div> : null}
                </div> : <p className="product-bulk-empty">Elegí la acción que querés realizar. Solo se aplicará a los productos seleccionados del filtro actual.</p>}
                {pendingCount > 0 ? <p role="status" className="product-bulk-warning">Hay {pendingCount} producto(s) con cambios sin guardar. Guardalos o descartalos antes de aplicar acciones masivas.</p> : null}
                {Object.keys(form.errors).length > 0 ? <div role="alert" className="product-bulk-error">{Object.entries(form.errors).map(([key, message]) => <p key={key}>{message}</p>)}</div> : null}
                <div className="product-bulk-submit"><span>{form.processing ? 'Aplicando cambios…' : 'La vista previa usa los datos guardados.'}</span><button type="submit" disabled={!parametersValid || eligible.length === 0 || pendingCount > 0 || form.processing}>{form.processing ? 'Aplicando…' : `Aplicar a ${eligible.length} producto(s)`}</button></div>
            </fieldset>
        </form>
    </section>;
}
