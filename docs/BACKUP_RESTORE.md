# Backup, Restore & Cron Runbook — Campus Lost & Found

## 1. Scheduling Daily Jobs (`pg_cron` + `pg_net`)

Enable **`pg_cron`** (and **`pg_net`** for HTTP calls to `cleanup`) in **Supabase Dashboard → Database → Extensions**.

### A. Daily post aging (`age_posts`, 01:00 UTC)
```sql
select cron.schedule(
  'age-posts',
  '0 1 * * *',
  'select public.age_posts()'
);
```

### B. Daily storage cleanup (`cleanup`, 02:00 UTC)
Set `CLEANUP_SECRET` in **Supabase Dashboard → Edge Functions → Secrets**, then schedule the authenticated POST call (replace `<PROJECT_REF>` and `<CLEANUP_SECRET>` inside the SQL Editor only — never commit real secrets to Git):

```sql
select cron.schedule(
  'storage-cleanup',
  '0 2 * * *',
  $$
  select net.http_post(
    url := 'https://<PROJECT_REF>.supabase.co/functions/v1/cleanup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cleanup-secret', '<CLEANUP_SECRET>'
    ),
    body := '{}'::jsonb
  );
  $$
);
```

### C. Check last run & status
```sql
-- Active schedules
select jobid, jobname, schedule, active from cron.job;

-- Latest 20 executions
select j.jobname, r.status, r.start_time, r.end_time, r.return_message
from cron.job_run_details r
join cron.job j on j.jobid = r.jobid
order by r.start_time desc
limit 20;
```

---

## 2. Database Backup & Restore

### Backup (weekly)
Using the Supabase CLI or `pg_dump` (keep dumps encrypted and outside Git):
```powershell
pg_dump --dbname="postgresql://postgres:<DB_PASS>@db.<PROJECT_REF>.supabase.co:5432/postgres" `
  --schema=public --format=custom --file="backup-clf-$(Get-Date -Format 'yyyy-MM-dd').dump"
```
You can also download CSV exports anytime from **Admin → Activity Log & Export** (`/admin/log`).

### Restore (test on a separate staging/test project first)
```powershell
pg_restore --dbname="postgresql://postgres:<TEST_DB_PASS>@db.<TEST_PROJECT_REF>.supabase.co:5432/postgres" `
  --clean --if-exists --no-owner --schema=public "backup-clf-YYYY-MM-DD.dump"
```
After restoring:
1. Reload PostgREST schema cache: `notify pgrst, 'reload schema';`
2. Verify row counts:
   ```sql
   select 'lost_posts' as tbl, count(*) from public.lost_posts
   union all select 'found_items', count(*) from public.found_items
   union all select 'returns', count(*) from public.returns
   union all select 'audit_log', count(*) from public.audit_log;
   ```

---

## 3. Storage Photos Backup & Restore (`post-images` & `return-photos`)

1. Download objects from both private buckets using Supabase Storage API (with a temporary server-side script or Dashboard) into a secure, non-Git folder organized by bucket and path (`<user_id>/<uuid>.jpg`).
2. To restore onto a test project:
   - Ensure buckets `post-images` and `return-photos` exist (private, 300 KB limit, `image/jpeg`).
   - Re-upload each file to the exact same path (`<user_id>/<uuid>.jpg`) so `post_images.path` and `returns.photo_path` resolve cleanly via signed URLs.
   - Open one found item on `/` and one return record in `/admin/returned` to confirm images load.
