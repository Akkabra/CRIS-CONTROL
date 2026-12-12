import type { Server as HttpServer } from 'http';
import type { WebSocket } from 'ws';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { familyMembers, profiles } from '../db/schema.ts';

interface FamilySocket extends WebSocket {
  familyGroupId?: number;
  profileId?: number;
  isAlive?: boolean;
}

const familyRooms = new Map<number, Set<FamilySocket>>();

function joinRoom(ws: FamilySocket, familyGroupId: number) {
  leaveRoom(ws);
  ws.familyGroupId = familyGroupId;
  let room = familyRooms.get(familyGroupId);
  if (!room) {
    room = new Set();
    familyRooms.set(familyGroupId, room);
  }
  room.add(ws);
}

function leaveRoom(ws: FamilySocket) {
  if (ws.familyGroupId !== undefined) {
    const room = familyRooms.get(ws.familyGroupId);
    if (room) {
      room.delete(ws);
      if (room.size === 0) {
        familyRooms.delete(ws.familyGroupId);
      }
    }
    ws.familyGroupId = undefined;
  }
}

export function broadcastToFamily(
  familyGroupId: number,
  event: string,
  payload: Record<string, unknown> = {},
) {
  const room = familyRooms.get(familyGroupId);
  if (!room) return;
  const message = JSON.stringify({ event, payload, timestamp: Date.now() });
  for (const client of room) {
    if (client.readyState === 1) {
      client.send(message);
    }
  }
}

export async function attachWebSocketServer(server: HttpServer) {
  const { WebSocketServer } = await import('ws');
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname !== '/ws') return;
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws as FamilySocket, req);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: FamilySocket) => {
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as { type?: string; token?: string };
        if (msg.type === 'auth' && typeof msg.token === 'string' && msg.token.trim()) {
          const decoded = await adminAuth.verifyIdToken(msg.token.trim());
          const [profile] = await db
            .select()
            .from(profiles)
            .where(eq(profiles.uid, decoded.uid))
            .limit(1);

          if (!profile) {
            ws.send(JSON.stringify({ event: 'auth:error', payload: { message: 'Perfil no encontrado' } }));
            return;
          }

          ws.profileId = profile.id;
          const [membership] = await db
            .select()
            .from(familyMembers)
            .where(eq(familyMembers.userId, profile.id))
            .limit(1);

          if (membership) {
            joinRoom(ws, membership.familyGroupId);
            ws.send(
              JSON.stringify({
                event: 'auth:ready',
                payload: { familyGroupId: membership.familyGroupId, profileId: profile.id },
              }),
            );
          } else {
            ws.send(JSON.stringify({ event: 'auth:no_family', payload: {} }));
          }
        }
      } catch (err) {
        console.error('WebSocket message error:', err);
      }
    });

    ws.on('close', () => {
      leaveRoom(ws);
    });

    ws.on('error', () => {
      leaveRoom(ws);
    });
  });

  const interval = setInterval(() => {
    for (const client of wss.clients) {
      const sock = client as FamilySocket;
      if (sock.isAlive === false) {
        leaveRoom(sock);
        sock.terminate();
        continue;
      }
      sock.isAlive = false;
      sock.ping();
    }
  }, 30000);

  wss.on('close', () => {
    clearInterval(interval);
  });

  return wss;
}
