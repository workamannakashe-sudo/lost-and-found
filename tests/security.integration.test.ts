import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';

/**
 * Real-user-session integration tests against a dedicated TEST Supabase project.
 * Never uses the service role key.
 *
 * Required env vars to enable each suite:
 *   TEST_SUPABASE_URL, TEST_SUPABASE_ANON_KEY
 *   TEST_STUDENT_EMAIL, TEST_STUDENT_PASSWORD
 *   TEST_STAFF_EMAIL, TEST_STAFF_PASSWORD
 *   TEST_STAFF2_EMAIL, TEST_STAFF2_PASSWORD
 *   TEST_ADMIN_EMAIL, TEST_ADMIN_PASSWORD (aal1 session without MFA)
 *   TEST_DISABLED_EMAIL, TEST_DISABLED_PASSWORD
 *   TEST_RETURN_ITEM_ID, TEST_RETURN_PHOTO_PATH, TEST_RETURN_PHOTO_PATH_2
 *   TEST_SUPER_ADMIN_EMAIL
 */

const PROD_PROJECT_REF = 'jkehybowzmcyxzhdlnop';
const url = process.env.TEST_SUPABASE_URL ?? '';
const anonKey = process.env.TEST_SUPABASE_ANON_KEY ?? '';
const hasTestProject = Boolean(url && anonKey);

if (hasTestProject && url.includes(PROD_PROJECT_REF)) {
  throw new Error(
    `Refusing to run integration tests against production project (${PROD_PROJECT_REF}). Use a separate TEST Supabase project.`
  );
}

function newClient(): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signIn(email: string, password: string): Promise<SupabaseClient> {
  const client = newClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Sign-in failed for ${email}: ${error.message}`);
  return client;
}

describe.skipIf(!hasTestProject)('Security Integration Tests (real user sessions)', () => {
  it('blocks signup with an outside (non-college) email domain', async () => {
    const client = newClient();
    const { error } = await client.auth.signUp({
      email: `outsider-${Date.now()}@outside-example.com`,
      password: 'FakeTestPassword123!',
    });
    expect(error).not.toBeNull();
  });

  it('blocks subdomain spoofing of the student domain', async () => {
    const client = newClient();
    const { error } = await client.auth.signUp({
      email: `spoof-${Date.now()}@sub.sipnaengg.ac.in`,
      password: 'FakeTestPassword123!',
    });
    expect(error).not.toBeNull();
  });

  const hasStudent = hasTestProject && Boolean(process.env.TEST_STUDENT_EMAIL && process.env.TEST_STUDENT_PASSWORD);
  it.skipIf(!hasStudent)(
    'student cannot post found items, read returns/audit_log, open return-photos, or change role',
    async () => {
      const student = await signIn(
        process.env.TEST_STUDENT_EMAIL!,
        process.env.TEST_STUDENT_PASSWORD!
      );

      const [foundRpc, roleRpc, returnsRead, auditRead, storageRead] = await Promise.all([
        student.rpc('create_found_item', {
          p: {
            item_name: 'Student Attempt',
            category_id: 5,
            place: 'Library',
            found_date: '2026-12-01',
            desk_id: 1,
            request_id: crypto.randomUUID(),
          },
        }),
        student.rpc('set_role', {
          p_email: process.env.TEST_STUDENT_EMAIL!,
          p_role: 'admin',
        }),
        student.from('returns').select('*'),
        student.from('audit_log').select('*'),
        student.storage
          .from('return-photos')
          .createSignedUrl(process.env.TEST_RETURN_PHOTO_PATH ?? 'nonexistent/file.jpg', 60),
      ]);

      expect(foundRpc.error).not.toBeNull();
      expect(roleRpc.error).not.toBeNull();
      expect(returnsRead.data ?? []).toHaveLength(0);
      expect(auditRead.data ?? []).toHaveLength(0);
      expect(storageRead.error).not.toBeNull();
    }
  );

  const hasAdmin =
    hasTestProject &&
    Boolean(process.env.TEST_ADMIN_EMAIL && process.env.TEST_ADMIN_PASSWORD);
  it.skipIf(!hasAdmin)(
    'admin without aal2 authenticator has rank 2 (staff only) and cannot affect super_admin',
    async () => {
      const admin = await signIn(
        process.env.TEST_ADMIN_EMAIL!,
        process.env.TEST_ADMIN_PASSWORD!
      );

      const { data: rank } = await admin.rpc('my_rank');
      expect(Number(rank)).toBeLessThan(3);

      const superAdminEmail = process.env.TEST_SUPER_ADMIN_EMAIL ?? 'super@example.com';
      const [uploadRes, disableSuperRes, roleRes] = await Promise.all([
        admin.rpc('upload_staff', { p_rows: [{ name: 'X', email: 'x@example.com' }] }),
        admin.rpc('set_user_active', { p_email: superAdminEmail, p_active: false }),
        admin.rpc('set_role', { p_email: superAdminEmail, p_role: 'staff' }),
      ]);

      expect(uploadRes.error).not.toBeNull();
      expect(disableSuperRes.error).not.toBeNull();
      expect(roleRes.error).not.toBeNull();
    }
  );

  const hasStaff =
    hasTestProject &&
    Boolean(
      process.env.TEST_STAFF_EMAIL &&
        process.env.TEST_STAFF_PASSWORD &&
        process.env.TEST_RETURN_ITEM_ID
    );
  it.skipIf(!hasStaff)('return requires photo and verification note >= 10 chars', async () => {
    const staff = await signIn(process.env.TEST_STAFF_EMAIL!, process.env.TEST_STAFF_PASSWORD!);

    const noPhoto = await staff.rpc('complete_return', {
      p: {
        found_item_id: process.env.TEST_RETURN_ITEM_ID!,
        receiver_name: 'Test Owner',
        college_id: '24BT0001',
        department: 'CSE',
        phone: '9876543210',
        email: 'owner@sipnaengg.ac.in',
        photo_path: '',
        verification_note: 'Verified college ID and sticker',
        consent: true,
        owner_confirmed: true,
      },
    });
    expect(noPhoto.error).not.toBeNull();

    const shortNote = await staff.rpc('complete_return', {
      p: {
        found_item_id: process.env.TEST_RETURN_ITEM_ID!,
        receiver_name: 'Test Owner',
        college_id: '24BT0001',
        department: 'CSE',
        phone: '9876543210',
        email: 'owner@sipnaengg.ac.in',
        photo_path: process.env.TEST_RETURN_PHOTO_PATH ?? 'missing.jpg',
        verification_note: 'short',
        consent: true,
        owner_confirmed: true,
      },
    });
    expect(shortNote.error).not.toBeNull();
  });

  const hasTwoStaff =
    hasStaff &&
    Boolean(
      process.env.TEST_STAFF2_EMAIL &&
        process.env.TEST_STAFF2_PASSWORD &&
        process.env.TEST_RETURN_PHOTO_PATH &&
        process.env.TEST_RETURN_PHOTO_PATH_2
    );
  it.skipIf(!hasTwoStaff)(
    'two simultaneous returns for one item create exactly one record',
    async () => {
      const [s1, s2] = await Promise.all([
        signIn(process.env.TEST_STAFF_EMAIL!, process.env.TEST_STAFF_PASSWORD!),
        signIn(process.env.TEST_STAFF2_EMAIL!, process.env.TEST_STAFF2_PASSWORD!),
      ]);

      const [r1, r2] = await Promise.all([
        s1.rpc('complete_return', {
          p: {
            found_item_id: process.env.TEST_RETURN_ITEM_ID!,
            receiver_name: 'Receiver One',
            college_id: '24BT0001',
            department: 'CSE',
            phone: '9876543210',
            email: 'r1@sipnaengg.ac.in',
            photo_path: process.env.TEST_RETURN_PHOTO_PATH!,
            verification_note: 'Verified owner one details clearly',
            consent: true,
            owner_confirmed: true,
          },
        }),
        s2.rpc('complete_return', {
          p: {
            found_item_id: process.env.TEST_RETURN_ITEM_ID!,
            receiver_name: 'Receiver Two',
            college_id: '24BT0002',
            department: 'CSE',
            phone: '9876543211',
            email: 'r2@sipnaengg.ac.in',
            photo_path: process.env.TEST_RETURN_PHOTO_PATH_2!,
            verification_note: 'Verified owner two details clearly',
            consent: true,
            owner_confirmed: true,
          },
        }),
      ]);

      const successes = [r1, r2].filter((r) => !r.error);
      expect(successes).toHaveLength(1);
    }
  );

  const hasDisabled =
    hasTestProject &&
    Boolean(process.env.TEST_DISABLED_EMAIL && process.env.TEST_DISABLED_PASSWORD);
  it.skipIf(!hasDisabled)('disabled user has rank 0 and sees nothing', async () => {
    const disabled = await signIn(
      process.env.TEST_DISABLED_EMAIL!,
      process.env.TEST_DISABLED_PASSWORD!
    );
    const { data: rank } = await disabled.rpc('my_rank');
    expect(Number(rank)).toBe(0);

    const [found, lost] = await Promise.all([
      disabled.from('found_items').select('id'),
      disabled.from('lost_posts').select('id'),
    ]);
    expect(found.data ?? []).toHaveLength(0);
    expect(lost.data ?? []).toHaveLength(0);
  });
});
