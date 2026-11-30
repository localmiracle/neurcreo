ALTER TABLE tasks ALTER COLUMN app_id DROP NOT NULL;
ALTER TABLE tasks ADD COLUMN reference_brand uuid REFERENCES brands;
ALTER TABLE tasks ADD CONSTRAINT task_has_context CHECK(app_id IS NOT NULL OR reference_brand IS NOT NULL);
CREATE OR REPLACE VIEW visible_jobs AS SELECT j.* FROM jobs j WHERE NOT EXISTS(SELECT 1 FROM tasks k LEFT JOIN applications a ON a.id=k.app_id WHERE k.job_id=j.id AND NOT studio_brand_visible(coalesce(a.brand_id,k.reference_brand)));
