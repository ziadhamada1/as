import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const supabaseUrl = "https://fjjbosjkqvstkzjgnuxe.supabase.co";
const supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZqamJvc2prcXZzdGt6amdudXhlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjI3MTk1MTYsImV4cCI6MjA3ODI5NTUxNn0.IMJMTLMf2yOW_kxeUXCvtXSKePktX4VLHmEjpGAmDeQ";
const supabase = createClient(supabaseUrl, supabaseKey);

// عناصر الواجهة
const nameInput = document.getElementById("name");
const roomCodeInput = document.getElementById("roomCode");
const createBtn = document.getElementById("create");
const joinBtn = document.getElementById("join");
const roomDiv = document.getElementById("room");
const startDiv = document.getElementById("start");
const codeDisplay = document.getElementById("codeDisplay");
const playersList = document.getElementById("playersList");
const startGameBtn = document.getElementById("startGame");
const gameDiv = document.getElementById("game");
const gamePlayersList = document.getElementById("gamePlayersList");
const hostControls = document.getElementById("hostControls");
const letterDisplay = document.getElementById("letterDisplay");
const currentLetterDisplay = document.getElementById("currentLetter");
const timerDisplay = document.getElementById("timer");
const submitAnswersBtn = document.getElementById("submitAnswers");
const spinWheelBtn = document.getElementById("spinWheel");
const nextRoundBtn = document.createElement("button");

let currentRoom = null;
let playerName = "";
let roomChannel = null;
let timerInterval = null;
let timeStopped = false;
let totalScore = 0;

const arabicLetters = [
  "ا","ب","ت","ث","ج","ح","خ","د","ذ","ر","ز","س","ش","ص","ض","ط","ظ","ع","غ","ف","ق","ك","ل","م","ن","ه","و","ي"
];

// 🔹 إنشاء غرفة جديدة
createBtn.onclick = async () => {
  playerName = nameInput.value.trim();
  if (!playerName) return alert("اكتب اسمك");

  const code = Math.random().toString(36).substring(2, 6).toUpperCase();
  const { data, error } = await supabase
    .from("rooms")
    .insert([
      {
        code,
        host_name: playerName,
        players: [{ name: playerName, score: 0 }],
        max_players: 4,
        status: "waiting",
      },
    ])
    .select();

  if (error) return alert(error.message);
  currentRoom = data[0];
  showRoom(code);
  subscribeToRoom(code);
};

// 🔹 الانضمام لغرفة موجودة
joinBtn.onclick = async () => {
  playerName = nameInput.value.trim();
  const code = roomCodeInput.value.trim().toUpperCase();
  if (!playerName || !code) return alert("اكتب الاسم والكود");

  const { data: room, error } = await supabase
    .from("rooms")
    .select("*")
    .eq("code", code)
    .single();

  if (error || !room) return alert("الغرفة غير موجودة");

  let players = room.players || [];
  if (!players.find((p) => p.name === playerName)) {
    players.push({ name: playerName, score: 0 });
    const { error: updateError } = await supabase
      .from("rooms")
      .update({ players })
      .eq("id", room.id);
    if (updateError) return alert(updateError.message);
  }

  currentRoom = room;
  showRoom(code);
  subscribeToRoom(code);
  updatePlayersList(players);
};

// 🔹 عرض الغرفة
function showRoom(code) {
  startDiv.classList.add("hidden");
  roomDiv.classList.remove("hidden");
  codeDisplay.textContent = code;
}

// 🔹 تحديث قائمة اللاعبين
function updatePlayersList(players) {
  playersList.innerHTML = "";
  gamePlayersList.innerHTML = "";

  players.forEach((p) => {
    const li = document.createElement("li");
    li.textContent = `${p.name} - ${p.score || 0} نقطة`;
    playersList.appendChild(li);

    const li2 = document.createElement("li");
    li2.textContent = `${p.name} - ${p.score || 0} نقطة`;
    gamePlayersList.appendChild(li2);
  });

  if (
    playerName === currentRoom.host_name &&
    players.length >= 2 &&
    currentRoom.status !== "playing"
  ) {
    hostControls.classList.remove("hidden");
  } else {
    hostControls.classList.add("hidden");
  }
}

// 🔹 الاشتراك في التحديثات Realtime
function subscribeToRoom(code) {
  if (roomChannel) roomChannel.unsubscribe();

  roomChannel = supabase.channel(`room:${code}`);
  roomChannel.on(
    "postgres_changes",
    { event: "*", schema: "public", table: "rooms", filter: `code=eq.${code}` },
    (payload) => {
      const newData = payload.new;
      if (!newData) return;
      currentRoom = newData;
      updatePlayersList(newData.players);

      if (newData.status === "playing") {
        startDiv.classList.add("hidden");
        roomDiv.classList.add("hidden");
        gameDiv.classList.remove("hidden");
        currentLetterDisplay.textContent = newData.letter || "";
        startTimer(90);
      }

      if (newData.status === "finished") {
        stopGameInputs();
        showCorrectionButtons();
      }
    }
  );
  roomChannel.subscribe();
}

// 🔹 عجلة الحروف
spinWheelBtn.onclick = () => {
  let spinCount = 20;
  let i = 0;
  const spinInterval = setInterval(() => {
    const randomIndex = Math.floor(Math.random() * arabicLetters.length);
    letterDisplay.textContent = arabicLetters[randomIndex];
    i++;
    if (i >= spinCount) {
      clearInterval(spinInterval);
      startGameBtn.disabled = false;
    }
  }, 100);
};

// 🔹 بدء اللعبة
startGameBtn.onclick = async () => {
  const letter = letterDisplay.textContent.trim().toUpperCase();
  if (!letter) return alert("لم يتم اختيار حرف بعد");
  if (!currentRoom) return;

  const { error } = await supabase
    .from("rooms")
    .update({ status: "playing", letter })
    .eq("id", currentRoom.id);
  if (error) return alert(error.message);
};

// 🔹 العد التنازلي
function startTimer(seconds) {
  timerDisplay.textContent = seconds;
  clearInterval(timerInterval);
  timeStopped = false;

  timerInterval = setInterval(() => {
    if (timeStopped) return;
    seconds--;
    timerDisplay.textContent = seconds;
    if (seconds <= 0) {
      clearInterval(timerInterval);
      timeStopped = true;
      stopGameInputs();
    }
  }, 1000);
}

// 🔹 إيقاف الكتابة
function stopGameInputs() {
  clearInterval(timerInterval);
  timeStopped = true;
  document.querySelectorAll(".category").forEach((input) => (input.disabled = true));
}

// 🔹 تسليم الإجابات
submitAnswersBtn.onclick = async () => {
  const requiredLetter = currentLetterDisplay.textContent.trim().toUpperCase();

  // نجيب الصف الأخير فقط
  const lastRow = document.querySelector("tbody tr:last-child");
  if (!lastRow || lastRow.dataset.locked === "true") return; // الصف محسوب بالفعل

  let valid = true;
  lastRow.querySelectorAll("input.category").forEach((input) => {
    const val = input.value.trim().toUpperCase();
    if (val && !val.startsWith(requiredLetter)) {
      valid = false;
      input.style.border = "2px solid red";
    } else {
      input.style.border = "";
    }
  });

  if (!valid) {
    alert(`كل الإجابات لازم تبدأ بالحرف "${requiredLetter}"`);
    return;
  }

  lastRow.dataset.locked = "true"; // قفل الصف لمنع التعديل أو الحساب مرة أخرى

  const { error } = await supabase
    .from("rooms")
    .update({ status: "finished" })
    .eq("id", currentRoom.id);
  if (error) return alert(error.message);

  showCorrectionButtons(lastRow);
};

// 🔹 عرض أزرار التصحيح للصف الأخير فقط
function showCorrectionButtons(row) {
  const cells = row.querySelectorAll("td:not(.total-points)");
  cells.forEach((cell) => {
    if (cell.querySelector(".score-btns")) return;

    const btnContainer = document.createElement("div");
    btnContainer.classList.add("score-btns");

    const options = [
      { label: "ص", points: 10 },
      { label: "س", points: 5 },
      { label: "غ", points: 0 },
    ];

    options.forEach((opt) => {
      const btn = document.createElement("button");
      btn.textContent = opt.label;
      btn.onclick = () => {
        cell.dataset.points = opt.points;
        updateTotalPoints(row);
        btnContainer.remove();
      };
      btnContainer.appendChild(btn);
    });

    cell.appendChild(btnContainer);
  });

  row.querySelectorAll("input").forEach((input) => (input.disabled = true));

  if (playerName === currentRoom.host_name) {
    nextRoundBtn.textContent = "بدء جولة جديدة 🔁";
    nextRoundBtn.classList.add("next-round-btn");
    nextRoundBtn.onclick = startNextRound;
    gameDiv.appendChild(nextRoundBtn);
  }
}

// 🔹 تحديث مجموع النقاط لصف محدد
function updateTotalPoints(row) {
  let total = 0;
  row.querySelectorAll("td").forEach((td) => {
    const pts = parseInt(td.dataset.points) || 0;
    total += pts;
  });

  const lastTd = row.querySelector(".total-points");
  if (lastTd) lastTd.textContent = total;
  totalScore += total;
}

// 🔹 بدء جولة جديدة
async function startNextRound() {
  nextRoundBtn.remove();

  const tbody = document.querySelector("tbody");
  const newRow = document.createElement("tr");

  const categoriesCount = document.querySelectorAll("thead th").length - 1;
  for (let i = 0; i < categoriesCount; i++) {
    const td = document.createElement("td");
    const input = document.createElement("input");
    input.type = "text";
    input.classList.add("category");
    td.appendChild(input);
    newRow.appendChild(td);
  }

  const totalTd = document.createElement("td");
  totalTd.classList.add("total-points");
  totalTd.textContent = "0";
  newRow.appendChild(totalTd);

  tbody.appendChild(newRow);

  const randomLetter = arabicLetters[Math.floor(Math.random() * arabicLetters.length)];

  const { error } = await supabase
    .from("rooms")
    .update({
      status: "playing",
      letter: randomLetter,
    })
    .eq("id", currentRoom.id);

  if (error) alert(error.message);
  else {
    currentLetterDisplay.textContent = randomLetter;
    startTimer(90);
  }
}
