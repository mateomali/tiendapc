interface StoreTicketHeaderProps {
    businessHours: string;
    variant?: 'ticket' | 'card';
}

const storeName = 'SUDOKU';
const storeAddress = 'AV. JOSE DE SAN MARTIN 2658 - MERLO';
const storePhone = '1128974824';

export function StoreTicketHeader({ businessHours, variant = 'ticket' }: StoreTicketHeaderProps): JSX.Element {
    if (variant === 'card') {
        return (
            <header className="border border-black px-[3mm] py-[3mm] text-center">
                <h1 className="text-[34px] font-black leading-none tracking-[0.09em]">{storeName}</h1>
                <div className="mt-[2.5mm] border-y border-black py-[2mm]">
                    <div className="flex flex-wrap items-baseline justify-center gap-x-2 leading-tight">
                        <span className="text-[10px] font-bold uppercase tracking-wide">WhatsApp</span>
                        <strong className="text-[20px] font-black tabular-nums tracking-wide">{storePhone}</strong>
                    </div>
                    <div className="mt-1 text-[14px] font-bold leading-tight">www.sudokumerlo.com</div>
                </div>
                <div className="mt-[2.5mm] text-[11px] leading-snug">
                    <div className="font-bold">{storeAddress}</div>
                    <div className="mt-1">Horario de atención: {businessHours}</div>
                </div>
            </header>
        );
    }

    return (
        <header className="text-center">
            <div className="text-[21px] font-black leading-[1.02] tracking-[0.06em]">{storeName}</div>
            <div className="text-[11px] leading-[1.15]">{storeAddress}</div>
            <div className="mx-auto my-[3px] w-full border-t border-dashed border-black pt-[3px]">
                <span className="text-[10px] leading-[1.05]">WHATSAPP: </span>
                <strong className="text-[12.5px] leading-[1.05] tracking-[0.02em]">{storePhone}</strong>
            </div>
            <div className="mx-auto mt-[2px] max-w-[68mm] text-[9.5px] leading-[1.15]">HORARIO DE ATENCION: {businessHours}</div>
        </header>
    );
}
