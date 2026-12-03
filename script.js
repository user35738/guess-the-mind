// ---------- Text (Armenian) ----------
// All words shown on screen live here, so they are easy to edit.
const TEXT = {
	badge: "Առցանց · 2 կամ ավելի խաղացող",
	title: "Ո՞վ է իմ մտքում",
	intro:
		"Խաղացողներից մեկը գաղտնի ընտրում է մի մարդու։ Մյուսները չաթում հարցեր են տալիս և փորձում գուշակել, թե ով է նա։",
	nickname: "Մականուն",
	nicknamePlaceholder: "Քո մականունը",
	roomCode: "Սենյակի կոդ",
	roomCodePlaceholder: "Սենյակի կոդ (օրինակ՝ blue-fox)",
	join: "Մտնել սենյակ",
	newCode: "Ստեղծել նոր կոդ",
	shareNote: "Ուղարկիր ընկերոջդ սենյակի կոդը և կայքի հղումը։",
	notConfiguredNote:
		"Առցանց խաղալու համար ավելացրու Supabase-ի հասցեն և բանալին config.js-ում։",
	needNameAndCode: "Մուտքագրիր մականունը և սենյակի կոդը։",
	notSetUp: "Առցանց խաղը դեռ կարգավորված չէ։ Տես README.md-ը։",
	couldNotJoin: "Չհաջողվեց մտնել սենյակ։ Ստուգիր կապը և նորից փորձիր։",
	youJoined: (code) => "Դու մտար «" + code + "» սենյակ։",
	notSent: "Հաղորդագրությունը չուղարկվեց։ Ստուգիր կապը։",
	you: "Դու",
	room: "Սենյակ ",
	playersHere: (n) => n + " խաղացող",
	leave: "Դուրս գալ",
	messagePlaceholder: "Գրիր հարց կամ գուշակություն",
	send: "Ուղարկել",
	guess: "Գուշակել",
	thinkTitle: "Մտածիր մեկի մասին",
	thinkHelp:
		"Գրիր մարդու, որին միայն դու գիտես։ Այլ ընդունելի գրելաձևերի համար օգտագործիր «/», օրինակ՝ Մեսսի / Լիոնել Մեսսի։ Փուլի ավարտից առաջ ոչ ոք չի տեսնի այն։",
	secretPlaceholder: "Քո գաղտնի մարդը",
	secretLabel: "Գաղտնի մարդ",
	hintPlaceholder: "Հուշում մյուսների համար, օրինակ՝ ֆուտբոլիստ",
	hintLabel: "Հուշում",
	startRound: "Սկսել փուլը",
	youThinkOf: (secret) => "Դու մտածել ես՝ " + secret,
	answerHelp: (wrong) => "Պատասխանիր չաթի հարցերին։ Սխալ գուշակումներ առայժմ՝ " + wrong,
	answers: ["Այո", "Ոչ", "Մասամբ", "Վստահ չեմ", "Չգիտեմ"],
	giveUp: "Հանձնվել և բացահայտել",
	isThinking: (nick) => nick + " մտածել է մեկի մասին",
	guesserHelp: (hint, wrong) =>
		(hint ? "Հուշում՝ " + hint + "։ " : "") +
		"Հարցրու «Ուղարկել» կոճակով, իսկ երբ իմանաս՝ սեղմիր «Գուշակել»։ Սխալ գուշակումներ առայժմ՝ " +
		wrong,
	youThink: "Դու մտածել ես մեկի մասին։",
	otherThinks: (nick) => nick + " մտածել է մեկի մասին։",
	hint: " Հուշում՝ ",
	guessed: (who, guess) => who + " գուշակեց՝ " + guess,
	gotIt: (who, secret) => "🎉 " + who + " գուշակեց։ Պատասխանը՝ " + secret + "։",
	wrongGuess: (guess, count) => "Սա «" + guess + "» չէ։ Սխալ գուշակումներ՝ " + count,
	roundOver: (secret) => "Փուլն ավարտվեց։ Պատասխանը՝ " + secret + "։",
};

// ---------- Setup ----------
const MY_ID = Math.random().toString(36).slice(2, 10);
const app = document.getElementById("app");
const config = window.GAME_CONFIG || {};
const configured =
	window.supabase &&
	config.supabaseUrl &&
	config.supabaseAnonKey &&
	!config.supabaseUrl.startsWith("YOUR_");
const client = configured
	? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
	: null;

let channel = null;
let chatLog = [];
const me = { nick: "", code: "" };
let round;

function resetRound() {
	round = {
		thinkerId: null,
		mine: false,
		thinkerNick: "",
		hint: "",
		secret: "",
		over: true,
		wrongGuesses: 0,
	};
}
resetRound();

// ---------- Helpers ----------
function el(tag, className, text) {
	const node = document.createElement(tag);
	if (className) node.className = className;
	if (text !== undefined) node.textContent = text;
	return node;
}

function normalize(text) {
	return String(text)
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]/gu, "");
}

function clip(text, max) {
	return String(text == null ? "" : text).slice(0, max);
}

// ---------- Network (Supabase Realtime Broadcast) ----------
function emit(event, data) {
	return channel
		.send({ type: "broadcast", event, payload: { id: MY_ID, data } })
		.catch(() => addSystemLine(TEXT.notSent));
}

function playerCount() {
	return Object.keys(channel.presenceState()).length;
}

function updatePlayerCount() {
	const label = document.getElementById("cnt");
	if (label && channel) label.textContent = TEXT.playersHere(playerCount());
}

async function joinRoom(code) {
	channel = client.channel("guess-" + code, {
		config: { broadcast: { self: true }, presence: { key: MY_ID } },
	});

	channel.on("broadcast", { event: "chat" }, ({ payload }) => onChat(payload));
	channel.on("broadcast", { event: "ctl" }, ({ payload }) => onControl(payload));
	channel.on("presence", { event: "sync" }, updatePlayerCount);
	channel.on("presence", { event: "join" }, ({ key }) => {
		// Late joiners missed the round start, so the thinker announces it again.
		if (key !== MY_ID && round.mine && !round.over) {
			emit("ctl", { t: "start", nick: me.nick, hint: round.hint });
		}
	});

	await new Promise((resolve, reject) => {
		channel.subscribe((status) => {
			if (status === "SUBSCRIBED") resolve();
			if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
				reject(new Error(status));
			}
		});
	});
	await channel.track({ nick: me.nick });
}

function leaveRoom() {
	if (client && channel) client.removeChannel(channel);
	channel = null;
	resetRound();
}

// ---------- Lobby ----------
function showLobby(message) {
	app.innerHTML = "";
	app.appendChild(el("span", "tag", TEXT.badge));
	app.appendChild(el("h1", 0, TEXT.title));
	app.appendChild(el("p", 0, TEXT.intro));

	const nickLabel = el("label", 0, TEXT.nickname);
	const nickInput = el("input");
	nickInput.id = nickLabel.htmlFor = "nick";
	nickInput.placeholder = TEXT.nicknamePlaceholder;
	nickInput.maxLength = 20;
	nickInput.value = me.nick;

	const codeLabel = el("label", 0, TEXT.roomCode);
	const codeInput = el("input");
	codeInput.id = codeLabel.htmlFor = "code";
	codeInput.placeholder = TEXT.roomCodePlaceholder;
	codeInput.maxLength = 24;
	codeInput.value = me.code;

	app.append(nickLabel, nickInput, codeLabel, codeInput);

	const buttons = el("div", "row");
	buttons.style.marginTop = "14px";
	const joinButton = el("button", "btn", TEXT.join);
	const newCodeButton = el("button", "btn alt", TEXT.newCode);
	buttons.append(joinButton, newCodeButton);
	app.appendChild(buttons);

	const note = el(
		"p",
		message || !configured ? "err" : "",
		message || (configured ? TEXT.shareNote : TEXT.notConfiguredNote),
	);
	note.style.marginTop = "14px";
	app.appendChild(note);

	newCodeButton.onclick = () => {
		const colors = ["blue", "red", "gold", "mint", "plum", "teal"];
		const animals = ["fox", "owl", "pear", "lion", "moth", "crab"];
		const pick = (list) => list[Math.floor(Math.random() * list.length)];
		codeInput.value =
			pick(colors) + "-" + pick(animals) + "-" + (10 + Math.floor(Math.random() * 90));
	};

	joinButton.onclick = async () => {
		me.nick = clip(nickInput.value.trim(), 20);
		me.code = codeInput.value
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9-]/g, "-");
		if (!me.nick || !me.code) return showLobby(TEXT.needNameAndCode);
		if (!configured) return showLobby(TEXT.notSetUp);
		joinButton.disabled = true;
		try {
			await joinRoom(me.code);
		} catch (error) {
			leaveRoom();
			return showLobby(TEXT.couldNotJoin);
		}
		chatLog = [];
		resetRound();
		showRoom();
		addSystemLine(TEXT.youJoined(me.code));
	};
}

// ---------- Chat lines ----------
function addSystemLine(text, kind) {
	const line = { nick: "", text, kind: kind || "sys" };
	chatLog.push(line);
	drawLine(line);
}

function drawLine(line) {
	const box = document.getElementById("chat");
	if (!box) return;
	let className = "m";
	if (line.kind === "sys") className += " sys";
	else if (line.kind === "ok") className += " ok";
	else {
		if (line.mine) className += " me";
		if (line.kind === "answer") className += " ans";
	}
	const bubble = el("div", className);
	if (line.nick && line.kind !== "sys" && line.kind !== "ok") {
		bubble.appendChild(el("small", 0, line.mine ? TEXT.you : line.nick));
	}
	bubble.appendChild(document.createTextNode(line.text));
	box.appendChild(bubble);
	box.scrollTop = box.scrollHeight;
}

function sendChat(kind, text) {
	const clean = clip(text.trim(), 300);
	if (clean) emit("chat", { nick: me.nick, text: clean, kind });
}

function onChat(payload) {
	const data = payload.data || {};
	const line = {
		nick: clip(data.nick, 20),
		text: clip(data.text, 300),
		kind: data.kind === "answer" ? "answer" : "chat",
		mine: payload.id === MY_ID,
	};
	chatLog.push(line);
	drawLine(line);
}

// ---------- Game rules ----------
function onControl(payload) {
	const data = payload.data || {};
	const fromId = payload.id;
	const fromMe = fromId === MY_ID;

	if (data.t === "start") {
		if (round.thinkerId && round.thinkerId !== fromId && !round.over) return;
		const isNewRound = round.over || round.thinkerId !== fromId;
		round.thinkerId = fromId;
		round.mine = fromMe;
		round.thinkerNick = clip(data.nick, 20);
		round.hint = clip(data.hint, 80);
		round.over = false;
		round.wrongGuesses = 0;
		if (isNewRound) {
			addSystemLine(
				(fromMe ? TEXT.youThink : TEXT.otherThinks(round.thinkerNick)) +
					(round.hint ? TEXT.hint + round.hint : ""),
			);
		}
		renderStatus();
	} else if (data.t === "guess") {
		addSystemLine(
			TEXT.guessed(fromMe ? TEXT.you : clip(data.nick, 20), clip(data.guess, 60)),
		);
		if (round.mine && !round.over) {
			const correct = round.secret
				.split("/")
				.some((name) => normalize(name) && normalize(name) === normalize(data.guess));
			emit("ctl", {
				t: "result",
				ok: correct,
				guesser: clip(data.nick, 20),
				guess: clip(data.guess, 60),
				secret: correct ? round.secret : null,
			});
		}
	} else if (data.t === "result" && fromId === round.thinkerId && !round.over) {
		if (data.ok) {
			round.over = true;
			addSystemLine(TEXT.gotIt(clip(data.guesser, 20), clip(data.secret, 80)), "ok");
		} else {
			round.wrongGuesses++;
			addSystemLine(TEXT.wrongGuess(clip(data.guess, 60), round.wrongGuesses));
		}
		renderStatus();
	} else if (data.t === "reveal" && fromId === round.thinkerId && !round.over) {
		round.over = true;
		addSystemLine(TEXT.roundOver(clip(data.secret, 80)), "ok");
		renderStatus();
	}
}

// ---------- Room screen ----------
function showRoom() {
	app.innerHTML = "";

	const top = el("div", "row");
	top.style.justifyContent = "space-between";
	const count = el("span", 0, "");
	count.id = "cnt";
	count.style.color = "var(--muted)";
	const leave = el("button", "btn alt", TEXT.leave);
	leave.onclick = () => {
		leaveRoom();
		showLobby();
	};
	top.append(el("span", "tag", TEXT.room + me.code), count, leave);
	app.appendChild(top);

	const status = el("div", "panel");
	status.id = "st";
	app.appendChild(status);

	const chat = el("div");
	chat.id = "chat";
	chat.setAttribute("aria-live", "polite");
	app.appendChild(chat);

	const row = el("div", "row send");
	const input = el("input");
	input.id = "msg";
	input.placeholder = TEXT.messagePlaceholder;
	input.maxLength = 300;
	const sendButton = el("button", "btn alt", TEXT.send);
	const guessButton = el("button", "btn", TEXT.guess);
	guessButton.id = "gs";
	row.append(input, sendButton, guessButton);
	app.appendChild(row);

	sendButton.onclick = () => {
		sendChat("chat", input.value);
		input.value = "";
		input.focus();
	};
	guessButton.onclick = () => {
		const guess = clip(input.value.trim(), 60);
		if (!guess) return;
		emit("ctl", { t: "guess", nick: me.nick, guess });
		input.value = "";
	};
	input.onkeydown = (event) => {
		if (event.key === "Enter") sendButton.onclick();
	};

	updatePlayerCount();
	renderStatus();
}

function renderStatus() {
	const panel = document.getElementById("st");
	if (!panel) return;
	panel.innerHTML = "";

	const guessButton = document.getElementById("gs");
	if (guessButton) guessButton.disabled = round.over || round.mine;

	if (round.over) {
		panel.appendChild(el("h2", 0, TEXT.thinkTitle));
		panel.appendChild(el("p", 0, TEXT.thinkHelp));
		const secretInput = el("input");
		secretInput.placeholder = TEXT.secretPlaceholder;
		secretInput.maxLength = 80;
		secretInput.setAttribute("aria-label", TEXT.secretLabel);
		const hintInput = el("input");
		hintInput.placeholder = TEXT.hintPlaceholder;
		hintInput.maxLength = 80;
		hintInput.style.marginTop = "8px";
		hintInput.setAttribute("aria-label", TEXT.hintLabel);
		const startButton = el("button", "btn", TEXT.startRound);
		startButton.style.marginTop = "10px";
		startButton.onclick = () => {
			const secret = clip(secretInput.value.trim(), 80);
			if (!secret) return;
			round.secret = secret;
			round.hint = clip(hintInput.value.trim(), 80);
			emit("ctl", { t: "start", nick: me.nick, hint: round.hint });
		};
		panel.append(secretInput, hintInput, startButton);
	} else if (round.mine) {
		panel.appendChild(el("h2", 0, TEXT.youThinkOf(round.secret)));
		panel.appendChild(el("p", 0, TEXT.answerHelp(round.wrongGuesses)));
		const row = el("div", "row");
		TEXT.answers.forEach((word) => {
			const button = el("button", "btn alt", word);
			button.onclick = () => sendChat("answer", word);
			row.appendChild(button);
		});
		const reveal = el("button", "btn alt", TEXT.giveUp);
		reveal.onclick = () => emit("ctl", { t: "reveal", secret: round.secret });
		row.appendChild(reveal);
		panel.appendChild(row);
	} else {
		panel.appendChild(el("h2", 0, TEXT.isThinking(round.thinkerNick)));
		panel.appendChild(el("p", 0, TEXT.guesserHelp(round.hint, round.wrongGuesses)));
	}
}

showLobby();