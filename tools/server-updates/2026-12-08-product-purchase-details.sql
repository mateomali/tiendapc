-- Aplicar antes de subir el codigo y los assets actualizados.
CREATE TABLE IF NOT EXISTS purchase_places (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(160) NOT NULL UNIQUE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE products
    ADD COLUMN purchase_price INT NULL,
    ADD COLUMN purchase_place VARCHAR(160) NULL;
