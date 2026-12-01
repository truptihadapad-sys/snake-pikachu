import Peer from "peerjs";
import type { Direction, MultiGameState } from "../types/game";

export type MultiplayerMessage =
  | { readonly type: "welcome"; readonly playerId: string; readonly roomId: string }
  | { readonly type: "state"; readonly state: MultiGameState }
  | { readonly type: "input"; readonly playerId: string; readonly direction: Direction };

export interface DataConnectionLike {
  readonly open?: boolean;
  send(data: unknown): void;
  close(): void;
  on(event: "open", cb: () => void): void;
  on(event: "data", cb: (data: unknown) => void): void;
  on(event: "close", cb: () => void): void;
  on(event: "error", cb: (err: Error) => void): void;
}

export interface PeerLike {
  on(event: "open", cb: (id: string) => void): void;
  on(event: "connection", cb: (conn: DataConnectionLike) => void): void;
  on(event: "error", cb: (err: Error) => void): void;
  connect(peerId: string): DataConnectionLike;
  destroy(): void;
}

export type PeerFactory = (id?: string) => PeerLike;

export interface HostCallbacks {
  onRoomReady: (roomId: string) => void;
  onGuestJoin: (playerId: string) => void;
  onGuestLeave: (playerId: string) => void;
  onGuestInput: (playerId: string, direction: Direction) => void;
  onError?: (err: Error) => void;
}

export interface GuestCallbacks {
  onConnected: (assignedPlayerId: string, roomId: string) => void;
  onState: (state: MultiGameState) => void;
  onDisconnected: () => void;
  onError?: (err: Error) => void;
}

const ROOM_PREFIX = "pikachuuu-";

function generateShortCode(): string {
  return Math.random().toString(36).slice(2, 7).toUpperCase();
}

function defaultPeerFactory(id?: string): PeerLike {
  return (id ? new Peer(id) : new Peer()) as unknown as PeerLike;
}

/**
 * Zero-backend WebRTC DataChannel multiplayer service powered by PeerJS.
 */
export class MultiplayerService {
  private readonly createPeer: PeerFactory;
  private peer: PeerLike | null = null;
  private hostConnections = new Map<string, DataConnectionLike>();
  private guestConnection: DataConnectionLike | null = null;
  private assignedPlayerId: string | null = null;
  private nextGuestIndex = 1;

  constructor(createPeer: PeerFactory = defaultPeerFactory) {
    this.createPeer = createPeer;
  }

  public hostRoom(callbacks: HostCallbacks, customCode?: string): string {
    this.destroy();
    const roomCode = (customCode ?? generateShortCode()).toUpperCase();
    const peerId = `${ROOM_PREFIX}${roomCode}`;
    const peer = this.createPeer(peerId);
    this.peer = peer;
    this.assignedPlayerId = "p1";

    peer.on("open", () => {
      callbacks.onRoomReady(roomCode);
    });

    peer.on("connection", (conn) => {
      const guestId = `p${++this.nextGuestIndex}`;
      this.hostConnections.set(guestId, conn);

      conn.on("open", () => {
        conn.send({
          type: "welcome",
          playerId: guestId,
          roomId: roomCode,
        } satisfies MultiplayerMessage);
        callbacks.onGuestJoin(guestId);
      });

      conn.on("data", (raw) => {
        const msg = raw as Partial<MultiplayerMessage>;
        if (msg?.type === "input" && msg.direction) {
          callbacks.onGuestInput(guestId, msg.direction);
        }
      });

      conn.on("close", () => {
        this.hostConnections.delete(guestId);
        callbacks.onGuestLeave(guestId);
      });

      conn.on("error", (err) => {
        callbacks.onError?.(err);
      });
    });

    peer.on("error", (err) => {
      callbacks.onError?.(err);
    });

    return roomCode;
  }

  public joinRoom(roomCode: string, callbacks: GuestCallbacks): void {
    this.destroy();
    const normalizedCode = roomCode.trim().toUpperCase();
    const hostPeerId = `${ROOM_PREFIX}${normalizedCode}`;
    const peer = this.createPeer();
    this.peer = peer;

    peer.on("open", () => {
      const conn = peer.connect(hostPeerId);
      this.guestConnection = conn;

      conn.on("data", (raw) => {
        const msg = raw as Partial<MultiplayerMessage>;
        if (msg?.type === "welcome" && msg.playerId && msg.roomId) {
          this.assignedPlayerId = msg.playerId;
          callbacks.onConnected(msg.playerId, msg.roomId);
        } else if (msg?.type === "state" && msg.state) {
          callbacks.onState(msg.state);
        }
      });

      conn.on("close", () => {
        this.guestConnection = null;
        callbacks.onDisconnected();
      });

      conn.on("error", (err) => {
        callbacks.onError?.(err);
      });
    });

    peer.on("error", (err) => {
      callbacks.onError?.(err);
    });
  }

  public broadcastState(state: MultiGameState): void {
    const payload: MultiplayerMessage = { type: "state", state };
    for (const conn of this.hostConnections.values()) {
      conn.send(payload);
    }
  }

  public sendInput(direction: Direction): void {
    if (!this.guestConnection || !this.assignedPlayerId) {
      return;
    }
    const payload: MultiplayerMessage = {
      type: "input",
      playerId: this.assignedPlayerId,
      direction,
    };
    this.guestConnection.send(payload);
  }

  public getGuestIds(): string[] {
    return Array.from(this.hostConnections.keys());
  }

  public destroy(): void {
    for (const conn of this.hostConnections.values()) {
      conn.close();
    }
    this.hostConnections.clear();
    this.guestConnection?.close();
    this.guestConnection = null;
    this.peer?.destroy();
    this.peer = null;
    this.assignedPlayerId = null;
    this.nextGuestIndex = 1;
  }
}
