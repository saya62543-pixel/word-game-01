// Anagram Forge: the rules engine. Pure logic, no DOM here.
// A round: 7 letter tiles, 90 seconds. Type a word of 3+ letters from the
// tiles. A valid word "forges": its letters melt away and fresh letters drop
// in from the well. A word using all 7 tiles is a Masterwork (x3 points).
// A word starting with the last letter of the previous word is a Chain (+50%).

const ROUND_SECONDS = 90;
const TILE_COUNT = 7;
const MIN_WORD = 3;

/** Small seeded random generator, so screenshot scenes replay exactly. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Draw one letter from the well, weighted by English frequency. */
function drawLetter(rand) {
  const letters = Object.keys(LETTER_WEIGHTS);
  let total = 0;
  for (const letter of letters) total += LETTER_WEIGHTS[letter];
  let roll = rand() * total;
  for (const letter of letters) {
    roll -= LETTER_WEIGHTS[letter];
    if (roll <= 0) return letter;
  }
  return "e";
}

/** Can `word` be spelled from `tiles` (each tile used at most once)? */
function canSpell(word, tiles) {
  const pool = tiles.slice();
  for (const letter of word) {
    const at = pool.indexOf(letter);
    if (at === -1) return false;
    pool.splice(at, 1);
  }
  return true;
}

/** The longest word in the list that the tiles can spell (for the autopilot). */
function longestWord(tiles, mustStartWith) {
  let best = "";
  for (const word of WORD_LIST) {
    if (word.length < MIN_WORD || word.length <= best.length) continue;
    if (mustStartWith && !word.startsWith(mustStartWith)) continue;
    if (canSpell(word, tiles)) best = word;
  }
  return best;
}

/** Points for a word before bonuses: letter values plus a length bonus. */
function basePoints(word) {
  let points = 0;
  for (const letter of word) points += LETTER_POINTS[letter] || 1;
  points *= 10;
  if (word.length >= 6) points += 50;
  else if (word.length === 5) points += 25;
  return points;
}

/** A fresh round state, seeded so a scene can be replayed exactly. */
function newRound(seed) {
  const rand = mulberry32(seed);
  const tiles = [];
  for (let i = 0; i < TILE_COUNT; i += 1) tiles.push(drawLetter(rand));
  return {
    rand,
    tiles,
    timeLeft: ROUND_SECONDS,
    score: 0,
    found: [], // { word, points, masterwork, chain }
    lastLetter: "",
    bestWord: "",
    bestPoints: 0,
    over: false,
  };
}

/**
 * Try to forge `rawWord` in `round`. Returns an outcome the screen shows:
 * { ok, word, points, masterwork, chain, reason } — reason names why a
 * rejected word fails, so the player always knows what to fix.
 */
function forgeWord(round, rawWord) {
  const word = rawWord.toLowerCase().replace(/[^a-z]/g, "");
  if (word.length < MIN_WORD) return { ok: false, word, points: 0, reason: `Too short — words need ${MIN_WORD}+ letters` };
  if (!WORDS.has(word)) return { ok: false, word, points: 0, reason: `"${word.toUpperCase()}" is not in the word list` };
  if (round.found.some((entry) => entry.word === word)) return { ok: false, word, points: 0, reason: `You already forged "${word.toUpperCase()}"` };
  if (!canSpell(word, round.tiles)) return { ok: false, word, points: 0, reason: `Your tiles cannot spell "${word.toUpperCase()}"` };

  const masterwork = word.length === TILE_COUNT;
  const chain = round.lastLetter !== "" && word.startsWith(round.lastLetter);
  let points = basePoints(word);
  if (masterwork) points *= 3;
  if (chain) points = Math.round(points * 1.5);

  // Melt the used letters away and drop fresh ones in from the well.
  const pool = round.tiles.slice();
  for (const letter of word) pool.splice(pool.indexOf(letter), 1);
  while (pool.length < TILE_COUNT) pool.push(drawLetter(round.rand));
  round.tiles = pool;
  round.score += points;
  round.lastLetter = word[word.length - 1];
  round.found.push({ word, points, masterwork, chain });
  if (points > round.bestPoints) {
    round.bestPoints = points;
    round.bestWord = word;
  }
  return { ok: true, word, points, masterwork, chain, reason: "" };
}

/** One second of the clock. Returns true when the round just ended. */
function tick(round) {
  if (round.over) return true;
  round.timeLeft -= 1;
  if (round.timeLeft <= 0) {
    round.timeLeft = 0;
    round.over = true;
    return true;
  }
  return false;
}
