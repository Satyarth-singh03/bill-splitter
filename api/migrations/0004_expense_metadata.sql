-- 0004_expense_metadata.sql
-- Expense metadata for transparent shared history (payer, creator, category, date, split method)

ALTER TABLE bills ADD COLUMN description TEXT;
ALTER TABLE bills ADD COLUMN category TEXT NOT NULL DEFAULT 'General';
ALTER TABLE bills ADD COLUMN expense_date TEXT;
ALTER TABLE bills ADD COLUMN split_method TEXT NOT NULL DEFAULT 'equal' CHECK (split_method IN ('equal', 'custom'));
ALTER TABLE bills ADD COLUMN paid_by_member_id TEXT REFERENCES members(id) ON DELETE SET NULL;
ALTER TABLE bills ADD COLUMN created_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE bills ADD COLUMN updated_at TEXT;

ALTER TABLE bill_shares ADD COLUMN verified_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX idx_bills_created_by ON bills (created_by_user_id);
CREATE INDEX idx_bills_paid_by ON bills (paid_by_member_id);
