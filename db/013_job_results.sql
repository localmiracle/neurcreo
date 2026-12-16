-- Used by visible_jobs, job history and the queue's page of recent tasks.
CREATE INDEX tasks_job_order ON tasks(job_id,created_at,id);
CREATE INDEX materials_mockup_carousel ON materials(org_id,app_id,(payload #>> '{carousel,id}'))
  WHERE kind='mockup';
