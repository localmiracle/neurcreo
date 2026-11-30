ALTER TABLE applications ADD COLUMN owner_name text NOT NULL DEFAULT '';
ALTER TABLE applications ADD COLUMN markets text NOT NULL DEFAULT '';
ALTER TABLE applications ADD COLUMN creative_notes text NOT NULL DEFAULT '';
ALTER TABLE applications ADD COLUMN semantic_notes text NOT NULL DEFAULT '';
CREATE OR REPLACE VIEW visible_applications AS SELECT * FROM applications WHERE studio_brand_visible(brand_id);
CREATE INDEX applications_category ON applications(org_id,category);
CREATE INDEX applications_locales ON applications USING gin(locales);
