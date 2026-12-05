// Anagram Forge: the screen. Wires the rules in game.js to the page:
// tiles, typing, the clock, feedback on every guess, and the end screen.
// ?shot=howto|play|end stages a real scene (same rules, fixed seed) so the
// screenshots show the game as it is actually played.

const SHOT_SEED = 20261205;
const PLAY_SECONDS_USED = 28; // the play scene is 28 seconds into a round
const WORD_SECONDS = 6; // simulated thinking time per forged word, end scene

let round = newRound(Date.now() % 2147483647);
let current = "";
let timerId = null;

const $ = (id) => document.getElementById(id);
const tilesEl = $("tiles");
const currentEl = $("current");
const feedbackEl = $("feedback");

/** Which tiles the current word has already claimed, in rack order. */
function usedTileIndexes() {
  const pool = round.tiles.map((letter, i) => ({ letter, i }));
  const used = new Set();
  for (const letter of current) {
    const at = pool.findIndex((t) => t.letter === letter && !used.has(t.i));
    if (at === -1) break;
    used.add(pool[at].i);
  }
  return used;
}

function formatTime(seconds) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function render() {
  const used = usedTileIndexes();
  tilesEl.innerHTML = "";
  round.tiles.forEach((letter, i) => {
    const tile = document.createElement("div");
    tile.className = "tile" + (used.has(i) ? " used" : "");
    tile.textContent = letter;
    tile.addEventListener("click", () => addLetter(letter));
    tilesEl.appendChild(tile);
  });
  currentEl.textContent = current.toUpperCase();
  $("score").textContent = round.score;
  $("timer").textContent = formatTime(round.timeLeft);
  $("count").textContent = round.found.length;
  const chainEl = $("chain");
  if (round.lastLetter === "") {
    chainEl.innerHTML = "Forge your first word to light the chain.";
  } else {
    chainEl.innerHTML = `Chain is live — start your next word with <span class="chain-on">${round.lastLetter.toUpperCase()}</span> for +50% points.`;
  }
  const foundEl = $("foundwords");
  foundEl.innerHTML = "";
  if (round.found.length === 0) {
    foundEl.innerHTML = '<span class="empty">No words forged yet — type a word with the tiles above.</span>';
  }
  for (const entry of round.found) {
    const chip = document.createElement("span");
    chip.className = "chip" + (entry.masterwork ? " masterwork" : "") + (entry.chain ? " chain" : "");
    chip.innerHTML = `${entry.word.toUpperCase()} <b>+${entry.points}</b>`;
    foundEl.appendChild(chip);
  }
}

function showFeedback(text, good) {
  feedbackEl.textContent = text;
  feedbackEl.className = good ? "good" : "bad";
}

function addLetter(letter) {
  if (round.over) return;
  if (current.length >= 7) return;
  current += letter.toLowerCase();
  render();
}

function clearCurrent() {
  current = "";
  render();
}

function forge() {
  if (round.over || current === "") return;
  const outcome = forgeWord(round, current);
  if (!outcome.ok) {
    showFeedback(`✗ ${outcome.reason}`, false);
    return;
  }
  let praise = `✓ ${outcome.word.toUpperCase()} forged! +${outcome.points} points`;
  if (outcome.masterwork) praise += " — MASTERWORK! All 7 tiles, triple points!";
  else if (outcome.chain) praise += " — CHAIN BONUS +50%!";
  showFeedback(praise, true);
  // Melt the spent tiles, then drop the fresh ones in.
  const used = usedTileIndexes();
  tilesEl.querySelectorAll(".tile").forEach((tile, i) => {
    if (used.has(i)) tile.classList.add("melt");
  });
  current = "";
  setTimeout(() => {
    render();
    tilesEl.querySelectorAll(".tile").forEach((tile) => tile.classList.add("drop"));
  }, 260);
  render();
}

function shuffleTiles() {
  for (let i = round.tiles.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [round.tiles[i], round.tiles[j]] = [round.tiles[j], round.tiles[i]];
  }
  render();
}

function startTimer() {
  stopTimer();
  timerId = setInterval(() => {
    if (tick(round)) {
      stopTimer();
      endRound();
    }
    render();
  }, 1000);
}

function stopTimer() {
  if (timerId !== null) {
    clearInterval(timerId);
    timerId = null;
  }
}

function endRound() {
  round.over = true;
  $("final-score").textContent = round.score;
  const best = round.bestWord
    ? `Best word: ${round.bestWord.toUpperCase()} (+${round.bestPoints})`
    : "No words forged — the fire went out cold.";
  $("final-stats").textContent =
    `${round.found.length} word${round.found.length === 1 ? "" : "s"} forged · ${best}`;
  $("end-overlay").classList.remove("hidden");
  render();
}

function newGame(seed) {
  stopTimer();
  round = newRound(seed === undefined ? Date.now() % 2147483647 : seed);
  current = "";
  $("end-overlay").classList.add("hidden");
  $("howto-overlay").classList.add("hidden");
  feedbackEl.textContent = "";
  feedbackEl.className = "";
  render();
  startTimer();
}

// ---- controls ----
$("forge").addEventListener("click", forge);
$("clear").addEventListener("click", clearCurrent);
$("shuffle").addEventListener("click", shuffleTiles);
$("howto").addEventListener("click", () => $("howto-overlay").classList.remove("hidden"));
$("close-howto").addEventListener("click", () => $("howto-overlay").classList.add("hidden"));
$("again").addEventListener("click", () => newGame());

document.addEventListener("keydown", (event) => {
  if (!$("howto-overlay").classList.contains("hidden") || !$("end-overlay").classList.contains("hidden")) {
    if (event.key === "Escape") {
      $("howto-overlay").classList.add("hidden");
    }
    return;
  }
  if (/^[a-zA-Z]$/.test(event.key)) addLetter(event.key);
  else if (event.key === "Enter") forge();
  else if (event.key === "Backspace") {
    current = current.slice(0, -1);
    render();
  } else if (event.key === "Escape") clearCurrent();
});

// ---- screenshot scenes: the real rules, played forward on a fixed seed ----
function stageShot(name) {
  if (name === "howto") {
    round = newRound(SHOT_SEED);
    render();
    $("howto-overlay").classList.remove("hidden");
    return;
  }
  round = newRound(SHOT_SEED);
  // Play scene: forge two words for real — the second chains off the first.
  const first = longestWord(round.tiles, "");
  if (first) {
    const done1 = forgeWord(round, first);
    if (done1.ok) {
      const second = longestWord(round.tiles, round.lastLetter) || longestWord(round.tiles, "");
      if (second) {
        const done2 = forgeWord(round, second);
        if (done2.ok) {
          let praise = `✓ ${done2.word.toUpperCase()} forged! +${done2.points} points`;
          if (done2.masterwork) praise += " — MASTERWORK! All 7 tiles, triple points!";
          else if (done2.chain) praise += " — CHAIN BONUS +50%!";
          showFeedback(praise, true);
        }
      }
    }
  }
  round.timeLeft = ROUND_SECONDS - PLAY_SECONDS_USED;
  render();
  if (name === "end") {
    // End scene: keep forging until the clock runs out, then show the result.
    let guard = 0;
    while (!round.over && guard < 40) {
      guard += 1;
      const next = longestWord(round.tiles, round.lastLetter) || longestWord(round.tiles, "");
      if (!next) break;
      forgeWord(round, next);
      for (let s = 0; s < WORD_SECONDS; s += 1) {
        if (tick(round)) break;
      }
    }
    round.timeLeft = 0;
    round.over = true;
    feedbackEl.textContent = "";
    endRound();
  }
}

// ---- boot ----
(function boot() {
  const shot = new URLSearchParams(window.location.search).get("shot");
  if (shot) {
    stageShot(shot);
    return; // staged scenes do not run the live clock
  }
  newGame();
})();
