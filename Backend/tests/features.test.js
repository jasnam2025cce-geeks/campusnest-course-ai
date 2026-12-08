import request from 'supertest';
import app from '../src/app.js';
import { getAllowedOrigins, createCorsOptions } from '../src/utils/corsConfig.js';

describe('CampusNest Attachment, Member Invite & CORS Security', () => {
  it('rejects unauthenticated DELETE /api/assignments/:id/attachments/:attachmentId with 401', async () => {
    const res = await request(app).delete(
      '/api/assignments/507f1f77bcf86cd799439011/attachments/507f1f77bcf86cd799439012'
    );

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('rejects unauthenticated POST /api/ai/summarize with 401', async () => {
    const res = await request(app)
      .post('/api/ai/summarize')
      .send({ assignmentId: '507f1f77bcf86cd799439011' });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('rejects unauthenticated POST /api/ai/ask with 401', async () => {
    const res = await request(app)
      .post('/api/ai/ask')
      .send({ question: 'What are the deliverables?' });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('rejects unauthenticated POST /api/admin/members with 401', async () => {
    const res = await request(app).post('/api/admin/members').send({
      name: 'New Student',
      email: 'new@campusnest.edu',
      password: 'Password123!',
      role: 'member',
    });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('rejects unauthenticated GET /api/assignments?mine=true with 401', async () => {
    const res = await request(app).get('/api/assignments?mine=true');

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it('parses comma-separated CLIENT_ORIGINS and rejects disallowed CORS origins', () => {
    const prevOrigins = process.env.CLIENT_ORIGINS;
    process.env.CLIENT_ORIGINS = 'http://localhost:5173, http://192.168.1.50:5173/';

    try {
      const origins = getAllowedOrigins();
      expect(origins).toEqual(['http://localhost:5173', 'http://192.168.1.50:5173']);

      const corsOpts = createCorsOptions();
      let allowedErr = 'unset';
      let allowedVal = false;
      corsOpts.origin('http://192.168.1.50:5173', (err, val) => {
        allowedErr = err;
        allowedVal = val;
      });
      expect(allowedErr).toBeNull();
      expect(allowedVal).toBe(true);

      let blockedErr = null;
      corsOpts.origin('https://evil.example.com', (err) => {
        blockedErr = err;
      });
      expect(blockedErr).toBeTruthy();
      expect(blockedErr.statusCode).toBe(403);
    } finally {
      if (prevOrigins === undefined) {
        delete process.env.CLIENT_ORIGINS;
      } else {
        process.env.CLIENT_ORIGINS = prevOrigins;
      }
    }
  });
});
