ALTER TABLE tasks ADD COLUMN depends_on uuid REFERENCES tasks(id);
CREATE INDEX tasks_dependencies ON tasks(depends_on) WHERE depends_on IS NOT NULL;
ALTER TABLE organizations ADD COLUMN monthly_usd numeric CHECK(monthly_usd IS NULL OR monthly_usd>=0);
CREATE TABLE quality_assessments(material_id uuid PRIMARY KEY REFERENCES materials,author uuid REFERENCES users,facts boolean NOT NULL,locale boolean NOT NULL,reason text NOT NULL,at timestamptz DEFAULT now());
CREATE TABLE brand_keywords(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),brand_id uuid REFERENCES brands,keyword text NOT NULL,locale text NOT NULL,cluster text NOT NULL,priority int NOT NULL,relevance numeric NOT NULL,source text NOT NULL,status text NOT NULL,notes text NOT NULL,UNIQUE(brand_id,locale,keyword));
CREATE TABLE embeddings(material_id uuid REFERENCES materials,model text NOT NULL,values real[] NOT NULL,created_at timestamptz DEFAULT now(),PRIMARY KEY(material_id,model));
