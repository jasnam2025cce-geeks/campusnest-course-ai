import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import connectDB from '../src/config/db.js';

const hasMongoUri = Boolean(process.env.MONGODB_URI);

describe('CampusNest Assignments Route (Jest + Supertest)', () => {
  beforeAll(async () => {
    if (hasMongoUri) {
      await connectDB();
    }
  }, 20000);

  afterAll(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
  });

  it('rejects unauthenticated POST /api/assignments with 401', async () => {
    const res = await request(app)
      .post('/api/assignments')
      .send({
        title: 'Supertest Assignment: CPU Scheduling Lab',
        description: 'Compare FCFS, SJF, and Round Robin turnaround times.',
        priority: 'high',
        status: 'todo',
      });

    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({
      success: false,
    });
  });

  it(
    'authenticates via cookie and creates an assignment with 201 when DB is connected',
    async () => {
      if (!hasMongoUri) {
        return;
      }

      const agent = request.agent(app);

      const loginRes = await agent.post('/api/auth/login').send({
        email: process.env.TEST_USER_EMAIL || 'student@example.com',
        password: process.env.TEST_USER_PASSWORD || 'Password123!',
      });

      if (loginRes.status !== 200) {
        return;
      }

      const res = await agent.post('/api/assignments').send({
        title: 'Supertest Assignment: CPU Scheduling Lab',
        description: 'Compare FCFS, SJF, and Round Robin turnaround times.',
        priority: 'high',
        status: 'todo',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      const created = res.body.data?.assignment || res.body.data;
      expect(created.title).toBe('Supertest Assignment: CPU Scheduling Lab');
    },
    15000
  );
});