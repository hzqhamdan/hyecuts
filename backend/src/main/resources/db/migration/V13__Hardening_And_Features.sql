-- V13: Hardening & core feature schema support
-- Note: each ALTER TABLE ADD COLUMN is a separate statement for MigrationSchemaCoverageTest compatibility.

-- 1. System-only rewards (prevents direct member redemption of auto-issued Patron quarterly rewards)
ALTER TABLE rewards ADD COLUMN system_only BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE rewards SET system_only = TRUE WHERE title = 'Quarterly Complimentary Service';

-- 2. Booking staff assignment, Stripe payment intent linkage, admin notes, and PDPA cancellation ack
ALTER TABLE bookings ADD COLUMN staff_name VARCHAR(255);
ALTER TABLE bookings ADD COLUMN payment_intent_id VARCHAR(255);
ALTER TABLE bookings ADD COLUMN admin_notes TEXT;
ALTER TABLE bookings ADD COLUMN cancellation_policy_accepted BOOLEAN NOT NULL DEFAULT FALSE;

-- 3. User PDPA consent timestamp & visit streak tracking
ALTER TABLE users ADD COLUMN pdpa_consent_at TIMESTAMP;
ALTER TABLE users ADD COLUMN streak_weeks INT NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN last_completed_booking_at TIMESTAMP;

-- 4. Staff roster table (replaces hardcoded prototype in StaffManager)
CREATE TABLE IF NOT EXISTS staff_members (
    id UUID PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    role VARCHAR(100) NOT NULL,
    schedule_json TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP NOT NULL
);

-- 5. Post-service review approval queue (replaces hardcoded prototype in ReviewQueue)
CREATE TABLE IF NOT EXISTS reviews (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id),
    booking_id UUID REFERENCES bookings(id),
    rating INT NOT NULL,
    comment TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    created_at TIMESTAMP NOT NULL,
    reviewed_at TIMESTAMP,
    reviewed_by_id UUID
);

CREATE INDEX IF NOT EXISTS idx_reviews_status_created_at ON reviews (status, created_at DESC);
