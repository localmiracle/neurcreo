CREATE TABLE billing_reservations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),org_id uuid NOT NULL REFERENCES organizations,task_id uuid NOT NULL REFERENCES tasks,reserved numeric NOT NULL,estimated numeric,created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX billing_month ON billing_reservations(org_id,created_at);
