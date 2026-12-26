const SUPABASE_URL = "https://jkkygqzrbxprpnxgbjei.supabase.co";
const SUPABASE_KEY = "sb_publishable_v4NiUy89Z9MoHgyN9wUTQw_TaJRz5Mn";
const TABLE = "chat_messages";
const MAX_SHOWN = 30;
const SITE_LINK = /(?<![\w.@\/:-])(?:https?:\/\/)?(?:www\.)?torgomind\.com(?![\w-]|\.\w|:|@)(\/[^\s<>"]*)?/gi;
const NAME_COLOURS = [
	"#d98c8c",
	"#d6a07a",
	"#c9a27e",
	"#d4c38a",
	"#a8c48e",
	"#8ec4b0",
	"#9cc7c9",
	"#8eb4d4",
	"#a99ad6",
	"#c99ad1",
	"#e0a3b8",
	"#bba2a9"
];

const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const log = document.getElementById("log");
const input = document.getElementById("input");
const sendButton = document.getElementById("send");
const statusLine = document.getElementById("status");

let myName = "";

function nameColour(name) {
	let hash = 2166136261;
	for (let i = 0; i < name.length; i++) {
		hash ^= name.charCodeAt(i);
		hash = Math.imul(hash, 16777619);
	}
	return NAME_COLOURS[(hash >>> 0) % NAME_COLOURS.length];
}

function makeNameSpan(name, isAdmin) {
	const span = document.createElement("span");
	span.className = "name";
	if (isAdmin) {
		span.classList.add("admin");
		const letters = String(name).split("");
		for (let i = 0; i < letters.length; i++) {
			const letter = document.createElement("span");
			letter.className = "wiggle";
			letter.textContent = letters[i];
			letter.style.animationDelay = (i * 0.12) + "s";
			span.appendChild(letter);
		}
	} else {
		span.textContent = name;
		span.style.color = nameColour(String(name));
	}
	return span;
}

function formatTime(stamp) {
	if (!stamp) {
		return "";
	}
	const date = new Date(stamp);
	if (isNaN(date.getTime())) {
		return "";
	}
	return String(date.getHours()).padStart(2, "0") + ":" + String(date.getMinutes()).padStart(2, "0");
}

function setStatus(text, isError) {
	statusLine.textContent = text;
	statusLine.classList.toggle("error", Boolean(isError));
}

function showIdentity() {
	setStatus("you are ", false);
	statusLine.appendChild(makeNameSpan(myName, myName === "torgo"));
}

function fillBody(span, text) {
	let done = 0;
	for (const found of text.matchAll(SITE_LINK)) {
		const path = (found[1] || "").replace(/[.,!?;:'")\]]+$/, "");
		const shown = found[0].slice(0, found[0].length - (found[1] || "").length) + path;
		const link = document.createElement("a");
		link.className = "site-link";
		link.href = "https://www.torgomind.com" + (path || "/");
		link.target = "_blank";
		link.rel = "noopener";
		link.textContent = shown.replace(/^https?:\/\//i, "").replace(/^www\./i, "");
		span.append(text.slice(done, found.index), link);
		done = found.index + shown.length;
	}
	span.append(text.slice(done));
}

function addMessage(row) {
	const div = document.createElement("div");
	div.className = "msg";
	if (myName && row.name === myName) {
		div.classList.add("mine");
	}
	const time = formatTime(row.created_at);
	if (time) {
		const timeSpan = document.createElement("span");
		timeSpan.className = "time";
		timeSpan.textContent = time;
		div.appendChild(timeSpan);
	}
	const bodySpan = document.createElement("span");
	bodySpan.className = "body";
	fillBody(bodySpan, String(row.body));
	div.appendChild(makeNameSpan(row.name, row.is_admin === true));
	div.appendChild(bodySpan);
	log.appendChild(div);
	while (log.children.length > MAX_SHOWN) {
		log.removeChild(log.firstChild);
	}
	log.scrollTop = log.scrollHeight;
}

async function loadRecent() {
	const { data, error } = await client
		.from(TABLE)
		.select("id, name, body, created_at, is_admin")
		.order("created_at", { ascending: false })
		.limit(MAX_SHOWN);
	if (error) {
		setStatus("load failed: " + error.message, true);
		return;
	}
	data.reverse().forEach(addMessage);
}

async function send() {
	const body = input.value.trim();
	if (!body) {
		return;
	}
	sendButton.disabled = true;
	const { error } = await client.from(TABLE).insert({ body: body });
	sendButton.disabled = false;
	if (error) {
		setStatus(error.message, true);
		return;
	}
	input.value = "";
	const { data: nameData } = await client.rpc("chat_my_name");
	if (nameData) {
		myName = nameData;
	}
	showIdentity();
}

async function start() {
	const { data: sessionData } = await client.auth.getSession();
	if (!sessionData.session) {
		const { error } = await client.auth.signInAnonymously();
		if (error) {
			setStatus("sign-in failed: " + error.message, true);
			return;
		}
	}
	const { data: nameData, error: nameError } = await client.rpc("chat_my_name");
	if (nameError) {
		setStatus("name failed: " + nameError.message, true);
		return;
	}
	myName = nameData;
	showIdentity();
	await loadRecent();
	client
		.channel("chat")
		.on("postgres_changes", { event: "INSERT", schema: "public", table: TABLE }, (payload) => addMessage(payload.new))
		.subscribe();
	sendButton.addEventListener("click", send);
	input.addEventListener("keydown", (e) => {
		if (e.key === "Enter") {
			send();
		}
	});
}

start();
