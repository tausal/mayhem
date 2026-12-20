// One board per server process. Browser IDs stay private to the server.
class Standings {
  entries = new Map();
  version = 0;

  join({ id, name, c, bot = false }, browserId) {
    const owner = bot
      ? "bot"
      : browserId
        ? "browser:" + browserId
        : "socket:" + id;
    // A tab can switch pilots without overwriting its previous results.
    const previous = this.entries.get(id);
    if (previous) {
      this.entries.set(Symbol(), { ...previous, id: null });
      this.entries.delete(id);
    }
    let row = { wins: 0, rounds: 0, kos: 0 };
    for (const [key, entry] of this.entries) {
      if (!entry.active && entry.owner === owner && entry.name === name) {
        row = entry;
        this.entries.delete(key);
        break;
      }
    }
    this.entries.set(id, { ...row, id, owner, name, bot, c, active: true });
    this.version++;
  }

  markPlaying(players) {
    for (const player of players) this.entries.get(player.id).played = true;
  }

  leave(id) {
    const row = this.entries.get(id);
    if (!row) return;
    if (!row.played && !row.rounds && !row.kos) this.entries.delete(id);
    else row.active = false;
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
      const { owner, played, ...publicRow } = row;
      return { ...publicRow, rank };
    });
  }
}

module.exports = Standings;
