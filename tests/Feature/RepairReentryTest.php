<?php

use App\Models\RepairEvent;
use App\Models\RepairOrder;
use App\Models\RepairPayment;
use App\Models\SiteGlobalConfig;
use App\Services\RepairService;
use Inertia\Testing\AssertableInertia as Assert;

it('shows an old order reentered today on the first consultation page by its new intake date', function (): void {
    $this->travelTo(now()->setTime(12, 0));
    SiteGlobalConfig::putValue('repair_orders_per_page', '24');
    $service = app(RepairService::class);
    $old = $service->create(['nombre_cliente' => 'Reingreso antiguo', 'modelo' => 'TCL', 'descripcion' => 'Pantalla', 'monto' => 100]);
    $service->deliver($old);
    $old->update(['fecha' => now()->subMonths(6)->toDateString()]);
    $snapshot = $old->fresh()->getAttributes();
    foreach (range(1, 25) as $number) {
        $service->create(['nombre_cliente' => 'Ingreso '.$number, 'modelo' => 'TCL', 'descripcion' => 'Pantalla', 'monto' => 100]);
    }

    $this->withSession(['repair_tech_authenticated' => true])
        ->post(route('repairs.orders.reenter', $old), ['descripcion' => 'Bateria', 'monto' => 200])
        ->assertSessionHasNoErrors();

    foreach ([[], ['summary_range' => 'custom', 'summary_from' => now()->toDateString(), 'summary_to' => now()->toDateString()]] as $filters) {
        $this->get(route('repairs.workbench', $filters))->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('pagination.page', 1)
                ->where('pagination.total', 26)
                ->where('tickets.0.id', $old->id)
                ->where('tickets.0.fecha', now()->toDateString())
                ->has('tickets.0.repairs', 1)
                ->where('tickets.0.repairs.0.entregado', 'no')
                ->has('tickets.0.historyRepairs', 2));
    }
    expect($old->fresh()->getAttributes())->toBe($snapshot);
});

it('reenters a delivered phone as a new unpaid work preserving the previous work', function (): void {
    $service = app(RepairService::class);
    $previous = $service->create([
        'nombre_cliente' => 'Cliente reingreso', 'modelo' => 'TCL 50 5G', 'marca' => 'TCL',
        'descripcion' => 'Cambio de modulo', 'monto' => 50000, 'senia' => 10000,
        'categorias_reparacion' => 1,
    ]);
    $service->markReady($previous);
    $service->deliver($previous, '2026-10-15', 'ticket');
    $previous->update(['fecha' => '2026-10-01']);
    $snapshot = $previous->fresh()->getAttributes();
    $previousPayments = RepairPayment::where('orden_id', $previous->id)->get()->toArray();

    $this->withSession(['repair_tech_authenticated' => true])
        ->post(route('repairs.orders.reenter', $previous), [
            'descripcion' => 'No carga bateria', 'monto' => 50000,
        ])->assertSessionHasNoErrors()->assertRedirect(route('repairs.workbench', ['q' => $previous->id]));

    $new = RepairOrder::where('id', $previous->id)->orderByDesc('reparacion')->firstOrFail();
    expect($new->reparacion)->toBe($previous->reparacion + 1)
        ->and($new->modelo)->toBe($previous->modelo)
        ->and($new->marca)->toBe($previous->marca)
        ->and((float) $new->monto)->toBe(50000.0)
        ->and((float) $new->senia)->toBe(0.0)
        ->and($new->estado)->toBe('PENDIENTE')
        ->and($new->entregado)->toBe('no')
        ->and($new->fecha->format('Y-m-d'))->toBe(now()->toDateString())
        ->and($new->fecha_entregado)->toBeNull()
        ->and($new->garantia_motivo)->toBeNull()
        ->and($previous->fresh()->getAttributes())->toBe($snapshot)
        ->and(RepairPayment::where('orden_id', $previous->id)->get()->toArray())->toBe($previousPayments);
    expect(RepairEvent::where('orden_id', $new->id)->where('reparacion', $new->reparacion)
        ->where('evento', 'NUEVO_TRABAJO_REINGRESO')->exists())->toBeTrue();

    $this->get(route('repairs.workbench', ['q' => $previous->id]))->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->has('tickets.0.historyRepairs', 2)
            ->where('tickets.0.historyRepairs.0.entregado', 'si')
            ->where('tickets.0.historyRepairs.0.fecha_entregado', '2026-10-15')
            ->where('tickets.0.historyRepairs.1.entregado', 'no'));

    $this->get(route('repairs.tickets.show', ['orderId' => $previous->id]))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
            ->where('ticket.fecha', now()->toDateString())
            ->has('ticket.repairs', 1)
            ->where('ticket.repairs.0.descripcion', 'NO CARGA BATERIA')
            ->where('ticket.totalMonto', 50000)
            ->where('ticket.totalSenia', 0)
            ->has('ticket.historyRepairs', 2));
});

it('filters current orders by multiple works or distinct equipment without counting history', function (): void {
    $service = app(RepairService::class);
    $single = $service->create(['nombre_cliente' => 'Uno', 'modelo' => 'TCL', 'descripcion' => 'Pantalla', 'monto' => 100]);
    $service->deliver($single);
    $service->reenterAsNewWork($single, ['descripcion' => 'Bateria', 'monto' => 200]);
    $works = $service->create(['nombre_cliente' => 'Dos', 'modelo' => 'TCL', 'descripcion' => 'Pantalla', 'monto' => 100]);
    $service->addRepair($works, ['modelo' => 'TCL', 'descripcion' => 'Bateria', 'monto' => 200]);
    $devices = $service->create(['nombre_cliente' => 'Tres', 'modelo' => 'TCL', 'descripcion' => 'Pantalla', 'monto' => 100]);
    $service->addRepair($devices, ['modelo' => 'Samsung A10', 'descripcion' => 'Bateria', 'monto' => 200]);

    $this->withSession(['repair_tech_authenticated' => true])
        ->get(route('repairs.workbench', ['multiples' => 'trabajos']))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('tickets', 2)->where('pagination.total', 2));
    $this->get(route('repairs.workbench', ['multiples' => 'equipos']))
        ->assertOk()->assertInertia(fn (Assert $page) => $page
            ->has('tickets', 1)->where('tickets.0.id', $devices->id)
            ->has('tickets.0.repairs', 2)->where('pagination.total', 1));
});

it('allows changing the new work price and rejects reentry of active work', function (): void {
    $service = app(RepairService::class);
    $previous = $service->create(['nombre_cliente' => 'Cliente', 'modelo' => 'TCL', 'descripcion' => 'Pantalla', 'monto' => 50000]);
    $this->withSession(['repair_tech_authenticated' => true])
        ->post(route('repairs.orders.reenter', $previous), ['descripcion' => 'Bateria'])->assertStatus(422);
    $service->deliver($previous);
    $this->post(route('repairs.orders.reenter', $previous), ['descripcion' => 'Bateria'])->assertSessionHasErrors('monto');
    $this->post(route('repairs.orders.reenter', $previous), ['descripcion' => 'Bateria', 'monto' => 25000, 'senia' => -1])->assertSessionHasErrors('senia');
    $this->post(route('repairs.orders.reenter', $previous), ['descripcion' => 'Bateria', 'monto' => 25000, 'senia' => 30000])->assertSessionHasErrors('senia');
    $this->post(route('repairs.orders.reenter', $previous), ['descripcion' => 'Bateria', 'monto' => -1])->assertSessionHasErrors('monto');
    $this->post(route('repairs.orders.reenter', $previous), ['descripcion' => '', 'monto' => 25000])->assertSessionHasErrors('descripcion');
    $this->post(route('repairs.orders.reenter', $previous), ['descripcion' => 'Bateria', 'monto' => 25000])->assertSessionHasNoErrors();
    expect((float) RepairOrder::where('id', $previous->id)->orderByDesc('reparacion')->firstOrFail()->monto)->toBe(25000.0);
});

it('records the new deposit separately when the same failure returns as paid work', function (): void {
    $service = app(RepairService::class);
    $previous = $service->create(['nombre_cliente' => 'Cliente', 'modelo' => 'TCL', 'descripcion' => 'No carga', 'monto' => 50000, 'senia' => 10000]);
    $service->deliver($previous);
    $snapshot = $previous->fresh()->getAttributes();
    $payments = RepairPayment::where('orden_id', $previous->id)->where('reparacion', $previous->reparacion)->get()->toArray();

    $this->withSession(['repair_tech_authenticated' => true])
        ->post(route('repairs.orders.reenter', $previous), [
            'descripcion' => 'No carga', 'monto' => 25000, 'senia' => 5000, 'senia_method' => 'transferencia',
        ])->assertSessionHasNoErrors();

    $new = RepairOrder::where('id', $previous->id)->orderByDesc('reparacion')->firstOrFail();
    expect((float) $new->monto)->toBe(25000.0)
        ->and((float) $new->senia)->toBe(5000.0)
        ->and($new->estado)->toBe('PENDIENTE')
        ->and($new->garantia_motivo)->toBeNull()
        ->and($previous->fresh()->getAttributes())->toBe($snapshot)
        ->and(RepairPayment::where('orden_id', $previous->id)->where('reparacion', $previous->reparacion)->get()->toArray())->toBe($payments);
    $payment = RepairPayment::where('orden_id', $new->id)->where('reparacion', $new->reparacion)->sole();
    expect((float) $payment->amount)->toBe(5000.0)->and($payment->method)->toBe('transferencia');
});
