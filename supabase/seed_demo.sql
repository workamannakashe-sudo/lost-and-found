-- seed_demo.sql
-- Adds 10 realistic fake demo items across Lost, Found, Matches, Returns, Alerts, and Audit Log for pitching.
--
-- PRODUCTION SAFETY GUARD:
--   This script refuses to run unless you explicitly enable it in the current SQL session:
--     set app.allow_demo_seed = 'yes';
--   Never run this on production.
--
-- FIND DEMO RECORDS QUERY (read-only):
--   select 'lost_posts' as tbl, id, item_name from public.lost_posts where id::text like '11111111-1111-4111-8111-%'
--   union all
--   select 'found_items' as tbl, id, item_name from public.found_items where id::text like '22222222-2222-4222-8222-%'
--   union all
--   select 'matches' as tbl, id, state from public.matches where id::text like '33333333-3333-4333-8333-%'
--   union all
--   select 'post_images' as tbl, id, path from public.post_images where path like '/demo/%'
--   union all
--   select 'returns' as tbl, id, receiver_name from public.returns where email = 'aarav.demo@example.com';

do $$
declare
  v_user_id uuid;
  v_user_name text;
  v_desk_main int;
  v_desk_lib int;
  v_desk_admin int;
  c_id int;
  c_wallet int;
  c_keys int;
  c_elec int;
  c_other int;

  -- Lost post IDs (10)
  l1 uuid := '11111111-1111-4111-8111-111111111101';
  l2 uuid := '11111111-1111-4111-8111-111111111102';
  l3 uuid := '11111111-1111-4111-8111-111111111103';
  l4 uuid := '11111111-1111-4111-8111-111111111104';
  l5 uuid := '11111111-1111-4111-8111-111111111105';
  l6 uuid := '11111111-1111-4111-8111-111111111106';
  l7 uuid := '11111111-1111-4111-8111-111111111107';
  l8 uuid := '11111111-1111-4111-8111-111111111108';
  l9 uuid := '11111111-1111-4111-8111-111111111109';
  l10 uuid := '11111111-1111-4111-8111-111111111110';

  -- Found item IDs (10)
  f1 uuid := '22222222-2222-4222-8222-222222222201';
  f2 uuid := '22222222-2222-4222-8222-222222222202';
  f3 uuid := '22222222-2222-4222-8222-222222222203';
  f4 uuid := '22222222-2222-4222-8222-222222222204';
  f5 uuid := '22222222-2222-4222-8222-222222222205';
  f6 uuid := '22222222-2222-4222-8222-222222222206';
  f7 uuid := '22222222-2222-4222-8222-222222222207';
  f8 uuid := '22222222-2222-4222-8222-222222222208';
  f9 uuid := '22222222-2222-4222-8222-222222222209';
  f10 uuid := '22222222-2222-4222-8222-222222222210';

  -- Match IDs
  m1 uuid := '33333333-3333-4333-8333-333333333301';
  m2 uuid := '33333333-3333-4333-8333-333333333302';
  m3 uuid := '33333333-3333-4333-8333-333333333303';
  m4 uuid := '33333333-3333-4333-8333-333333333304';
  m5 uuid := '33333333-3333-4333-8333-333333333305';
begin
  if current_setting('app.allow_demo_seed', true) is distinct from 'yes' then
    raise exception 'Demo seed blocked for safety. To run on a non-production database, run: set app.allow_demo_seed = ''yes''; first.';
  end if;

  select id, split_part(name, ' ', 1)
  into v_user_id, v_user_name
  from public.profiles
  order by created_at asc
  limit 1;

  if v_user_id is null then
    raise exception 'Sign in at least once on the app so public.profiles has a user, then re-run seed_demo.sql.';
  end if;

  -- Ensure 3 campus desks exist
  insert into public.desks (name, location) values
    ('Main Security Desk', 'Main Gate'),
    ('Library Help Desk', 'Central Library Ground Floor'),
    ('Student Affairs Desk', 'Admin Block Room 102')
  on conflict (name) do nothing;

  select id into v_desk_main from public.desks where name = 'Main Security Desk';
  select id into v_desk_lib from public.desks where name = 'Library Help Desk';
  select id into v_desk_admin from public.desks where name = 'Student Affairs Desk';

  select id into c_id from public.categories where name = 'ID card';
  select id into c_wallet from public.categories where name = 'Wallet';
  select id into c_keys from public.categories where name = 'Keys';
  select id into c_elec from public.categories where name = 'Electronics';
  select id into c_other from public.categories where name = 'Other';

  -- ===== 10 LOST POSTS =====
  insert into public.lost_posts (id, owner_id, poster_name, item_name, category_id, brand, colour, description, place, lost_date, status, request_id, created_at) values
    (l1, v_user_id, v_user_name, 'Sony WH-1000XM5 Headphones', c_elec, 'Sony', 'Black', 'Over-ear wireless headphones inside a dark grey fabric case.', 'Main Library', current_date - 1, 'open', l1, now() - interval '1 day'),
    (l2, v_user_id, v_user_name, 'Brown Leather Bi-Fold Wallet', c_wallet, 'Fossil', 'Brown', 'Slim leather wallet with a small scuff on the front corner.', 'Canteen', current_date - 2, 'open', l2, now() - interval '2 days'),
    (l3, v_user_id, v_user_name, 'Hostel Room Keychain', c_keys, 'Godrej', 'Silver', 'Two brass keys on a blue woven lanyard.', 'Sports Ground', current_date - 3, 'open', l3, now() - interval '3 days'),
    (l4, v_user_id, v_user_name, 'Student Campus ID Card', c_id, 'College', 'Blue', 'Student ID card in a clear plastic sleeve.', 'Academic Block A', current_date - 4, 'open', l4, now() - interval '4 days'),
    (l5, v_user_id, v_user_name, 'Casio FX-991EX Calculator', c_elec, 'Casio', 'Black', 'Scientific calculator with slide-on hard cover.', 'Computer Lab', current_date - 5, 'open', l5, now() - interval '5 days'),
    (l6, v_user_id, v_user_name, 'Insulated Steel Water Bottle', c_other, 'Milton', 'Navy Blue', '1L stainless steel bottle with a matte finish.', 'Auditorium', current_date - 6, 'open', l6, now() - interval '6 days'),
    (l7, v_user_id, v_user_name, 'USB-C Laptop Charger 65W', c_elec, 'Lenovo', 'Black', '65W USB-C power brick with braided cable.', 'Seminar Hall', current_date - 8, 'open', l7, now() - interval '8 days'),
    (l8, v_user_id, v_user_name, 'Two-Wheeler Smart Key', c_keys, 'Honda', 'Black', 'Scooter key with a small rubber tag.', 'Parking Area', current_date - 10, 'closed', l8, now() - interval '10 days'),
    (l9, v_user_id, v_user_name, 'Blue Spiral Physics Notebook', c_other, 'Classmate', 'Blue', 'A4 spiral notebook with handwritten lab notes.', 'Academic Block B', current_date - 12, 'returned', l9, now() - interval '12 days'),
    (l10, v_user_id, v_user_name, 'Black Canvas Zippered Pouch', c_wallet, 'Wildcraft', 'Black', 'Small zippered pouch used for coins and metro card.', 'Main Gate', current_date - 65, 'expired', l10, now() - interval '65 days')
  on conflict (id) do nothing;

  insert into public.lost_secrets (lost_post_id, hidden_detail) values
    (l1, 'Small star sticker inside the right earcup'),
    (l2, 'Contains a metro card ending in 4821 and a passport photo'),
    (l3, 'Keychain has tag number B-204 scratched on the ring'),
    (l4, 'Name on card starts with A and roll number ends in 042'),
    (l5, 'Initials A.N. written with white marker on the back'),
    (l6, 'Dent near the bottom rim and a green cap'),
    (l7, 'Yellow tape wrapped near the USB-C plug'),
    (l8, 'Keyring has a tiny metal whistle'),
    (l9, 'First page has Roll No 24BT1042 written in red pen'),
    (l10, 'Inside lining has a small ink stain')
  on conflict (lost_post_id) do nothing;

  -- ===== 10 FOUND ITEMS =====
  insert into public.found_items (id, item_name, category_id, brand, colour, description, place, found_date, desk_id, status, created_at) values
    (f1, 'Black Wireless Headphones in Case', c_elec, 'Sony', 'Black', 'Found on a study carrel on the 2nd floor.', 'Main Library', current_date - 1, v_desk_lib, 'open', now() - interval '1 day'),
    (f2, 'Brown Leather Wallet', c_wallet, 'Fossil', 'Brown', 'Turned in near the billing counter.', 'Canteen', current_date - 2, v_desk_main, 'open', now() - interval '2 days'),
    (f3, 'Keys on Blue Lanyard', c_keys, 'Godrej', 'Silver', 'Found near the basketball court bleachers.', 'Sports Ground', current_date - 2, v_desk_main, 'open', now() - interval '2 days'),
    (f4, 'College Student ID Card', c_id, 'College', 'Blue', 'Found outside Lecture Hall 3.', 'Academic Block A', current_date - 3, v_desk_admin, 'open', now() - interval '3 days'),
    (f5, 'Casio Scientific Calculator', c_elec, 'Casio', 'Black', 'Left on terminal desk 14 after lab.', 'Computer Lab', current_date - 4, v_desk_lib, 'open', now() - interval '4 days'),
    (f6, 'Navy Steel Water Bottle', c_other, 'Milton', 'Navy Blue', 'Left under row G seats after seminar.', 'Auditorium', current_date - 5, v_desk_admin, 'open', now() - interval '5 days'),
    (f7, '65W USB-C Laptop Adapter', c_elec, 'Lenovo', 'Black', 'Found plugged into wall socket.', 'Seminar Hall', current_date - 35, v_desk_lib, 'pending', now() - interval '35 days'),
    (f8, 'Silver Metallic Pen Drive 64GB', c_elec, 'SanDisk', 'Silver', 'Found near the printer station.', 'Computer Lab', current_date - 65, v_desk_lib, 'expired', now() - interval '65 days'),
    (f9, 'Blue Spiral Lab Notebook', c_other, 'Classmate', 'Blue', 'Returned to owner after verification.', 'Academic Block B', current_date - 11, v_desk_admin, 'returned', now() - interval '11 days'),
    (f10, 'Old Black Umbrella', c_other, 'Generic', 'Black', 'Unclaimed past 60 days and disposed.', 'Main Gate', current_date - 75, v_desk_main, 'disposed', now() - interval '75 days')
  on conflict (id) do nothing;

  insert into public.found_private (found_item_id, hidden_detail, shelf, posted_by, request_id) values
    (f1, 'Star sticker inside right earcup', 'Lib-A1', v_user_id, f1),
    (f2, 'Metro card ending 4821 inside', 'Sec-B2', v_user_id, f2),
    (f3, 'Tag B-204 on key ring', 'Sec-A4', v_user_id, f3),
    (f4, 'Roll number ends in 042', 'Adm-C1', v_user_id, f4),
    (f5, 'White initials A.N. on back', 'Lib-B3', v_user_id, f5),
    (f6, 'Small dent at base, green cap', 'Adm-A2', v_user_id, f6),
    (f7, 'Yellow tape near USB-C tip', 'Lib-C1', v_user_id, f7),
    (f8, 'Contains folder named SEM4_LAB', 'Lib-D2', v_user_id, f8),
    (f9, 'Roll No 24BT1042 on page 1', 'Adm-B1', v_user_id, f9),
    (f10, 'Bent spoke on handle side', 'Sec-Z9', v_user_id, f10)
  on conflict (found_item_id) do nothing;

  -- ===== MATCHES (Suggested, Confirmed, Rejected) =====
  insert into public.matches (id, lost_post_id, found_item_id, score, state, decided_by) values
    (m1, l1, f1, 92, 'confirmed', v_user_id),
    (m2, l2, f2, 88, 'suggested', null),
    (m3, l3, f3, 84, 'suggested', null),
    (m4, l4, f4, 80, 'suggested', null),
    (m5, l5, f5, 76, 'rejected', v_user_id)
  on conflict (lost_post_id, found_item_id) do nothing;

  -- ===== SAMPLE RETURN RECORD =====
  insert into public.returns (
    found_item_id, lost_post_id, receiver_name, college_id, department,
    phone, email, photo_path, verification_note, consent, owner_confirmed, staff_id
  ) values (
    f9, l9, 'Aarav Sharma', '24BT1042', 'Computer Science',
    '9876543210', 'aarav.demo@example.com', null,
    'Checked college photo ID and verified Roll No 24BT1042 written on page 1.',
    true, true, v_user_id
  )
  on conflict do nothing;

  -- ===== SAMPLE NOTIFICATIONS =====
  insert into public.notifications (user_id, match_id, message, read, email_status) values
    (v_user_id, m1, 'A possible match for your item (Black Wireless Headphones in Case) is at Library Help Desk, Central Library Ground Floor. Please bring your ID.', false, 'sent'),
    (v_user_id, m2, 'A possible match for your item (Brown Leather Wallet) is at Main Security Desk, Main Gate. Please bring your ID.', true, 'sent');

  -- ===== SAMPLE AUDIT LOG =====
  insert into public.audit_log (actor, action, target, reason) values
    (v_user_id, 'found_created', f1::text, 'Demo intake seeded'),
    (v_user_id, 'match_confirmed', m1::text, 'Verified brand, colour, and place'),
    (v_user_id, 'returned', f9::text, 'Returned to verified owner'),
    (v_user_id, 'disposed', f10::text, 'Unclaimed past 60 days');

  -- ===== DEMO POST IMAGES =====
  -- (ID card and Wallet categories have show_photo = false, so no public photo is attached to them)
  insert into public.post_images (lost_post_id, path) values
    (l1, '/demo/headphones.svg?post=l1'),
    (l3, '/demo/keys.svg?post=l3'),
    (l5, '/demo/calculator.svg?post=l5'),
    (l6, '/demo/bottle.svg?post=l6'),
    (l7, '/demo/charger.svg?post=l7'),
    (l9, '/demo/notebook.svg?post=l9')
  on conflict (path) do nothing;

  insert into public.post_images (found_item_id, path) values
    (f1, '/demo/headphones.svg?post=f1'),
    (f3, '/demo/keys.svg?post=f3'),
    (f5, '/demo/calculator.svg?post=f5'),
    (f6, '/demo/bottle.svg?post=f6'),
    (f7, '/demo/charger.svg?post=f7'),
    (f8, '/demo/pendrive.svg?post=f8'),
    (f9, '/demo/notebook.svg?post=f9'),
    (f10, '/demo/umbrella.svg?post=f10')
  on conflict (path) do nothing;
end $$;
