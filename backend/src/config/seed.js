/**
 * seed.js — seeds a demo owner + a sample project with a few tasks so the
 * board isn't empty on first run.
 */
const bcrypt = require('bcryptjs');
const db = require('../utils/jsonDb');

function seed() {
  try {
    const demoHash = bcrypt.hashSync('demo1234', 10);

    const users = db.seedIfEmpty('users', [
      { name: 'Priya Shah', email: 'priya@example.com', passwordHash: demoHash },
      { name: 'Marcus Lee', email: 'marcus@example.com', passwordHash: demoHash },
      { name: 'Sophia Chen', email: 'sophia@example.com', passwordHash: demoHash },
      { name: 'Alex Rivera', email: 'alex@example.com', passwordHash: demoHash },
    ]);

    const projects = db.seedIfEmpty('projects', [
      {
        name: 'TaskBoard SaaS Platform v2',
        description: 'Next-gen collaborative project management platform with real-time websocket sync & analytics.',
        ownerId: users[0].id,
        memberIds: [users[0].id, users[1].id, users[2].id, users[3].id],
      },
      {
        name: 'Mobile App for iOS & Android',
        description: 'Native mobile dashboard experience with offline persistence and push notifications.',
        ownerId: users[1].id,
        memberIds: [users[0].id, users[1].id, users[2].id],
      },
    ]);

    const tasks = db.seedIfEmpty('tasks', [
      {
        projectId: projects[0].id,
        title: 'Design UI Component System & Dark Theme',
        description: 'Create high-contrast glassmorphism cards, glowing badges, and custom modal components.',
        status: 'done',
        priority: 'high',
        dueDate: '2026-08-20',
        tags: ['Design', 'UI/UX'],
        assigneeId: users[2].id,
        createdBy: users[0].id,
      },
      {
        projectId: projects[0].id,
        title: 'Architect Socket.io Event Bus',
        description: 'Set up bi-directional live task updates, room joins, and user notification listeners.',
        status: 'done',
        priority: 'urgent',
        dueDate: '2026-08-18',
        tags: ['Backend', 'Sockets'],
        assigneeId: users[1].id,
        createdBy: users[0].id,
      },
      {
        projectId: projects[0].id,
        title: 'Interactive Kanban Drag-and-Drop',
        description: 'Implement drag-over states, smooth visual card movement, and instant server state persistence.',
        status: 'in-progress',
        priority: 'urgent',
        dueDate: '2026-08-25',
        tags: ['Frontend', 'UX'],
        assigneeId: users[0].id,
        createdBy: users[0].id,
      },
      {
        projectId: projects[0].id,
        title: 'Automated Test Suite & Security Audit',
        description: 'Write Jest integration tests for auth token validation, board CRUD, and edge error cases.',
        status: 'in-progress',
        priority: 'high',
        dueDate: '2026-08-28',
        tags: ['QA', 'Security'],
        assigneeId: users[3].id,
        createdBy: users[0].id,
      },
      {
        projectId: projects[0].id,
        title: 'AI Smart Task Prioritization',
        description: 'Integrate LLM API to auto-classify task complexity and suggest optimal assignees.',
        status: 'todo',
        priority: 'medium',
        dueDate: '2026-09-05',
        tags: ['AI', 'Feature'],
        assigneeId: users[1].id,
        createdBy: users[0].id,
      },
      {
        projectId: projects[1].id,
        title: 'Setup React Native Navigation Skeleton',
        description: 'Implement bottom tabs and stack navigation for mobile viewports.',
        status: 'done',
        priority: 'high',
        dueDate: '2026-08-15',
        tags: ['Mobile'],
        assigneeId: users[1].id,
        createdBy: users[1].id,
      },
    ]);

    db.seedIfEmpty('comments', [
      {
        taskId: tasks[0].id,
        authorId: users[0].id,
        content: 'The color scheme looks fantastic! Verified contrast ratios comply with WCAG AAA.',
      },
      {
        taskId: tasks[2].id,
        authorId: users[1].id,
        content: 'Drag animations feel buttery smooth. Tested across Chrome and Firefox.',
      },
    ]);

    db.seedIfEmpty('notifications', [
      {
        userId: users[0].id,
        message: 'Welcome to TaskBoard v2! You are assigned to "Interactive Kanban Drag-and-Drop".',
        projectId: projects[0].id,
        taskId: tasks[2].id,
        read: false,
        createdAt: new Date().toISOString(),
      },
    ]);
  } catch (e) {
    console.error('Seed error:', e.message);
  }
}

module.exports = seed;
