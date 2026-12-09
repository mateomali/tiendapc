ALTER TABLE products
    ADD COLUMN profit_margin DECIMAL(7,2) NULL,
    ADD COLUMN price_calculation_mode VARCHAR(10) NOT NULL DEFAULT 'manual';

INSERT IGNORE INTO site_global_config (config_key, config_value, updated_at)
VALUES ('product_profit_margin', '50', CURRENT_TIMESTAMP);
