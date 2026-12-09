-- 1. USERS (Tài khoản: PATIENT, DOCTOR, ADMIN)
CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('PATIENT', 'DOCTOR', 'ADMIN')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. SPECIALTIES (Chuyên khoa)
CREATE TABLE IF NOT EXISTS specialties (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    description TEXT
);

-- 3. DOCTORS (1-1 với users, N-1 với specialties)
CREATE TABLE IF NOT EXISTS doctors (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    specialty_id INTEGER NOT NULL REFERENCES specialties(id) ON DELETE RESTRICT,
    phone TEXT,
    experience INTEGER DEFAULT 0 CHECK (experience >= 0),
    description TEXT,
    available INTEGER DEFAULT 1 CHECK (available IN (0, 1))
);

-- 4. APPOINTMENTS (Lịch hẹn)
CREATE TABLE IF NOT EXISTS appointments (
    id SERIAL PRIMARY KEY,
    patient_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    doctor_id INTEGER NOT NULL REFERENCES doctors(id) ON DELETE CASCADE,
    date TEXT NOT NULL CHECK (date ~ '^\d{4}-\d{2}-\d{2}$'),
    time TEXT NOT NULL CHECK (time ~ '^\d{2}:\d{2}$'),
    reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED')),
    diagnosis TEXT,
    prescription TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Chốt chặn cuối chống đặt trùng: 1 bác sĩ chỉ có 1 lịch còn hiệu lực tại mỗi khung giờ.
-- Lịch đã huỷ không tính -> slot được giải phóng cho người khác đặt lại.
-- Backend bắt UniqueViolation của index này và trả 409 (kể cả khi Redis lock bị bypass).
CREATE UNIQUE INDEX IF NOT EXISTS uq_appointments_doctor_slot
    ON appointments (doctor_id, date, time)
    WHERE status <> 'CANCELLED';

-- 5. PAYMENT_ORDERS (Mỗi lần bấm "Thanh toán" = 1 đơn với vnp_TxnRef riêng)
CREATE TABLE IF NOT EXISTS payment_orders (
    id SERIAL PRIMARY KEY,
    txn_ref VARCHAR(100) NOT NULL UNIQUE,
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL CHECK (amount > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'PAID', 'FAILED')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. PAYMENT_TRANSACTIONS (Giao dịch đã thanh toán thành công)
CREATE TABLE IF NOT EXISTS payment_transactions (
    id SERIAL PRIMARY KEY,
    appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE NO ACTION,
    provider VARCHAR(20) NOT NULL DEFAULT 'VNPAY',
    provider_transaction_id VARCHAR(100) NOT NULL UNIQUE,
    txn_ref VARCHAR(100),
    amount INTEGER NOT NULL CHECK (amount > 0),
    bank_code VARCHAR(50),
    content TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

DO $$
BEGIN
    -- sepay_transaction_id -> provider_transaction_id (giữ nguyên UNIQUE + dữ liệu)
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'payment_transactions' AND column_name = 'sepay_transaction_id') THEN
        ALTER TABLE payment_transactions RENAME COLUMN sepay_transaction_id TO provider_transaction_id;
        ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS provider VARCHAR(20) NOT NULL DEFAULT 'SEPAY';
        ALTER TABLE payment_transactions ALTER COLUMN provider SET DEFAULT 'VNPAY';
    END IF;

    -- gateway -> bank_code
    IF EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'payment_transactions' AND column_name = 'gateway')
       AND NOT EXISTS (SELECT 1 FROM information_schema.columns
               WHERE table_name = 'payment_transactions' AND column_name = 'bank_code') THEN
        ALTER TABLE payment_transactions RENAME COLUMN gateway TO bank_code;
    END IF;
END $$;

ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS provider VARCHAR(20) NOT NULL DEFAULT 'VNPAY';
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS txn_ref VARCHAR(100);
ALTER TABLE payment_transactions ADD COLUMN IF NOT EXISTS bank_code VARCHAR(50);
ALTER TABLE payment_transactions DROP COLUMN IF EXISTS transfer_type;  -- chỉ SePay dùng

-- payment_transactions từng dùng CASCADE / RESTRICT -> chuẩn hoá về NO ACTION
ALTER TABLE payment_transactions
    DROP CONSTRAINT IF EXISTS payment_transactions_appointment_id_fkey;
ALTER TABLE payment_transactions
    ADD CONSTRAINT payment_transactions_appointment_id_fkey
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE NO ACTION;

-- Index thường cũ đã được thay bằng unique index uq_appointments_doctor_slot
DROP INDEX IF EXISTS idx_appointments_slot;
DROP INDEX IF EXISTS idx_users_email;
CREATE INDEX IF NOT EXISTS idx_doctors_specialty ON doctors (specialty_id);
CREATE INDEX IF NOT EXISTS idx_appointments_patient ON appointments (patient_id);
CREATE INDEX IF NOT EXISTS idx_appointments_doctor ON appointments (doctor_id);
CREATE INDEX IF NOT EXISTS idx_payment_orders_appointment ON payment_orders (appointment_id);
CREATE INDEX IF NOT EXISTS idx_payment_transactions_appointment ON payment_transactions (appointment_id);
