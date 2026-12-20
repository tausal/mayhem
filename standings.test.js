const test = require("node:test");
const assert = require("node:assert/strict");
const Standings = require("./standings");

function session() {
  const board = new Standings();
  for (let id = 1; id <= 5; id++)
    board.join({ id, name: "Pilot " + id, bot: id === 5 });
  return board;
}

test("wins, rounds and KOs break ties in that order", () => {
  const board = session();
  board.knockout(3);
  board.roundWon(4, false);
  board.roundWon(4, false);
  board.roundWon(5, true);
  assert.deepEqual(
    board.ranked().map((p) => [p.id, p.rank]),
    [
      [5, 1],
      [4, 2],
      [3, 3],
      [1, 4],
      [2, 4],
    ],
  );
});

test("departures retain results until the session ends", () => {
  const board = session();
  board.roundWon(2, true);
  board.leave(2);
  assert.equal(board.ranked()[0].active, false);
  board.join({ id: 2, name: "Pilot 2" });
  board.roundWon(2, true);
  assert.equal(board.ranked()[0].wins, 2);
  const restarted = new Standings();
  assert.deepEqual(restarted.ranked(), []);
});

test("duplicate names and changing pilots do not transfer results", () => {
  const board = session();
  board.knockout(1);
  board.leave(1);
  board.join({ id: 1, name: "Pilot 3" });
  const rows = board.ranked();
  assert.equal(rows[0].name, "Pilot 1");
  assert.deepEqual(
    rows.filter((p) => p.name === "Pilot 3").map((p) => p.kos),
    [0, 0],
  );
});

test("a returning browser reclaims its pilot after the lobby empties", () => {
  const board = new Standings();
  const pilot = { id: 1, name: "Sky", c: 2 };
  board.join(pilot, "first");
  board.roundWon(1, true);
  board.leave(1);
  board.join({ ...pilot, id: 2 }, "second");
  board.join({ ...pilot, id: 3, c: 4 }, "first");
  const rows = board.ranked();
  assert.equal(rows.length, 2);
  assert.equal(rows[0].id, 3);
  assert.equal(rows[0].wins, 1);
  assert.equal(rows[0].c, 4);
  assert.equal(rows[1].wins, 0);
  assert.ok(!JSON.stringify(rows).includes("first"));
});

test("rejoining bots keep scores separate from humans with the same name", () => {
  const board = new Standings();
  board.join({ id: 1, name: "Bolt", bot: true });
  board.knockout(1);
  board.leave(1);
  board.join({ id: 2, name: "Bolt", bot: false });
  board.join({ id: 3, name: "Bolt", bot: true });
  assert.deepEqual(
    board.ranked().map((p) => [p.id, p.kos]),
    [
      [3, 1],
      [2, 0],
    ],
  );
});

test("retain zero-score participants but omit visitors who never played", () => {
  const board = session();
  board.markPlaying([{ id: 1 }, { id: 2 }]);
  for (let id = 1; id <= 5; id++) board.leave(id);
  assert.deepEqual(board.ranked().map((row) => row.id), [1, 2]);
});
