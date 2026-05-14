const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => Array.from(document.querySelectorAll(selector));

const state = {
  session: {
    name: localStorage.getItem("wotten:name") || "LettnLuis",
    entryMode: localStorage.getItem("wotten:entryMode") || "guest",
  },
  lobbyId: localStorage.getItem("wotten:lobbyId") || "",
  playerId: localStorage.getItem("wotten:playerId") || "",
  lobby: null,
  lobbies: [],
  error: "",
  pollTimer: null,
  sound: true,
  voice: { joined: false, muted: false, stream: null },
};

function api(path, options = {}) {
  return fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  }).then(async (response) => {
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "Serverfehler");
    return payload;
  });
}

function switchView(viewId) {
  $$(".view").forEach((view) => view.classList.toggle("active", view.id === viewId));
  $$(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === viewId);
  });
}

function modeLabel(mode) {
  return mode === "blind" ? "Blindwatten" : "Normales Watten";
}

function weliLabel(rule) {
  return rule === "schell6" ? "Schell 6" : "Weli Trumpf";
}

function cardLabel(card) {
  if (!card) return "-";
  return card.suit === "Weli" ? "Weli" : `${card.suit} ${card.rank}`;
}

function cardShort(card) {
  if (!card) return "";
  if (card.suit === "Weli") return "W";
  const rank = card.rank === "Ass" ? "A" : card.rank.slice(0, 1);
  return `${card.symbol}${rank}`;
}

function saveSession() {
  localStorage.setItem("wotten:name", state.session.name);
  localStorage.setItem("wotten:entryMode", state.session.entryMode);
  if (state.lobbyId) localStorage.setItem("wotten:lobbyId", state.lobbyId);
  if (state.playerId) localStorage.setItem("wotten:playerId", state.playerId);
}

function setLobby(payload) {
  state.lobby = payload.lobby;
  state.lobbyId = payload.lobby.id;
  state.playerId = payload.playerId || state.playerId || payload.lobby.me?.id || "";
  if (payload.lobby.me) {
    state.session.name = payload.lobby.me.name;
    state.session.entryMode = payload.lobby.me.type === "Registrierter User" ? "account" : "guest";
  }
  saveSession();
  switchView("playView");
  render();
  startPolling();
}

async function refreshLobbyList() {
  try {
    const payload = await api("/api/lobbies");
    state.lobbies = payload.lobbies;
    renderLobbyList();
  } catch (error) {
    showError(error.message);
  }
}

async function refreshCurrentLobby() {
  if (!state.lobbyId || !state.playerId) return;
  try {
    const payload = await api(`/api/lobbies/${state.lobbyId}?playerId=${encodeURIComponent(state.playerId)}`);
    state.lobby = payload.lobby;
    render();
  } catch (error) {
    stopPolling();
    showError(error.message);
  }
}

function startPolling() {
  stopPolling();
  state.pollTimer = window.setInterval(refreshCurrentLobby, 900);
}

function stopPolling() {
  if (state.pollTimer) window.clearInterval(state.pollTimer);
  state.pollTimer = null;
}

function showError(message) {
  state.error = message;
  const target = $("#statusMessage");
  if (target) target.textContent = message;
}

function identityPayload() {
  const name = $("#displayName").value.trim() || "Gast";
  const entryMode = document.querySelector("input[name='entryMode']:checked").value;
  state.session = { name, entryMode };
  saveSession();
  return { name, entryMode };
}

function rulesPayload() {
  return {
    ...identityPayload(),
    lobbyName: $("#lobbyName").value.trim() || "Watten Lobby",
    maxPlayers: Number($("#playerCount").value),
    targetPoints: Number($("#targetPoints").value),
    gameMode: $("#gameMode").value,
    weliRule: $("#weliRule").value,
    weliGuter: $("#weliGuter").checked,
    weliGuterCard: $("#weliGuterCard").value,
  };
}

function render() {
  renderSession();
  renderMeta();
  renderSeats();
  renderHand();
  renderScores();
  renderInfo();
  renderChat();
  renderVoice();
  renderLobbyList();
}

function renderSession() {
  const lobby = state.lobby;
  const playerCount = lobby?.players.length || 0;
  $("#sessionName").textContent = `Angemeldet als: ${state.session.name}`;
  $("#onlineStats").textContent = `${state.lobbies.length} Lobbys, ${playerCount} Spieler am Tisch`;
  $("#profileName").textContent = state.session.name;
  $("#profileType").textContent = state.session.entryMode === "account" ? "Registrierter User" : "Gastspieler";
  $("#profileStats").textContent = lobby
    ? `${lobby.name}: Team 1 ${lobby.scores[0]} - Team 2 ${lobby.scores[1]}`
    : "Noch keine aktive Lobby.";
  $("#displayName").value = state.session.name;
  document.querySelector(`input[name='entryMode'][value='${state.session.entryMode}']`).checked = true;
}

function renderMeta() {
  const lobby = state.lobby;
  $("#currentGameLabel").textContent = lobby ? weliLabel(lobby.rules.weliRule).toLowerCase() : "Noch keine Lobby gestartet";
  $("#metaMode").textContent = lobby ? modeLabel(lobby.rules.mode) : "-";
  $("#metaTarget").textContent = lobby ? `${lobby.rules.targetPoints} Punkte` : "-";
  $("#metaPlayers").textContent = lobby ? `${lobby.players.length}/${lobby.maxPlayers}` : "-";
  $("#bidValue").textContent = lobby?.bid || 2;
  $("#trumpCard").innerHTML = lobby?.rules.mode === "blind"
    ? "<span>BLIND</span><strong>?</strong>"
    : `<span>${lobby?.trump?.suit || "WELI"}</span><strong>${cardShort(lobby?.trump) || "VI"}</strong>`;
  $("#turnStatus").textContent = turnText(lobby);
  $("#lastEvent").textContent = lobby?.lastEvent || "Bereit zum Watten";
  $("#newRoundButton").textContent = lobby?.status === "waiting" ? "Spiel starten" : "Neue Runde";
}

function turnText(lobby) {
  if (!lobby) return "Erstelle eine Lobby oder tritt einer bei.";
  if (lobby.status === "waiting") return `Wartet auf Spieler: ${lobby.players.length}/${lobby.maxPlayers}`;
  if (lobby.status === "between-rounds") return "Runde beendet. Neue Runde starten.";
  if (lobby.status === "finished") return "Spiel beendet.";
  const player = lobby.players.find((entry) => entry.seat === lobby.turnSeat);
  return `${player?.name || "Spieler"} ist am Zug`;
}

function renderSeats() {
  const lobby = state.lobby;
  for (let i = 0; i < 4; i += 1) {
    const seat = $(`#seat-${i}`);
    const player = lobby?.players.find((entry) => entry.seat === i);
    if (!player || i >= (lobby?.maxPlayers || 4)) {
      seat.innerHTML = `
        <div class="seat-card">+</div>
        <div class="seat-info"><strong>${i >= (lobby?.maxPlayers || 4) ? "Inaktiv" : "Frei"}</strong><span>Platz ${i + 1}</span><small>-</small></div>
      `;
      continue;
    }
    const played = lobby.played.find((entry) => entry.playerId === player.id)?.card;
    const active = lobby.status === "playing" && lobby.turnSeat === i ? " active-card" : "";
    const isMe = lobby.me?.id === player.id ? " (du)" : "";
    seat.innerHTML = `
      <div class="seat-card${active}">${played ? cardShort(played) : player.handCount}</div>
      <div class="seat-info">
        <strong>${player.name}${isMe}</strong>
        <span>Team ${player.team + 1}</span>
        <small>${player.tricks} Stiche</small>
      </div>
    `;
  }
}

function renderHand() {
  const row = $("#handRow");
  row.innerHTML = "";
  const hand = state.lobby?.me?.hand || [];
  const isMyTurn = state.lobby?.status === "playing" && state.lobby?.turnSeat === state.lobby?.me?.seat;
  hand.forEach((card) => {
    const button = document.createElement("button");
    button.className = "hand-card";
    button.type = "button";
    button.disabled = !isMyTurn;
    button.dataset.cardId = card.id;
    button.innerHTML = `<span>${card.suit}</span><strong>${cardShort(card)}</strong>`;
    row.append(button);
  });
  if (!state.lobby) row.innerHTML = "<p>Erstelle eine Lobby oder tritt einer offenen Runde bei.</p>";
  if (state.lobby && state.lobby.status === "waiting") row.innerHTML = "<p>Wartet, bis die Lobby voll ist. Dann startet die Runde automatisch.</p>";
  if (state.lobby && state.lobby.status === "between-rounds") row.innerHTML = "<p>Runde beendet. Starte die naechste Runde.</p>";
}

function renderScores() {
  const lobby = state.lobby;
  $("#teamOneScore").textContent = lobby?.scores[0] || 0;
  $("#teamTwoScore").textContent = lobby?.scores[1] || 0;
  $("#teamOneTricks").textContent = `${lobby?.tricks[0] || 0} Stiche`;
  $("#teamTwoTricks").textContent = `${lobby?.tricks[1] || 0} Stiche`;
}

function renderInfo() {
  const lobby = state.lobby;
  const items = lobby
    ? [
        `Lobby: ${lobby.name}`,
        `Status: ${statusLabel(lobby.status)}`,
        `Spielart: ${modeLabel(lobby.rules.mode)}`,
        `Zielpunkte: ${lobby.rules.targetPoints}`,
        `Weli-Regel: ${weliLabel(lobby.rules.weliRule)}`,
        `Guter beim Weli: ${lobby.rules.weliGuter ? "ja" : "nein"}`,
        `Guter-Karte: ${guterCardLabel(lobby.rules.weliGuterCard)}`,
        `Angesagt: ${lobby.rules.mode === "blind" ? "verdeckt" : cardLabel(lobby.trump)}`,
        `Gezeigt: ${lobby.rules.mode === "blind" ? "verdeckt" : cardLabel(lobby.schlag)}`,
      ]
    : ["Keine aktive Lobby."];
  $("#infoList").innerHTML = items.map((item) => `<li>${item}</li>`).join("");
}

function statusLabel(status) {
  return {
    waiting: "wartet",
    playing: "laeuft",
    "between-rounds": "zwischen Runden",
    finished: "beendet",
  }[status] || status;
}

function guterCardLabel(cardId) {
  return cardId === "weli" ? "Weli" : "Schell 7";
}

function renderChat() {
  const log = $("#chatLog");
  const messages = state.lobby?.messages || [];
  log.innerHTML = messages
    .map((message) => `<p class="chat-message"><strong>${message.author}</strong> ${message.text}</p>`)
    .join("");
  log.scrollTop = log.scrollHeight;
}

function renderVoice() {
  $("#voiceState").textContent = state.voice.joined
    ? state.voice.muted
      ? "Stumm"
      : "Verbunden"
    : "Getrennt";
  $("#joinVoiceButton").textContent = state.voice.joined ? "Verlassen" : "Beitreten";
  $("#muteVoiceButton").disabled = !state.voice.joined;
  $("#muteVoiceButton").textContent = state.voice.muted ? "Mikro an" : "Stumm";
  const players = state.lobby?.players || [];
  $("#voiceList").innerHTML = players.length
    ? players
        .map((player) => {
          const status = player.id === state.playerId && state.voice.joined ? (state.voice.muted ? "stumm" : "lokal an") : "nicht verbunden";
          return `<div class="voice-pill"><span>${player.name}</span><strong>${status}</strong></div>`;
        })
        .join("")
    : "<div class=\"voice-pill\"><span>Keine Lobby</span><strong>-</strong></div>";
}

function renderLobbyList() {
  const list = $("#lobbyList");
  if (!list) return;
  if (!state.lobbies.length) {
    list.innerHTML = "<p class=\"empty-state\">Keine offene Lobby. Erstelle eine neue.</p>";
    return;
  }
  list.innerHTML = state.lobbies
    .map((lobby) => `
      <article class="lobby-card">
        <div>
          <strong>${lobby.name}</strong>
          <span>${modeLabel(lobby.rules.mode)} - ${lobby.players}/${lobby.maxPlayers} Spieler - Ziel ${lobby.rules.targetPoints} - ${weliLabel(lobby.rules.weliRule)}</span>
        </div>
        <button class="plain-button" type="button" data-join="${lobby.id}" ${lobby.players >= lobby.maxPlayers ? "disabled" : ""}>Beitreten</button>
      </article>
    `)
    .join("");
}

async function createLobby() {
  try {
    const payload = await api("/api/lobbies", {
      method: "POST",
      body: JSON.stringify(rulesPayload()),
    });
    $("#createLobbyDialog").close();
    setLobby(payload);
    await refreshLobbyList();
  } catch (error) {
    showError(error.message);
  }
}

async function joinLobby(lobbyId) {
  try {
    const payload = await api(`/api/lobbies/${lobbyId}/join`, {
      method: "POST",
      body: JSON.stringify(identityPayload()),
    });
    setLobby(payload);
    await refreshLobbyList();
  } catch (error) {
    showError(error.message);
  }
}

async function postAction(action, body = {}) {
  if (!state.lobbyId || !state.playerId) return;
  try {
    const payload = await api(`/api/lobbies/${state.lobbyId}/${action}`, {
      method: "POST",
      body: JSON.stringify({ ...body, playerId: state.playerId }),
    });
    state.lobby = payload.lobby;
    render();
  } catch (error) {
    showError(error.message);
  }
}

function bindEvents() {
  $$(".nav-button").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  $$(".tab").forEach((button) => {
    button.addEventListener("click", () => {
      $$(".tab").forEach((tab) => tab.classList.toggle("active", tab === button));
      $$(".tab-panel").forEach((panel) => panel.classList.toggle("active", panel.id === button.dataset.tab));
    });
  });

  $("#openCreateLobby").addEventListener("click", () => $("#createLobbyDialog").showModal());
  $("#cancelCreateLobby").addEventListener("click", () => $("#createLobbyDialog").close());
  $("#setupForm").addEventListener("submit", (event) => {
    event.preventDefault();
    createLobby();
  });

  document.addEventListener("change", (event) => {
    if (event.target.name === "entryMode") {
      $(".account-field").classList.toggle("hidden", event.target.value !== "account");
    }
  });

  $("#lobbyList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-join]");
    if (button) joinLobby(button.dataset.join);
  });

  $("#handRow").addEventListener("click", (event) => {
    const button = event.target.closest("[data-card-id]");
    if (button && !button.disabled) postAction("play", { cardId: button.dataset.cardId });
  });

  $("#raiseBidButton").addEventListener("click", () => postAction("bid"));
  $("#foldButton").addEventListener("click", () => postAction("fold"));
  $("#newRoundButton").addEventListener("click", () => postAction("round"));

  $("#chatForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#chatInput");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    postAction("chat", { text });
  });

  $(".quick-reactions").addEventListener("click", (event) => {
    if (event.target.tagName === "BUTTON") postAction("chat", { text: event.target.textContent });
  });

  $("#clearChatButton").addEventListener("click", () => {
    $("#chatLog").innerHTML = "";
  });

  $("#soundToggle").addEventListener("click", () => {
    state.sound = !state.sound;
    $("#soundToggle").textContent = state.sound ? "Ton an" : "Ton aus";
  });

  $("#joinVoiceButton").addEventListener("click", async () => {
    if (state.voice.joined) {
      state.voice.stream?.getTracks().forEach((track) => track.stop());
      state.voice = { joined: false, muted: false, stream: null };
      renderVoice();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      state.voice = { joined: true, muted: false, stream };
    } catch {
      showError("Mikrofon konnte nicht aktiviert werden. Fuer echten Voice-Chat braucht es HTTPS und WebRTC-Signaling.");
    }
    renderVoice();
  });

  $("#muteVoiceButton").addEventListener("click", () => {
    state.voice.muted = !state.voice.muted;
    state.voice.stream?.getAudioTracks().forEach((track) => {
      track.enabled = !state.voice.muted;
    });
    renderVoice();
  });
}

async function init() {
  $("#displayName").value = state.session.name;
  document.querySelector(`input[name='entryMode'][value='${state.session.entryMode}']`).checked = true;
  bindEvents();
  await refreshLobbyList();
  if (state.lobbyId && state.playerId) {
    await refreshCurrentLobby();
    startPolling();
  }
  render();
}

init();
