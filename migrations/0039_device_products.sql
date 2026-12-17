-- The name a headset gives itself (Build.PRODUCT), by model code: shown in the console beside a model that is not listed by hand. It names nothing.
CREATE TABLE IF NOT EXISTS device_products (
  model   TEXT PRIMARY KEY,
  product TEXT NOT NULL
);
