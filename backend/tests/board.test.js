process.env.NODE_ENV = 'test';
const fs = require('fs');
const path = require('path');
const os = require('os');

let app;
let request;
let ownerToken, ownerUser;
let memberToken, memberUser;
let outsiderToken;
let projectId;
let taskId;

beforeAll(() => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-board-test-'));
  process.env.DATA_DIR_OVERRIDE = tempDir;
  request = require('supertest');
  const createApp = require('../src/app');
  app = createApp();
});

describe('Project board flow', () => {
  it('registers owner, member, and outsider accounts', async () => {
    const owner = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Owner', email: `owner${Date.now()}@example.com`, password: 'password1' });
    const member = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Member', email: `member${Date.now()}@example.com`, password: 'password1' });
    const outsider = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Outsider', email: `outsider${Date.now()}@example.com`, password: 'password1' });

    ownerToken = owner.body.token;
    ownerUser = owner.body.user;
    memberToken = member.body.token;
    memberUser = member.body.user;
    outsiderToken = outsider.body.token;
  });

  it('creates a project as owner', async () => {
    const res = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: 'Test Project', description: 'A project for testing.' });
    expect(res.status).toBe(201);
    expect(res.body.project.owner.id).toBe(ownerUser.id);
    projectId = res.body.project.id;
  });

  it('rejects outsiders from viewing the project', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(res.status).toBe(403);
  });

  it('adds a member by email', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ email: memberUser.email });
    expect(res.status).toBe(200);
    expect(res.body.project.members.some((m) => m.id === memberUser.id)).toBe(true);
  });

  it('rejects non-owners from adding members', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/members`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ email: 'someone@example.com' });
    expect(res.status).toBe(403);
  });

  it('creates a task assigned to the member with priority, tags, and due date', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        title: 'Design the schema',
        description: 'Create DB tables and foreign key constraints',
        priority: 'urgent',
        dueDate: '2026-09-01',
        tags: ['Database', 'Architecture'],
        assigneeId: memberUser.id,
      });
    expect(res.status).toBe(201);
    expect(res.body.task.status).toBe('todo');
    expect(res.body.task.priority).toBe('urgent');
    expect(res.body.task.dueDate).toBe('2026-09-01');
    expect(res.body.task.tags).toEqual(['Database', 'Architecture']);
    expect(res.body.task.assignee.id).toBe(memberUser.id);
    taskId = res.body.task.id;
  });

  it('rejects assigning a task to a non-member', async () => {
    const res = await request(app)
      .post(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Bad assignment', assigneeId: 999999 });
    expect(res.status).toBe(400);
  });

  it('member moves the task to in-progress', async () => {
    const res = await request(app)
      .put(`/api/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ status: 'in-progress' });
    expect(res.status).toBe(200);
    expect(res.body.task.status).toBe('in-progress');
  });

  it('rejects an invalid status value', async () => {
    const res = await request(app)
      .put(`/api/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ status: 'archived' });
    expect(res.status).toBe(400);
  });

  it('member comments on the task', async () => {
    const res = await request(app)
      .post(`/api/tasks/${taskId}/comments`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ content: 'Starting work on this now.' });
    expect(res.status).toBe(201);
  });

  it('lists comments on the task', async () => {
    const res = await request(app).get(`/api/tasks/${taskId}/comments`).set('Authorization', `Bearer ${ownerToken}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBe(1);
  });

  it('the assigned member received a persisted notification', async () => {
    const res = await request(app).get('/api/notifications').set('Authorization', `Bearer ${memberToken}`);
    expect(res.status).toBe(200);
    expect(res.body.count).toBeGreaterThan(0);
  });

  it('outsider cannot access the task board', async () => {
    const res = await request(app)
      .get(`/api/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${outsiderToken}`);
    expect(res.status).toBe(403);
  });

  it('marks the task done and owner deletes it', async () => {
    await request(app)
      .put(`/api/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ status: 'done' });
    const del = await request(app)
      .delete(`/api/projects/${projectId}/tasks/${taskId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(del.status).toBe(204);
  });
});
