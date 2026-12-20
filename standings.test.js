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
  board.clear();
  assert.deepEqual(board.ranked(), []);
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
