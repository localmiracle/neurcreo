-- Comparison snapshots can predate a change in a user's brand scope.
CREATE OR REPLACE VIEW visible_materials AS
SELECT m.id, m.org_id, m.brand_id, m.app_id, m.kind, m.locale, m.name,
       m.version, m.series, m.parent_id, m.brand_version, m.payload,
       CASE WHEN m.quality ? 'matches'
              AND coalesce(nullif(current_setting('studio.brand_scope', true), ''), '*') <> '*'
         THEN m.quality || jsonb_build_object('matches', coalesce((
           SELECT jsonb_agg(e.match ORDER BY e.ord)
           FROM jsonb_array_elements(m.quality->'matches') WITH ORDINALITY e(match, ord)
           JOIN materials other ON other.id = (e.match->>'id')::uuid
           WHERE other.org_id = m.org_id AND studio_brand_visible(other.brand_id)
         ), '[]'::jsonb), 'scopeLimited', true)
         ELSE m.quality END AS quality,
       m.status, m.author, m.created_at
FROM materials m WHERE studio_brand_visible(m.brand_id);
CREATE INDEX tasks_nlp_app_recent ON tasks(app_id,created_at DESC) WHERE kind='nlp';
CREATE INDEX tasks_generating_app ON tasks(app_id,created_at DESC)
WHERE kind='metadata' AND status IN ('queued','running');
