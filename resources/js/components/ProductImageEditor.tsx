import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { buttonClass } from '../ui';

const slots = [
    { key: 'image_url', label: 'Principal' },
    { key: 'image_url_2', label: 'Imagen 2' },
    { key: 'image_url_3', label: 'Imagen 3' },
] as const;
type ImageSlot = typeof slots[number]['key'];

export function ProductImageEditor({ name, images, onChange, className }: {
    name: string;
    images: Record<ImageSlot, string>;
    onChange: (slot: ImageSlot, url: string) => void;
    className: string;
}): JSX.Element {
    const [open, setOpen] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState('');
    const [position, setPosition] = useState({ left: 0, top: 0 });
    useEffect(() => {
        if (!open) return;
        const close = () => setOpen(false);
        window.addEventListener('resize', close);
        window.addEventListener('scroll', close, true);
        return () => {
            window.removeEventListener('resize', close);
            window.removeEventListener('scroll', close, true);
        };
    }, [open]);

    async function upload(slot: ImageSlot, file: File): Promise<void> {
        setUploading(true);
        setError('');
        try {
            const body = new FormData();
            body.append('file', file);
            body.append('title', name || file.name);
            body.append('tags', 'producto');
            const response = await fetch(route('admin.media.upload'), {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '',
                },
                body,
            });
            const data = await response.json();
            if (!response.ok || !data.media?.fileUrl) {
                throw new Error(Object.values(data.errors ?? {}).flat()[0] as string || data.message || 'No se pudo subir la imagen.');
            }
            onChange(slot, data.media.fileUrl);
        } catch (cause) {
            setError(cause instanceof Error ? cause.message : 'No se pudo subir la imagen.');
        } finally {
            setUploading(false);
        }
    }

    return <div className="relative">
        <button type="button" className={className} aria-label={`Editar imágenes de ${name}`} aria-expanded={open} onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect();
            setPosition({ left: Math.max(8, Math.min(rect.left, window.innerWidth - 296)), top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 370)) });
            setOpen(!open);
        }}>
            {images.image_url ? <img src={images.image_url} alt={name} className="h-full w-full object-contain" /> : <span>Sin foto</span>}
        </button>
        {open ? createPortal(<div role="dialog" aria-label={`Imágenes de ${name}`} style={position} className="fixed z-[9999] w-72 max-w-[80vw] rounded-lg border border-slate-200 bg-white p-3 text-sm text-ink-900 shadow-md" onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }}>
            <div className="mb-3 flex items-center justify-between gap-2"><strong>Imágenes del producto</strong><button type="button" aria-label="Cerrar imágenes" onClick={() => setOpen(false)}>×</button></div>
            {slots.map(({ key, label }) => <div key={key} className="mb-3 flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center border border-slate-200 text-xs">
                    {images[key] ? <img src={images[key]} alt={label} className="h-full w-full object-contain" /> : 'Sin foto'}
                </div>
                <div className="min-w-0"><span className="block font-semibold">{label}</span>
                    <label className="cursor-pointer text-brand-700 underline">{images[key] ? 'Cambiar' : 'Subir'}<input type="file" accept="image/*" className="sr-only" aria-label={`Subir ${label}`} disabled={uploading} onChange={(event) => { const file = event.target.files?.[0]; if (file) void upload(key, file); event.target.value = ''; }} /></label>
                    {images[key] ? <button type="button" className="ml-3 text-red-700 underline" disabled={uploading} onClick={() => onChange(key, '')}>Quitar</button> : null}
                </div>
            </div>)}
            {uploading ? <p role="status">Subiendo imagen…</p> : <p className="text-xs">Guardá la fila para aplicar los cambios.</p>}
            {error ? <p role="alert" className="text-red-700">{error}</p> : null}
            <button type="button" className={buttonClass('soft', 'sm')} onClick={() => setOpen(false)}>Listo</button>
        </div>, document.body) : null}
    </div>;
}
