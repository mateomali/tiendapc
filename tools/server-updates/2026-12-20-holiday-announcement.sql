-- Ejecutar en la base de datos del sitio desde phpMyAdmin.
-- Inserta el anuncio solo si todav?a no existe la imagen correspondiente.
SET NAMES utf8mb4;

INSERT INTO site_announcements
    (id, message, link_url, display_type, image_url, sort_order, is_active)
SELECT
    next_id, '?Felices fiestas!', '', 'image',
    '/assets/img/catalog-holidays-2026.webp', next_sort_order, 1
FROM (
    SELECT COALESCE(MAX(id), 0) + 1 AS next_id,
           COALESCE(MAX(sort_order), 0) + 1 AS next_sort_order
    FROM site_announcements
) AS announcement_ids
WHERE NOT EXISTS (
    SELECT 1 FROM site_announcements
    WHERE image_url = '/assets/img/catalog-holidays-2026.webp'
);
