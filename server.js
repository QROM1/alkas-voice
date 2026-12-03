// Voice relay for "Al-Kas Al-Akheer" online matches.
// Each phone connects to  wss://<this server>/?room=<6-digit code>&id=<player id>
// and every voice packet it sends is passed on to the other phones in the same room.
// No audio is stored or processed here.
const http = require("http");
const { WebSocketServer } = require("ws");

const server = http.createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("ok"); // health check (also wakes the server up)
});

const wss = new WebSocketServer({ server, maxPayload: 8192 });
const rooms = new Map(); // room code -> Set of sockets

wss.on("connection", (ws, req) => {
  const url = new URL(req.url, "http://x");
  const room = url.searchParams.get("room") || "";
  const id = (url.searchParams.get("id") || "").slice(0, 40);
  if (!/^\d{6}$/.test(room)) { ws.close(1008, "bad room"); return; }
  // one line per player: a reconnect replaces the old one
  if (!rooms.has(room)) rooms.set(room, new Set());
  const set = rooms.get(room);
  for (const o of set) if (o.id === id) { set.delete(o); o.terminate(); }
  ws.room = room; ws.id = id; ws.alive = true;
  set.add(ws);
  ws.on("pong", () => { ws.alive = true; });
  ws.on("message", (data, isBinary) => {
    if (!isBinary) return;
    for (const o of set) if (o !== ws && o.readyState === 1) o.send(data, { binary: true });
  });
  ws.on("close", () => {
    set.delete(ws);
    if (set.size === 0) rooms.delete(room);
  });
});

// drop dead connections
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
}, 20000);

server.listen(process.env.PORT || 10000, () => console.log("voice relay up"));
