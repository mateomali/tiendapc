<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $announcements = DB::table('site_announcements');
        $image = '/assets/img/catalog-holidays-2026.webp';

        if ($announcements->where('image_url', $image)->exists()) {
            return;
        }

        DB::table('site_announcements')->insert([
            'id' => (int) DB::table('site_announcements')->max('id') + 1,
            'message' => '¡Felices fiestas!',
            'link_url' => '',
            'display_type' => 'image',
            'image_url' => $image,
            'sort_order' => (int) DB::table('site_announcements')->max('sort_order') + 1,
            'is_active' => true,
        ]);
    }

    public function down(): void
    {
        DB::table('site_announcements')
            ->where('image_url', '/assets/img/catalog-holidays-2026.webp')
            ->where('message', '¡Felices fiestas!')
            ->delete();
    }
};
