<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_places', function (Blueprint $table): void {
            $table->id();
            $table->string('name', 160)->unique();
        });

        Schema::table('products', function (Blueprint $table): void {
            $table->decimal('purchase_price', 14, 2)->nullable();
            $table->string('purchase_place', 160)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('products', function (Blueprint $table): void {
            $table->dropColumn(['purchase_price', 'purchase_place']);
        });
        Schema::dropIfExists('purchase_places');
    }
};
