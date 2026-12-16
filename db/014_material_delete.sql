ALTER TABLE materials ADD COLUMN deleted_at timestamptz;
CREATE INDEX materials_not_deleted ON materials(org_id, app_id, kind, created_at DESC) WHERE deleted_at IS NULL;
CREATE OR REPLACE VIEW visible_materials AS
SELECT m.id, m.org_id, m.brand_id, m.app_id, m.kind, m.locale, m.name,
       m.version, m.series, m.parent_id, m.brand_version, m.payload,
       CASE WHEN m.quality ? 'matches'
              AND coalesce(nullif(current_setting('studio.brand_scope', true), ''), '*') <> '*'
         THEN m.quality || jsonb_build_object('matches', coalesce((
           SELECT jsonb_agg(e.match ORDER BY e.ord)
           FROM jsonb_array_elements(m.quality->'matches') WITH ORDINALITY e(match, ord)
           JOIN materials other ON other.id = (e.match->>'id')::uuid
           WHERE other.org_id = m.org_id
             AND other.deleted_at IS NULL
             AND studio_brand_visible(other.brand_id)
         ), '[]'::jsonb), 'scopeLimited', true)
         ELSE m.quality END AS quality,
       m.status, m.author, m.created_at
FROM materials m
WHERE m.deleted_at IS NULL AND studio_brand_visible(m.brand_id);

-- Historical prompts stay within the original brand as well as the current one.
CREATE OR REPLACE VIEW visible_jobs AS
SELECT j.* FROM jobs j WHERE NOT EXISTS (
  SELECT 1 FROM tasks k LEFT JOIN applications a ON a.id=k.app_id
  WHERE k.job_id=j.id AND (
    NOT studio_brand_visible(coalesce(a.brand_id,k.reference_brand))
    OR (k.input->>'brandId' IS NOT NULL AND NOT studio_brand_visible((k.input->>'brandId')::uuid))
  )
);
