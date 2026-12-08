import request from 'supertest';
import app from '../src/app.js';

describe('CampusNest Attachment & Duplicate Guard Security', () => {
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
});
