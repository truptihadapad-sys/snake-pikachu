import { describe, expect, it, vi } from "vitest";
import { createMultiGameState } from "../src/engine/snakeEngine";
import {
  MultiplayerService,
  type DataConnectionLike,
  type PeerLike,
} from "../src/services/multiplayer";

function createMockConnection() {
  const handlers = new Map<string, ((...args: never[]) => void)[]>();
  const sent: unknown[] = [];

  function on(event: "open", cb: () => void): void;
  function on(event: "data", cb: (data: unknown) => void): void;
  function on(event: "close", cb: () => void): void;
  function on(event: "error", cb: (err: Error) => void): void;
  function on(event: string, cb: (...args: never[]) => void): void {
    const list = handlers.get(event) ?? [];
    list.push(cb);
    handlers.set(event, list);
  }

  const conn: DataConnectionLike = {
    send: vi.fn((data: unknown) => {
      sent.push(data);
    }),
    close: vi.fn(),
    on,
  };

  return {
    conn,
    sent,
    emit(event: string, ...args: unknown[]) {
      for (const cb of handlers.get(event) ?? []) {
        Reflect.apply(cb, undefined, args);
      }
    },
  };
}

function createMockPeer(outgoingConn?: DataConnectionLike) {
  const handlers = new Map<string, ((...args: never[]) => void)[]>();

  function on(event: "open", cb: (id: string) => void): void;
  function on(event: "connection", cb: (conn: DataConnectionLike) => void): void;
  function on(event: "error", cb: (err: Error) => void): void;
  function on(event: string, cb: (...args: never[]) => void): void {
    const list = handlers.get(event) ?? [];
    list.push(cb);
    handlers.set(event, list);
  }

  const peer: PeerLike = {
    on,
    connect: vi.fn(() => outgoingConn ?? createMockConnection().conn),
    destroy: vi.fn(),
  };

  return {
    peer,
    emit(event: string, ...args: unknown[]) {
      for (const cb of handlers.get(event) ?? []) {
        Reflect.apply(cb, undefined, args);
      }
    },
  };
}

describe("MultiplayerService", () => {
  it("hosts a room, welcomes guests, broadcasts state, and forwards guest inputs", () => {
    const hostMockPeer = createMockPeer();
    const guestConnMock = createMockConnection();
    const service = new MultiplayerService(() => hostMockPeer.peer);

    const onRoomReady = vi.fn();
    const onGuestJoin = vi.fn();
    const onGuestLeave = vi.fn();
    const onGuestInput = vi.fn();

    const code = service.hostRoom(
      { onRoomReady, onGuestJoin, onGuestLeave, onGuestInput },
      "ABC12",
    );
    expect(code).toBe("ABC12");

    hostMockPeer.emit("open", "pikachuuu-ABC12");
    expect(onRoomReady).toHaveBeenCalledWith("ABC12");

    hostMockPeer.emit("connection", guestConnMock.conn);
    guestConnMock.emit("open");
    expect(onGuestJoin).toHaveBeenCalledWith("p2");
    expect(guestConnMock.sent[0]).toEqual({
      type: "welcome",
      playerId: "p2",
      roomId: "ABC12",
    });

    const state = createMultiGameState(undefined, [
      { id: "p1", name: "Host", isBot: false },
      { id: "p2", name: "Guest", isBot: false },
    ]);
    service.broadcastState(state);
    expect(guestConnMock.sent[1]).toEqual({ type: "state", state });

    guestConnMock.emit("data", { type: "input", playerId: "p2", direction: "UP" });
    expect(onGuestInput).toHaveBeenCalledWith("p2", "UP");

    guestConnMock.emit("close");
    expect(onGuestLeave).toHaveBeenCalledWith("p2");
    service.destroy();
  });

  it("joins a room, receives state, and sends directional inputs", () => {
    const connMock = createMockConnection();
    const guestMockPeer = createMockPeer(connMock.conn);
    const service = new MultiplayerService(() => guestMockPeer.peer);

    const onConnected = vi.fn();
    const onState = vi.fn();
    const onDisconnected = vi.fn();

    service.joinRoom("abc12", { onConnected, onState, onDisconnected });
    guestMockPeer.emit("open", "guest-peer");
    expect(guestMockPeer.peer.connect).toHaveBeenCalledWith("pikachuuu-ABC12");

    connMock.emit("data", { type: "welcome", playerId: "p2", roomId: "ABC12" });
    expect(onConnected).toHaveBeenCalledWith("p2", "ABC12");

    service.sendInput("LEFT");
    expect(connMock.sent[0]).toEqual({
      type: "input",
      playerId: "p2",
      direction: "LEFT",
    });

    const state = createMultiGameState(undefined, [
      { id: "p1", name: "Host", isBot: false },
    ]);
    connMock.emit("data", { type: "state", state });
    expect(onState).toHaveBeenCalledWith(state);

    connMock.emit("close");
    expect(onDisconnected).toHaveBeenCalledTimes(1);
    service.destroy();
  });
});
