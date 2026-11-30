-- Apply once to an existing QuickBite database to support admin lock/unlock.
ALTER TABLE users
  ADD COLUMN is_active BOOLEAN NOT NULL DEFAULT TRUE;
