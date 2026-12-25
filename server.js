const http = require("http");
const { WebSocketServer } = require("ws");

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = 3;

// In-memory rooms only (zero database, zero storage)
// rooms: Map<roomCode, Array<{ id: number, ws: WebSocket, peerId: string }>>
const rooms = new Map();

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("Star Fighter Relay OK");
});

const wss = new WebSocketServer({ server });

function safeSend(ws, obj) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(obj));
  }
}

function broadcastRoom(roomCode, obj, excludeWs = null) {
  const members = rooms.get(roomCode);
  if (!members) return;
  const raw = JSON.stringify(obj);
  for (const m of members) {
    if (m.ws !== excludeWs && m.ws.readyState === 1) {
      m.ws.send(raw);
    }
  }
}

wss.on("connection", (ws) => {
  let currentRoom = null;
  let myId = null;

  ws.on("message", (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch (_) {
      return;
    }

    if (msg.t === "join") {
      const code = String(msg.room || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "");
      if (!code) return;

      let members = rooms.get(code);
      if (!members) {
        members = [];
        rooms.set(code, members);
      }

      if (members.length >= MAX_PLAYERS) {
        safeSend(ws, { t: "full" });
        return;
      }

      const used = new Set(members.map((m) => m.id));
      let assignedId = 1;
      while (used.has(assignedId)) assignedId++;

      currentRoom = code;
      myId = assignedId;
      const entry = { id: assignedId, ws, peerId: msg.peerId || "" };
      members.push(entry);

      safeSend(ws, { t: "joined", id: assignedId, room: code });

      // Notify everyone of current member list
      broadcastRoom(code, {
        t: "members",
        members: members.map((m) => ({ id: m.id, peerId: m.peerId }))
      });
      return;
    }

    if (!currentRoom) return;

    // Relay game messages to others in the same room
    msg.from = myId;
    if (msg.to) {
      const members = rooms.get(currentRoom) || [];
      const target = members.find((m) => m.id === msg.to);
      if (target) safeSend(target.ws, msg);
    } else {
      broadcastRoom(currentRoom, msg, ws);
    }
  });

  ws.on("close", () => {
    if (!currentRoom) return;
    const members = rooms.get(currentRoom);
    if (!members) return;
    const idx = members.findIndex((m) => m.ws === ws);
    if (idx !== -1) members.splice(idx, 1);

    if (members.length === 0) {
      rooms.delete(currentRoom);
    } else {
      broadcastRoom(currentRoom, {
        t: "leave",
        id: myId,
        members: members.map((m) => ({ id: m.id, peerId: m.peerId }))
      });
    }
  });
});

server.listen(PORT, () => {
  console.log(`Star Fighter Relay running on port ${PORT}`);
});
