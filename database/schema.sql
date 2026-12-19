-- AquaMind PostgreSQL Schema
-- Load with: psql -d aquamind -f database/schema.sql

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name VARCHAR(120) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role VARCHAR(40) NOT NULL DEFAULT 'operator',
  organization VARCHAR(160),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS buildings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  name VARCHAR(160) NOT NULL,
  location_name VARCHAR(160) NOT NULL,
  latitude NUMERIC(9, 6) NOT NULL,
  longitude NUMERIC(9, 6) NOT NULL,
  roof_area_m2 NUMERIC(10, 2) NOT NULL CHECK (roof_area_m2 > 0),
  runoff_coefficient NUMERIC(4, 3) NOT NULL CHECK (runoff_coefficient BETWEEN 0 AND 1),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tanks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  capacity_l NUMERIC(12, 2) NOT NULL CHECK (capacity_l > 0),
  initial_storage_l NUMERIC(12, 2) NOT NULL CHECK (initial_storage_l >= 0),
  minimum_reserve_l NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (minimum_reserve_l >= 0),
  active_policy VARCHAR(20) NOT NULL DEFAULT 'hybrid'
    CHECK (active_policy IN ('retention', 'release', 'hybrid')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS weather_data (
  id BIGSERIAL PRIMARY KEY,
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  observed_date DATE NOT NULL,
  rainfall_mm NUMERIC(8, 2) NOT NULL DEFAULT 0,
  temp_max_c NUMERIC(5, 2),
  temp_min_c NUMERIC(5, 2),
  humidity_pct NUMERIC(5, 2),
  wind_speed_kmh NUMERIC(6, 2),
  source VARCHAR(32) NOT NULL DEFAULT 'open-meteo',
  UNIQUE (building_id, observed_date, source)
);

CREATE TABLE IF NOT EXISTS rainfall_predictions (
  id BIGSERIAL PRIMARY KEY,
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  target_date DATE NOT NULL,
  model_name VARCHAR(80) NOT NULL,
  raw_forecast_mm NUMERIC(8, 2) NOT NULL,
  predicted_mm NUMERIC(8, 2) NOT NULL,
  lower_bound_mm NUMERIC(8, 2) NOT NULL,
  upper_bound_mm NUMERIC(8, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS water_demand (
  id BIGSERIAL PRIMARY KEY,
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  effective_date DATE NOT NULL,
  daily_demand_l NUMERIC(12, 2) NOT NULL CHECK (daily_demand_l >= 0),
  category VARCHAR(40) NOT NULL DEFAULT 'general'
);

CREATE TABLE IF NOT EXISTS simulations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  policy VARCHAR(20) NOT NULL CHECK (policy IN ('retention', 'release', 'hybrid')),
  rainfall_scenario VARCHAR(20) NOT NULL DEFAULT 'normal',
  consumption_scenario VARCHAR(20) NOT NULL DEFAULT 'normal',
  total_inflow_l NUMERIC(12, 2) NOT NULL,
  total_overflow_l NUMERIC(12, 2) NOT NULL,
  total_shortage_l NUMERIC(12, 2) NOT NULL,
  final_storage_l NUMERIC(12, 2) NOT NULL,
  efficiency_pct NUMERIC(5, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS simulation_results (
  id BIGSERIAL PRIMARY KEY,
  simulation_id UUID NOT NULL REFERENCES simulations(id) ON DELETE CASCADE,
  day_index INT NOT NULL,
  sim_date DATE NOT NULL,
  rainfall_mm NUMERIC(8, 2) NOT NULL,
  inflow_l NUMERIC(12, 2) NOT NULL,
  pre_release_l NUMERIC(12, 2) NOT NULL DEFAULT 0,
  overflow_l NUMERIC(12, 2) NOT NULL,
  supplied_l NUMERIC(12, 2) NOT NULL,
  shortage_l NUMERIC(12, 2) NOT NULL,
  ending_storage_l NUMERIC(12, 2) NOT NULL
);

CREATE TABLE IF NOT EXISTS optimization_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  recommended_policy VARCHAR(20) NOT NULL CHECK (recommended_policy IN ('retention', 'release', 'hybrid')),
  retention_score NUMERIC(12, 2) NOT NULL,
  release_score NUMERIC(12, 2) NOT NULL,
  hybrid_score NUMERIC(12, 2) NOT NULL,
  rationale TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  severity VARCHAR(16) NOT NULL CHECK (severity IN ('info', 'warning', 'critical')),
  category VARCHAR(40) NOT NULL,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  recommended_action TEXT,
  is_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  building_id UUID NOT NULL REFERENCES buildings(id) ON DELETE CASCADE,
  report_type VARCHAR(60) NOT NULL,
  file_format VARCHAR(16) NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_weather_building_date ON weather_data (building_id, observed_date);
CREATE INDEX IF NOT EXISTS idx_sim_results_sim ON simulation_results (simulation_id, day_index);
CREATE INDEX IF NOT EXISTS idx_alerts_building_sev ON alerts (building_id, severity);
