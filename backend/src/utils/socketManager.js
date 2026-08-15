/**
 * socketManager.js — wires Socket.io for two purposes:
 *   1. Project "rooms" — clients join `project:<id>` and receive live
 *      task/comment events so multiple people see the board update instantly.
 *   2. Direct per-user notifications — clients also join `user:<id>` so we
 *      can push a notification the moment they're assigned a task, even if
 *      they aren't currently viewing that project's board.
 *
 * Auth: the client sends its JWT in the Socket.io handshake auth payload;
 * we verify it once at connection time and trust req.user for that socket.
 */
const { verifyToken } = require('../utils/authUtils');

let io = null;

function initSocket(server) {
  const { Server } = require('socket.io');
  io = new Server(server, {
    cors: { origin: '*' },
  });

  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(); // allow anonymous connections (read-only rooms)
      socket.user = verifyToken(token);
      return next();
    } catch (err) {
      return next(); // invalid token -> treat as anonymous rather than hard-fail
    }
  });

  io.on('connection', (socket) => {
    if (socket.user) {
      socket.join(`user:${socket.user.id}`);
    }

    socket.on('project:join', (projectId) => {
      socket.join(`project:${projectId}`);
    });

    socket.on('project:leave', (projectId) => {
      socket.leave(`project:${projectId}`);
    });
  });

  return io;
}

function emitToProject(projectId, event, payload) {
  if (io) io.to(`project:${projectId}`).emit(event, payload);
}

function emitToUser(userId, event, payload) {
  if (io) io.to(`user:${userId}`).emit(event, payload);
}

module.exports = { initSocket, emitToProject, emitToUser };
