import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const port = Number(process.env.PORT || 4182);
const host = process.env.HOST || "0.0.0.0";
const root = path.dirname(fileURLToPath(import.meta.url));
const lobbies = new Map();

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

const cards = [
  ["schell-ass", "Schell", "Ass", "S", 90],
  ["schell-koenig", "Schell", "Koenig", "S", 80],
  ["schell-ober", "Schell", "Ober", "S", 70],
  ["schell-unter", "Schell", "Unter", "S", 60],
  ["schell-zehn", "Schell", "Zehn", "S", 50],
  ["schell-neun", "Schell", "Neun", "S", 40],
  ["schell-acht", "Schell", "Acht", "S", 30],
  ["schell-sieben", "Schell", "Sieben", "S", 20],
  ["schell-sechs", "Schell", "Sechs", "S", 10],
  ["herz-ass", "Herz", "Ass", "H", 90],
  ["herz-koenig", "Herz", "Koenig", "H", 80],
  ["herz-ober", "Herz", "Ober", "H", 70],
  ["herz-unter", "Herz", "Unter", "H", 60],
  ["herz-zehn", "Herz", "Zehn", "H", 50],
  ["herz-neun", "Herz", "Neun", "H", 40],
  ["herz-acht", "Herz", "Acht", "H", 30],
  ["herz-sieben", "Herz", "Sieben", "H", 20],
  ["laub-ass", "Laub", "Ass", "L", 90],
  ["laub-koenig", "Laub", "Koenig", "L", 80],
  ["laub-ober", "Laub", "Ober", "L", 70],
  ["laub-unter", "Laub", "Unter", "L", 60],
  ["laub-zehn", "Laub", "Zehn", "L", 50],
  ["laub-neun", "Laub", "Neun", "L", 40],
  ["laub-acht", "Laub", "Acht", "L", 30],
  ["laub-sieben", "Laub", "Sieben", "L", 20],
  ["eichel-ass", "Eichel", "Ass", "E", 90],
  ["eichel-koenig", "Eichel", "Koenig", "E", 80],
  ["eichel-ober", "Eichel", "Ober", "E", 70],
  ["eichel-unter", "Eichel", "Unter", "E", 60],
  ["eichel-zehn", "Eichel", "Zehn", "E", 50],
  ["eichel-neun", "Eichel", "Neun", "E", 40],
  ["eichel-acht", "Eichel", "Acht", "E", 30],
  ["eichel-sieben", "Eichel", "Sieben", "E", 20],
  ["weli", "Weli", "Weli", "W", 100],
].map(([id, suit, rank, symbol, power]) => ({ id, suit, rank, symbol, power }));

function makeId(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
}

function shuffle(deck) {
  const copy = [...deck];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function teamForSeat(seat) {
  return seat % 2;
}

function sanitizeText(value, fallback, maxLength = 32) {
  const cleaned = String(value || "").trim().replace(/[<>]/g, "").slice(0, maxLength);
  return cleaned || fallback;
}

function cardName(card) {
  return card.suit === "Weli" ? "Weli" : `${card.suit} ${card.rank}`;
}

function createPlayer(input, seat) {
  return {
    id: makeId("p"),
    name: sanitizeText(input.name, `Gast ${seat + 1}`, 24),
    type: input.entryMode === "account" ? "Registrierter User" : "Gast",
    seat,
    team: teamForSeat(seat),
    hand: [],
    tricks: 0,
    connectedAt: Date.now(),
  };
}

function addMessage(lobby, author, text) {
  lobby.messages.push({
    id: makeId("m"),
    author,
    text: sanitizeText(text, "", 180),
    at: Date.now(),
  });
  lobby.messages = lobby.messages.slice(-80);
}

function makeLobby(input) {
  const maxPlayers = Number(input.maxPlayers) === 4 ? 4 : 2;
  const targetPoints = [11, 15, 18].includes(Number(input.targetPoints)) ? Number(input.targetPoints) : 15;
  const weliGuterCard = input.weliGuterCard === "weli" ? "weli" : "schell-sieben";
  const lobby = {
    id: makeId("l"),
    name: sanitizeText(input.lobbyName, "Watten Lobby", 32),
    hostId: "",
    maxPlayers,
    rules: {
      mode: input.gameMode === "blind" ? "blind" : "normal",
      targetPoints,
      weliRule: input.weliRule === "schell6" ? "schell6" : "trumpf",
      weliGuter: Boolean(input.weliGuter),
      weliGuterCard,
    },
    players: [],
    status: "waiting",
    deck: [],
    trump: null,
    schlag: null,
    turnSeat: 0,
    dealerSeat: 0,
    bid: 2,
    scores: [0, 0],
    tricks: [0, 0],
    played: [],
    lastEvent: "Wartet auf Spieler.",
    messages: [],
    createdAt: Date.now(),
  };
  const hostPlayer = createPlayer(input, 0);
  lobby.hostId = hostPlayer.id;
  lobby.players.push(hostPlayer);
  addMessage(lobby, "System", `${hostPlayer.name} hat die Lobby erstellt.`);
  return { lobby, player: hostPlayer };
}

function dealRound(lobby) {
  const deck = shuffle(cards);
  lobby.deck = deck;
  lobby.players.forEach((player, index) => {
    player.hand = deck.slice(index * 5, index * 5 + 5);
    player.tricks = 0;
  });
  lobby.tricks = [0, 0];
  lobby.played = [];
  lobby.bid = 2;
  lobby.trump = deck[lobby.players.length * 5] || deck[0];
  lobby.schlag = deck[lobby.players.length * 5 + 1] || deck[1];
  lobby.turnSeat = lobby.dealerSeat % lobby.players.length;
  lobby.status = "playing";
  lobby.lastEvent = "Neue Runde wurde ausgeteilt.";
  addMessage(lobby, "System", lobby.lastEvent);
}

function maybeAutoStart(lobby) {
  if (lobby.status === "waiting" && lobby.players.length === lobby.maxPlayers) {
    dealRound(lobby);
  }
}

function joinLobby(lobby, input) {
  if (lobby.players.length >= lobby.maxPlayers) {
    throw new Error("Die Lobby ist voll.");
  }
  const player = createPlayer(input, lobby.players.length);
  lobby.players.push(player);
  addMessage(lobby, "System", `${player.name} ist beigetreten.`);
  maybeAutoStart(lobby);
  return player;
}

function scoreCard(lobby, card) {
  let score = card.power;
  const trumpSuit = lobby.rules.weliRule === "trumpf" ? lobby.trump?.suit : "Schell";
  if (card.suit === trumpSuit) score += 200;
  if (card.suit === "Weli" && lobby.rules.weliRule === "trumpf") score += 400;
  if (card.id === "schell-sechs" && lobby.rules.weliRule === "schell6") score += 390;
  if (card.id === lobby.rules.weliGuterCard && lobby.rules.weliGuter) score += 450;
  return score;
}

function finishTrick(lobby) {
  const ranked = lobby.played
    .map((play) => ({ ...play, score: scoreCard(lobby, play.card) }))
    .sort((a, b) => b.score - a.score);
  const winner = lobby.players.find((player) => player.id === ranked[0].playerId);
  if (!winner) return;
  lobby.tricks[winner.team] += 1;
  winner.tricks += 1;
  lobby.turnSeat = winner.seat;
  lobby.played = [];
  lobby.lastEvent = `${winner.name} hat den Stich gemacht.`;
  addMessage(lobby, "System", lobby.lastEvent);

  const handCardsLeft = lobby.players.reduce((sum, player) => sum + player.hand.length, 0);
  const winningTeam = lobby.tricks.findIndex((tricks) => tricks >= 3);
  if (winningTeam >= 0 || handCardsLeft === 0) {
    const team = winningTeam >= 0 ? winningTeam : lobby.tricks[0] >= lobby.tricks[1] ? 0 : 1;
    lobby.scores[team] += lobby.bid;
    lobby.status = lobby.scores[team] >= lobby.rules.targetPoints ? "finished" : "between-rounds";
    lobby.lastEvent =
      lobby.status === "finished"
        ? `Team ${team + 1} gewinnt das Spiel.`
        : `Team ${team + 1} gewinnt die Runde.`;
    addMessage(lobby, "System", lobby.lastEvent);
  }
}

function playCard(lobby, playerId, cardId) {
  if (lobby.status !== "playing") throw new Error("Die Runde laeuft noch nicht.");
  const player = lobby.players.find((entry) => entry.id === playerId);
  if (!player) throw new Error("Spieler nicht gefunden.");
  if (lobby.turnSeat !== player.seat) throw new Error("Du bist nicht am Zug.");
  if (lobby.played.some((play) => play.playerId === player.id)) throw new Error("Du hast in diesem Stich schon gespielt.");
  const cardIndex = player.hand.findIndex((card) => card.id === cardId);
  if (cardIndex < 0) throw new Error("Diese Karte hast du nicht.");
  const [card] = player.hand.splice(cardIndex, 1);
  lobby.played.push({ playerId: player.id, playerName: player.name, seat: player.seat, card });
  lobby.lastEvent = `${player.name} spielt ${cardName(card)}.`;
  addMessage(lobby, "System", lobby.lastEvent);

  if (lobby.played.length >= lobby.players.length) {
    finishTrick(lobby);
  } else {
    lobby.turnSeat = (player.seat + 1) % lobby.players.length;
  }
}

function raiseBid(lobby, playerId) {
  const player = lobby.players.find((entry) => entry.id === playerId);
  if (!player) throw new Error("Spieler nicht gefunden.");
  if (lobby.status !== "playing") throw new Error("Es wird gerade nicht gespielt.");
  lobby.bid = Math.min(5, lobby.bid + 1);
  lobby.lastEvent = `${player.name} bietet ${lobby.bid}.`;
  addMessage(lobby, "System", lobby.lastEvent);
}

function fold(lobby, playerId) {
  const player = lobby.players.find((entry) => entry.id === playerId);
  if (!player) throw new Error("Spieler nicht gefunden.");
  const otherTeam = player.team === 0 ? 1 : 0;
  lobby.scores[otherTeam] += lobby.bid;
  lobby.status = lobby.scores[otherTeam] >= lobby.rules.targetPoints ? "finished" : "between-rounds";
  lobby.lastEvent = `${player.name} gibt auf. Team ${otherTeam + 1} bekommt ${lobby.bid} Punkte.`;
  addMessage(lobby, "System", lobby.lastEvent);
}

function publicLobby(lobby) {
  return {
    id: lobby.id,
    name: lobby.name,
    players: lobby.players.length,
    maxPlayers: lobby.maxPlayers,
    status: lobby.status,
    rules: lobby.rules,
  };
}

function playerView(lobby, playerId) {
  const player = lobby.players.find((entry) => entry.id === playerId);
  return {
    id: lobby.id,
    name: lobby.name,
    maxPlayers: lobby.maxPlayers,
    hostId: lobby.hostId,
    status: lobby.status,
    rules: lobby.rules,
    players: lobby.players.map((entry) => ({
      id: entry.id,
      name: entry.name,
      type: entry.type,
      seat: entry.seat,
      team: entry.team,
      tricks: entry.tricks,
      handCount: entry.hand.length,
    })),
    me: player
      ? {
          id: player.id,
          name: player.name,
          type: player.type,
          seat: player.seat,
          team: player.team,
          hand: player.hand,
        }
      : null,
    trump: lobby.rules.mode === "blind" ? null : lobby.trump,
    schlag: lobby.rules.mode === "blind" ? null : lobby.schlag,
    turnSeat: lobby.turnSeat,
    dealerSeat: lobby.dealerSeat,
    bid: lobby.bid,
    scores: lobby.scores,
    tricks: lobby.tricks,
    played: lobby.played,
    lastEvent: lobby.lastEvent,
    messages: lobby.messages,
  };
}

async function readJson(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function getLobbyOrThrow(id) {
  const lobby = lobbies.get(id);
  if (!lobby) throw new Error("Lobby nicht gefunden.");
  return lobby;
}

async function handleApi(request, response, url) {
  try {
    if (request.method === "GET" && url.pathname === "/api/lobbies") {
      sendJson(response, 200, { lobbies: [...lobbies.values()].map(publicLobby) });
      return;
    }

    if (request.method === "POST" && url.pathname === "/api/lobbies") {
      const body = await readJson(request);
      const { lobby, player } = makeLobby(body);
      lobbies.set(lobby.id, lobby);
      sendJson(response, 201, { lobby: playerView(lobby, player.id), playerId: player.id });
      return;
    }

    const joinMatch = url.pathname.match(/^\/api\/lobbies\/([^/]+)\/join$/);
    if (request.method === "POST" && joinMatch) {
      const lobby = getLobbyOrThrow(joinMatch[1]);
      const player = joinLobby(lobby, await readJson(request));
      sendJson(response, 200, { lobby: playerView(lobby, player.id), playerId: player.id });
      return;
    }

    const stateMatch = url.pathname.match(/^\/api\/lobbies\/([^/]+)$/);
    if (request.method === "GET" && stateMatch) {
      const lobby = getLobbyOrThrow(stateMatch[1]);
      sendJson(response, 200, { lobby: playerView(lobby, url.searchParams.get("playerId")) });
      return;
    }

    const actionMatch = url.pathname.match(/^\/api\/lobbies\/([^/]+)\/(play|bid|fold|round|chat)$/);
    if (request.method === "POST" && actionMatch) {
      const lobby = getLobbyOrThrow(actionMatch[1]);
      const body = await readJson(request);
      if (actionMatch[2] === "play") playCard(lobby, body.playerId, body.cardId);
      if (actionMatch[2] === "bid") raiseBid(lobby, body.playerId);
      if (actionMatch[2] === "fold") fold(lobby, body.playerId);
      if (actionMatch[2] === "round") dealRound(lobby);
      if (actionMatch[2] === "chat") {
        const player = lobby.players.find((entry) => entry.id === body.playerId);
        addMessage(lobby, player?.name || "Gast", body.text);
      }
      sendJson(response, 200, { lobby: playerView(lobby, body.playerId) });
      return;
    }

    sendJson(response, 404, { error: "Nicht gefunden." });
  } catch (error) {
    sendJson(response, 400, { error: error.message || "Fehler." });
  }
}

async function handleStatic(request, response, url) {
  const requestPath = url.pathname === "/" ? "/index.html" : url.pathname;
  const cleanPath = path.normalize(decodeURIComponent(requestPath)).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(root, cleanPath);

  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": contentTypes[path.extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
    });
    response.end(content);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  if (url.pathname.startsWith("/api/")) {
    await handleApi(request, response, url);
    return;
  }
  await handleStatic(request, response, url);
});

server.listen(port, host, () => {
  const addresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((entry) => entry && entry.family === "IPv4" && !entry.internal)
    .map((entry) => `http://${entry.address}:${port}/`);
  console.log(`wotten app running at http://127.0.0.1:${port}/`);
  addresses.forEach((address) => console.log(`LAN: ${address}`));
});
