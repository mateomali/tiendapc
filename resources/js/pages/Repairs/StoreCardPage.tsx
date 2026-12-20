import { Head, Link } from '@inertiajs/react';
import { useEffect } from 'react';
import { StoreTicketHeader } from '../../components/StoreTicketHeader';
import { repairButtonClass } from '../../repairUi';

export default function StoreCardPage({ businessHours }: { businessHours: string }): JSX.Element {
    useEffect(() => {
        const frame = window.requestAnimationFrame(() => window.print());

        return () => window.cancelAnimationFrame(frame);
    }, []);

    return (
        <>
            <Head title="Tarjeta del local" />
            <div className="min-h-screen bg-[#eef5ff] px-3 py-3 text-black print:min-h-0 print:w-[80mm] print:bg-white print:p-0">
                <div className="mx-auto mb-2 flex max-w-[80mm] justify-center gap-1.5 print:hidden">
                    <Link href={route('repairs.workbench')} className={repairButtonClass('soft', 'sm')}>
                        Volver a consultas
                    </Link>
                    <button type="button" className={repairButtonClass('primary', 'sm')} onClick={() => window.print()}>
                        Imprimir
                    </button>
                </div>
                <main className="mx-auto max-w-[80mm] bg-white p-[4mm] font-[Arial,Helvetica,sans-serif] print:break-inside-avoid">
                    <StoreTicketHeader businessHours={businessHours} variant="card" />
                </main>
            </div>
        </>
    );
}
