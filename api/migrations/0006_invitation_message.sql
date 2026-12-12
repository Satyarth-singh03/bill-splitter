-- 0006_invitation_message.sql
-- Optional message on home invitations

ALTER TABLE home_invitations ADD COLUMN message TEXT;
