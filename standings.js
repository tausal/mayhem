// One board per server lobby. Only the server records outcomes.
class Standings {
  entries = new Map();
  version = 0;

  join({ id, name, c, bot }) {
    const previous = this.entries.get(id);
    if (previous && previous.name !== name) {
      // Changing pilots in the same tab leaves the old pilot's results intact.
      this.entries.set(Symbol(), { ...previous, id: null });
      this.entries.delete(id);
    }
    const row = this.entries.get(id) || {
      id,
      name,
      bot,
      wins: 0,
      rounds: 0,
      kos: 0,
    };
    this.entries.set(id, { ...row, c, active: true });
    this.version++;
  }

  leave(id) {
    const row = this.entries.get(id);
    if (!row) return;
    if (!row.rounds && !row.kos) this.entries.delete(id);
    else row.active = false;
    this.version++;
  }

  clear() {
    this.entries.clear();
    this.version++;
  }

  knockout(id) {
    const row = this.entries.get(id);
    if (row) {
      row.kos++;
      this.version++;
    }
  }

  roundWon(id, matchWon) {
    const row = this.entries.get(id);
    row.rounds++;
    if (matchWon) row.wins++;
    this.version++;
  }

  ranked() {
    const compare = (a, b) =>
      b.wins - a.wins || b.rounds - a.rounds || b.kos - a.kos;
    const rows = [...this.entries.values()].sort(compare);
    let rank = 1;
    return rows.map((row, i) => {
      if (i && compare(rows[i - 1], row)) rank = i + 1;
      return { ...row, rank };
    });
  }
}

module.exports = Standings;
