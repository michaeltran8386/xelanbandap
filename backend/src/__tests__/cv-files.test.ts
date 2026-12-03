import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createFreshSeedClone, OJT_SEED_NOW } from '../../../shared/seed/ojt-seed-data.ts';
import { createApp } from '../core/app.ts';
import { createApplicationsRouter } from '../routes/applications.routes.ts';
import { OjtDatabase } from '../store/ojt-database.ts';

// Seed: SV_SE170001 applied NV1 → COMP_FPT (active) and NV2 → COMP_VNG (WAITING);
// SV_SE170005 has not applied anywhere.
const PERIOD = 'PER_2026_W49';
const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(2000, 32), Buffer.from('\n%%EOF')]);

let store: OjtDatabase;
let app: Express;

beforeEach(() => {
  store = new OjtDatabase(createFreshSeedClone());
  store.setNow(new Date(OJT_SEED_NOW));
  app = createApp({ store, routers: [createApplicationsRouter(store)] });
});

const as = (role: 'STUDENT' | 'COMPANY' | 'ADMIN', id: string) => ({
  upload: (body: Buffer, name = 'CV Nguyễn Minh Khôi.pdf') =>
    request(app)
      .put('/api/students/me/cv')
      .set('x-user-role', role)
      .set('x-user-id', id)
      .set('Content-Type', 'application/pdf')
      .set('X-File-Name', encodeURIComponent(name))
      .send(body),
  get: (url: string) => request(app).get(url).set('x-user-role', role).set('x-user-id', id).buffer(true),
});

describe('CV upload', () => {
  it('stores the PDF, updates the profile and serves the same bytes back inline', async () => {
    const res = await as('STUDENT', 'SV_SE170001').upload(PDF);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ cvFileName: 'CV Nguyễn Minh Khôi.pdf', cvSizeBytes: PDF.length });
    const url = res.body.data.cvFileUrl as string;
    expect(url).toMatch(/^\/api\/cv-files\/CV_/);

    const file = await as('STUDENT', 'SV_SE170001').get(url);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toBe('application/pdf');
    expect(file.headers['content-disposition']).toMatch(/^inline;/);
    expect(file.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.compare(file.body as Buffer, PDF)).toBe(0);
  });

  it('rejects non-PDF content, empty bodies and files over 5 MB', async () => {
    const fake = await as('STUDENT', 'SV_SE170001').upload(Buffer.from('MZ not a pdf'), 'virus.pdf');
    expect(fake.status).toBe(400);
    expect(fake.body.error.message).toContain('PDF');
    expect((await as('STUDENT', 'SV_SE170001').upload(Buffer.alloc(0))).status).toBe(400);
    const big = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(5 * 1024 * 1024)]);
    expect((await as('STUDENT', 'SV_SE170001').upload(big)).status).toBe(400);
    const huge = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(7 * 1024 * 1024)]);
    expect((await as('STUDENT', 'SV_SE170001').upload(huge)).status).toBe(413);
  });

  it('is student-only and keeps a safe file name', async () => {
    expect((await as('ADMIN', 'ADMIN_01').upload(PDF)).status).toBe(403);
    const res = await as('STUDENT', 'SV_SE170001').upload(PDF, '../../etc/"passwd"');
    expect(res.body.data.cvFileName).toBe('passwd.pdf');
  });
});

describe('who can open a CV', () => {
  it('school and companies the student applied to can view; others get 404', async () => {
    const url = (await as('STUDENT', 'SV_SE170001').upload(PDF)).body.data.cvFileUrl as string;
    expect((await as('ADMIN', 'ADMIN_01').get(url)).status).toBe(200);
    expect((await as('COMPANY', 'COMP_FPT').get(url)).status).toBe(200);
    // NV2 company while the NV2 is still WAITING, an unrelated company and another student.
    expect((await as('COMPANY', 'COMP_VNG').get(url)).status).toBe(404);
    expect((await as('COMPANY', 'COMP_VCS').get(url)).status).toBe(404);
    expect((await as('STUDENT', 'SV_SE170005').get(url)).status).toBe(404);
    expect((await as('ADMIN', 'ADMIN_01').get('/api/cv-files/CV_missing')).status).toBe(404);
  });

  it('a submitted snapshot keeps pointing at the CV that was sent, even after a new upload', async () => {
    const first = (await as('STUDENT', 'SV_SE170005').upload(PDF)).body.data.cvFileUrl as string;
    const submit = await request(app)
      .post('/api/applications')
      .set('x-user-role', 'STUDENT')
      .set('x-user-id', 'SV_SE170005')
      .send({ periodId: PERIOD, studentId: 'SV_SE170005', nv1PositionId: 'POS_FPT_FE' });
    expect(submit.status).toBe(201);
    expect(submit.body.data[0].snapshot.cvFileUrl).toBe(first);

    const second = (await as('STUDENT', 'SV_SE170005').upload(PDF, 'CV moi.pdf')).body.data.cvFileUrl;
    expect(second).not.toBe(first);
    expect((await as('COMPANY', 'COMP_FPT').get(first)).status).toBe(200);
  });

  it('can require an uploaded CV before applying', async () => {
    store.configure({ requireUploadedCv: true });
    const apply = () =>
      request(app)
        .post('/api/applications')
        .set('x-user-role', 'STUDENT')
        .set('x-user-id', 'SV_SE170005')
        .send({ periodId: PERIOD, studentId: 'SV_SE170005', nv1PositionId: 'POS_FPT_FE' });
    expect((await apply()).status).toBe(400);
    await as('STUDENT', 'SV_SE170005').upload(PDF);
    expect((await apply()).status).toBe(201);
  });
});
