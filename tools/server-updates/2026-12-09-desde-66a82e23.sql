-- Actualizacion para MySQL/MariaDB desde el commit 66a82e23.
-- Destino explicito: u552541920_sudokutienda.
-- Tablas calificadas para evitar que phpMyAdmin use information_schema
-- al volver a ejecutar o paginar las consultas de verificacion.
-- En phpMyAdmin, seleccionar la base de produccion e importar ESTE archivo
-- antes de reemplazar el codigo con el bundle. Hacer un respaldo previo.
-- Incluye las tres migraciones de productos pendientes y las registra en
-- migrations para evitar que Laravel intente volver a crear las columnas.
-- Se puede repetir: conserva los datos y la configuracion ya existente.
-- No hace falta ejecutar tambien los SQL individuales del 2026-12-08.
-- Consulta, tickets y reingresos no necesitan cambios adicionales de esquema.

USE `u552541920_sudokutienda`;
SET NAMES utf8mb4;
SET @schema_name = 'u552541920_sudokutienda';

CREATE TABLE IF NOT EXISTS `u552541920_sudokutienda`.`purchase_places` (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(160) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @column_exists = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'products'
      AND COLUMN_NAME = 'purchase_price'
);
SET @sql = IF(@column_exists = 0,
    'ALTER TABLE `u552541920_sudokutienda`.`products` ADD COLUMN purchase_price INT NULL',
    'SELECT ''products.purchase_price ya existe'' AS resultado');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- La segunda migracion convierte el costo a pesos enteros.
SET @needs_integer = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'products'
      AND COLUMN_NAME = 'purchase_price' AND DATA_TYPE <> 'int'
);
SET @sql = IF(@needs_integer > 0,
    'ALTER TABLE `u552541920_sudokutienda`.`products` MODIFY COLUMN purchase_price INT NULL',
    'SELECT ''products.purchase_price ya es INT'' AS resultado');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'products'
      AND COLUMN_NAME = 'purchase_place'
);
SET @sql = IF(@column_exists = 0,
    'ALTER TABLE `u552541920_sudokutienda`.`products` ADD COLUMN purchase_place VARCHAR(160) NULL',
    'SELECT ''products.purchase_place ya existe'' AS resultado');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'products'
      AND COLUMN_NAME = 'profit_margin'
);
SET @sql = IF(@column_exists = 0,
    'ALTER TABLE `u552541920_sudokutienda`.`products` ADD COLUMN profit_margin DECIMAL(7,2) NULL',
    'SELECT ''products.profit_margin ya existe'' AS resultado');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @column_exists = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = @schema_name AND TABLE_NAME = 'products'
      AND COLUMN_NAME = 'price_calculation_mode'
);
SET @sql = IF(@column_exists = 0,
    'ALTER TABLE `u552541920_sudokutienda`.`products` ADD COLUMN price_calculation_mode VARCHAR(10) NOT NULL DEFAULT ''manual''',
    'SELECT ''products.price_calculation_mode ya existe'' AS resultado');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

INSERT INTO `u552541920_sudokutienda`.`site_global_config` (config_key, config_value, updated_at)
SELECT 'product_profit_margin', '50', CURRENT_TIMESTAMP
WHERE NOT EXISTS (
    SELECT 1 FROM `u552541920_sudokutienda`.`site_global_config` WHERE config_key = 'product_profit_margin'
);

SET @migration_batch = (SELECT COALESCE(MAX(batch), 0) + 1 FROM `u552541920_sudokutienda`.`migrations`);
INSERT INTO `u552541920_sudokutienda`.`migrations` (migration, batch)
SELECT '2026_12_08_000001_add_product_purchase_details', @migration_batch
WHERE NOT EXISTS (
    SELECT 1 FROM `u552541920_sudokutienda`.`migrations` WHERE migration = '2026_12_08_000001_add_product_purchase_details'
);
INSERT INTO `u552541920_sudokutienda`.`migrations` (migration, batch)
SELECT '2026_12_08_000002_use_integer_product_purchase_price', @migration_batch
WHERE NOT EXISTS (
    SELECT 1 FROM `u552541920_sudokutienda`.`migrations` WHERE migration = '2026_12_08_000002_use_integer_product_purchase_price'
);
INSERT INTO `u552541920_sudokutienda`.`migrations` (migration, batch)
SELECT '2026_12_08_000003_add_product_profit_margin', @migration_batch
WHERE NOT EXISTS (
    SELECT 1 FROM `u552541920_sudokutienda`.`migrations` WHERE migration = '2026_12_08_000003_add_product_profit_margin'
);

SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'u552541920_sudokutienda' AND TABLE_NAME = 'products'
  AND COLUMN_NAME IN ('purchase_price', 'purchase_place', 'profit_margin', 'price_calculation_mode');
SELECT migration, batch FROM `u552541920_sudokutienda`.`migrations`
WHERE migration IN (
    '2026_12_08_000001_add_product_purchase_details',
    '2026_12_08_000002_use_integer_product_purchase_price',
    '2026_12_08_000003_add_product_profit_margin'
);
