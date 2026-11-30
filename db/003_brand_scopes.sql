ALTER TABLE members ADD COLUMN brand_scope uuid[];
ALTER TABLE invites ADD COLUMN brand_scope uuid[];
CREATE FUNCTION studio_brand_visible(brand uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('studio.brand_scope',true),''),'*')='*'
 OR brand::text=ANY(string_to_array(current_setting('studio.brand_scope',true),','))
$$;
CREATE VIEW visible_brands AS SELECT * FROM brands WHERE studio_brand_visible(id);
CREATE VIEW visible_applications AS SELECT * FROM applications WHERE studio_brand_visible(brand_id);
CREATE VIEW visible_materials AS SELECT * FROM materials WHERE studio_brand_visible(brand_id);
CREATE VIEW visible_knowledge AS SELECT * FROM knowledge WHERE brand_id IS NULL OR studio_brand_visible(brand_id);
CREATE VIEW visible_jobs AS SELECT j.* FROM jobs j WHERE NOT EXISTS(SELECT 1 FROM tasks k JOIN applications a ON a.id=k.app_id WHERE k.job_id=j.id AND NOT studio_brand_visible(a.brand_id));
CREATE VIEW visible_audit_logs AS SELECT * FROM audit_logs WHERE coalesce(nullif(current_setting('studio.brand_scope',true),''),'*')='*';
CREATE VIEW visible_notifications AS SELECT * FROM notifications WHERE coalesce(nullif(current_setting('studio.brand_scope',true),''),'*')='*';
CREATE VIEW visible_presets AS SELECT p.* FROM presets p WHERE NOT EXISTS(SELECT 1 FROM applications a WHERE a.id::text IN(SELECT jsonb_array_elements_text(p.settings->'apps')) AND NOT studio_brand_visible(a.brand_id));
