process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const os = require('os');

let app;
let request;

beforeAll(() => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-auth-test-'));
  process.env.DATA_DIR_OVERRIDE = tempDir;
  request = require('supertest');
  const createApp = require('../src/app');
  app = createApp();
});

describe('Auth API', () => {
  const user = { name: 'Test Owner', email: `owner${Date.now()}@example.com`, password: 'password1' };

  it('registers a new user', async () => {
    const res = await request(app).post('/api/auth/register').send(user);
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
  });

  it('rejects duplicate email', async () => {
    const res = await request(app).post('/api/auth/register').send(user);
    expect(res.status).toBe(409);
  });

  it('logs in successfully', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    expect(res.status).toBe(200);
  });

  it('rejects wrong password', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: user.email, password: 'nope' });
    expect(res.status).toBe(401);
  });

  it('lists the user directory when authenticated', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: user.password });
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${login.body.token}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThan(0);
  });
});
