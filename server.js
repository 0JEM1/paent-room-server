const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 8080;
const wss = new WebSocketServer({ port: PORT });

// Map<roomCode, Set<WebSocket>>
const rooms = new Map();

function joinRoom(ws, code, playerName, preset) {
  const cleanCode = String(code || '').trim().toUpperCase().slice(0, 4);
  if (!cleanCode) return;

  if (ws.roomCode && rooms.has(ws.roomCode)) {
    rooms.get(ws.roomCode).delete(ws);
  }

  ws.roomCode = cleanCode;
  ws.playerName = playerName || 'Player';

  if (!rooms.has(cleanCode)) {
    rooms.set(cleanCode, new Set());
  }
  rooms.get(cleanCode).add(ws);

  const peers = Array.from(rooms.get(cleanCode)).map((client) => client.playerName);
  broadcastToRoom(cleanCode, {
    type: 'room_state',
    code: cleanCode,
    playerName: ws.playerName,
    preset: preset || '2v2',
    payload: { peers, count: peers.length }
  });
}

function broadcastToRoom(code, message, sender = null) {
  const members = rooms.get(code);
  if (!members) return;
  const raw = JSON.stringify(message);

  for (const client of members) {
    if (client !== sender && client.readyState === 1) {
      client.send(raw);
    }
  }
}

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(String(data));
    } catch {
      return;
    }

    if (msg.type === 'create_room' || msg.type === 'join_room') {
      joinRoom(ws, msg.code, msg.playerName, msg.preset);
      return;
    }

    if (ws.roomCode && (msg.type === 'room_state' || msg.type === 'turn_action')) {
      broadcastToRoom(ws.roomCode, msg, ws);
    }
  });

  ws.on('close', () => {
    if (ws.roomCode && rooms.has(ws.roomCode)) {
      const members = rooms.get(ws.roomCode);
      members.delete(ws);
      const peers = Array.from(members).map((client) => client.playerName);
      broadcastToRoom(ws.roomCode, {
        type: 'room_state',
        code: ws.roomCode,
        playerName: ws.playerName || 'Player',
        payload: { peers, count: peers.length }
      });
      if (members.size === 0) {
        rooms.delete(ws.roomCode);
      }
    }
  });
});

console.log(`Paent room relay listening on port ${PORT}`);
