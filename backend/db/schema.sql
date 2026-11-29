-- Skema RCMS Roemah Craft (PostgreSQL 16). Semua nominal rupiah = BIGINT.
CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  name          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner','admin')),
  active        BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS items (
  id               SERIAL PRIMARY KEY,
  sku              TEXT NOT NULL UNIQUE,
  name             TEXT NOT NULL,
  variant          TEXT NOT NULL DEFAULT '',
  group_name       TEXT NOT NULL,
  kind             TEXT NOT NULL CHECK (kind IN ('product','material','service')),
  unit             TEXT NOT NULL DEFAULT 'pcs',
  buy_price        BIGINT NOT NULL DEFAULT 0 CHECK (buy_price >= 0),
  sell_price_pos   BIGINT NOT NULL DEFAULT 0 CHECK (sell_price_pos >= 0),
  sell_price_online BIGINT NOT NULL DEFAULT 0 CHECK (sell_price_online >= 0),
  track_inventory  BOOLEAN NOT NULL DEFAULT FALSE,
  stock            INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  min_stock        INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
  active           BOOLEAN NOT NULL DEFAULT TRUE,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Resep: satu item jual memakai beberapa bahan; dipotong otomatis saat terjual.
CREATE TABLE IF NOT EXISTS item_components (
  item_id      INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  component_id INTEGER NOT NULL REFERENCES items(id),
  qty          INTEGER NOT NULL CHECK (qty > 0),
  PRIMARY KEY (item_id, component_id),
  CHECK (item_id <> component_id)
);

CREATE TABLE IF NOT EXISTS sales (
  id             SERIAL PRIMARY KEY,
  invoice_no     TEXT NOT NULL UNIQUE,
  sale_date      DATE NOT NULL,
  channel        TEXT NOT NULL CHECK (channel IN ('POS','Online')),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Tunai','QRIS','Transfer Bank','E-Wallet')),
  status         TEXT NOT NULL DEFAULT 'Completed' CHECK (status IN ('Completed','Cancelled','Refunded')),
  discount       BIGINT NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total          BIGINT NOT NULL CHECK (total >= 0),
  customer_note  TEXT,
  status_reason  TEXT,
  created_by     INTEGER REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sale_items (
  id         SERIAL PRIMARY KEY,
  sale_id    INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  item_id    INTEGER NOT NULL REFERENCES items(id),
  qty        INTEGER NOT NULL CHECK (qty > 0),
  unit_price BIGINT NOT NULL CHECK (unit_price >= 0)
);

CREATE TABLE IF NOT EXISTS purchases (
  id             SERIAL PRIMARY KEY,
  po_no          TEXT NOT NULL UNIQUE,
  purchase_date  DATE NOT NULL,
  supplier       TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Tunai','QRIS','Transfer Bank','E-Wallet')),
  total          BIGINT NOT NULL CHECK (total >= 0),
  created_by     INTEGER REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_items (
  id          SERIAL PRIMARY KEY,
  purchase_id INTEGER NOT NULL REFERENCES purchases(id) ON DELETE CASCADE,
  item_id     INTEGER NOT NULL REFERENCES items(id),
  qty         INTEGER NOT NULL CHECK (qty > 0),
  unit_cost   BIGINT NOT NULL CHECK (unit_cost >= 0)
);

-- Riwayat stok: hanya tambah baris (append-only), tidak boleh diubah atau dihapus.
CREATE TABLE IF NOT EXISTS stock_movements (
  id           BIGSERIAL PRIMARY KEY,
  item_id      INTEGER NOT NULL REFERENCES items(id),
  move_date    DATE NOT NULL,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('Stock In','Stock Out','Adjustment')),
  source       TEXT NOT NULL,
  qty          INTEGER NOT NULL CHECK (qty <> 0),
  stock_before INTEGER NOT NULL,
  stock_after  INTEGER NOT NULL CHECK (stock_after >= 0),
  reference    TEXT,
  note         TEXT,
  created_by   INTEGER REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (stock_before + qty = stock_after)
);

-- Buku kas: append-only. Pembatalan = baris pembalik, bukan hapus.
CREATE TABLE IF NOT EXISTS cash_entries (
  id             BIGSERIAL PRIMARY KEY,
  entry_date     DATE NOT NULL,
  entry_type     TEXT NOT NULL CHECK (entry_type IN ('Income','Expense','Initial Capital')),
  category       TEXT NOT NULL,
  amount         BIGINT NOT NULL CHECK (amount > 0),
  payment_method TEXT NOT NULL CHECK (payment_method IN ('Tunai','QRIS','Transfer Bank','E-Wallet')),
  reference      TEXT,
  description    TEXT,
  reverses_id    BIGINT REFERENCES cash_entries(id),
  created_by     INTEGER REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Kunci idempotensi: kirim ulang request yang sama tidak menggandakan transaksi.
CREATE TABLE IF NOT EXISTS submission_keys (
  key        TEXT NOT NULL,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  endpoint   TEXT NOT NULL,
  response   JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date);
CREATE INDEX IF NOT EXISTS idx_moves_item_date ON stock_movements(item_id, move_date);
CREATE INDEX IF NOT EXISTS idx_cash_date ON cash_entries(entry_date);

-- Trigger: tabel append-only menolak UPDATE/DELETE.
CREATE OR REPLACE FUNCTION forbid_change() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION '% bersifat append-only: UPDATE/DELETE ditolak', TG_TABLE_NAME USING ERRCODE = '23000'; END;
$$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_moves_append_only ON stock_movements;
CREATE TRIGGER trg_moves_append_only BEFORE UPDATE OR DELETE ON stock_movements FOR EACH ROW EXECUTE FUNCTION forbid_change();
DROP TRIGGER IF EXISTS trg_cash_append_only ON cash_entries;
CREATE TRIGGER trg_cash_append_only BEFORE UPDATE OR DELETE ON cash_entries FOR EACH ROW EXECUTE FUNCTION forbid_change();
-- Nota tidak boleh dihapus; hanya status yang boleh berubah (Completed -> Cancelled/Refunded).
CREATE OR REPLACE FUNCTION protect_sales() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'nota tidak boleh dihapus' USING ERRCODE = '23000'; END IF;
  IF NEW.total <> OLD.total OR NEW.invoice_no <> OLD.invoice_no OR NEW.sale_date <> OLD.sale_date OR NEW.discount <> OLD.discount
     THEN RAISE EXCEPTION 'isi nota tidak boleh diubah' USING ERRCODE = '23000'; END IF;
  IF OLD.status <> 'Completed' THEN RAISE EXCEPTION 'nota berstatus % tidak bisa diubah lagi', OLD.status USING ERRCODE = '23000'; END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS trg_sales_protect ON sales;
CREATE TRIGGER trg_sales_protect BEFORE UPDATE OR DELETE ON sales FOR EACH ROW EXECUTE FUNCTION protect_sales();

CREATE SEQUENCE IF NOT EXISTS invoice_seq;
CREATE SEQUENCE IF NOT EXISTS po_seq;
