import request from 'supertest';
import app from '../src/app.js';

describe('CampusNest Auth & Input Security', () => {
  it('rejects unauthenticated requests to /api/auth/me with 401', async () => {
    const res = await request(app).get('/api/auth/me');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('rejects unauthenticated requests to /api/assignments with 401', async () => {
    const res = await request(app).get('/api/assignments');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('rejects NoSQL operator payloads ($ne) on /api/auth/login with 400', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({
        email: { $ne: '' },
        password: 'Password123!',
      });

    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({
      success: false,
    });
  });
});