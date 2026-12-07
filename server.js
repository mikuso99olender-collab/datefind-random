import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";

const app = express();
const server = createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*"
  }
});

app.use(express.static("public"));

const waitingUsers = new Set();
const partners = new Map();

function matchUsers() {
  const users = [...waitingUsers];

  while (users.length >= 2) {
    const first = users.shift();
    const second = users.shift();

    if (!io.sockets.sockets.has(first)) continue;
    if (!io.sockets.sockets.has(second)) continue;

    waitingUsers.delete(first);
    waitingUsers.delete(second);

    partners.set(first, second);
    partners.set(second, first);

    io.to(first).emit("matched", { initiator: true });
    io.to(second).emit("matched", { initiator: false });
  }
}

function removeUser(userId) {
  waitingUsers.delete(userId);

  const partnerId = partners.get(userId);

  if (partnerId) {
    io.to(partnerId).emit("partner-left");

    partners.delete(userId);
    partners.delete(partnerId);
  }
}

io.on("connection", socket => {
  socket.on("find-partner", () => {
    if (waitingUsers.has(socket.id)) return;
    if (partners.has(socket.id)) return;

    waitingUsers.add(socket.id);
    socket.emit("searching");

    matchUsers();
  });

  socket.on("signal", signal => {
    const partnerId = partners.get(socket.id);

    if (partnerId) {
      io.to(partnerId).emit("signal", signal);
    }
  });

  socket.on("next-person", () => {
    removeUser(socket.id);

    waitingUsers.add(socket.id);
    socket.emit("searching");

    matchUsers();
  });

  socket.on("leave", () => {
    removeUser(socket.id);
  });

  socket.on("disconnect", () => {
    removeUser(socket.id);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`DATEFIND działa na porcie ${PORT}`);
});
