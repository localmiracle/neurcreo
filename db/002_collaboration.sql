CREATE TABLE invites(token text PRIMARY KEY,org_id uuid REFERENCES organizations,email text NOT NULL,role studio_role NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE notifications(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),org_id uuid REFERENCES organizations,subject text NOT NULL,created_at timestamptz DEFAULT now());
CREATE INDEX notifications_recent ON notifications(org_id,created_at DESC);
CREATE TABLE notification_reads(notification_id uuid REFERENCES notifications,user_id uuid REFERENCES users,PRIMARY KEY(notification_id,user_id));
CREATE TABLE listing_assets(app_id uuid REFERENCES applications,material_id uuid REFERENCES materials,PRIMARY KEY(app_id,material_id));
