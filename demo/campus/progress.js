// Store only settled orders and the next ticket. Refreshing a result should
// never re-award a payment or discard the first delivery of the double order.
class FlightLog {
  constructor(game, storage) {
    this.game = game;
    this.storage = storage;
    this.key = "eduGame.ccps.delivery.v1";
    this.cleared = new Set();
    this.checkpoint = false;
    this.mode = "ground";
    this.canSave = !!storage;
    try {
      const data = JSON.parse(storage?.getItem(this.key) || "null");
      if (!data) return;
      if (Array.isArray(data.cleared))
        this.cleared = new Set(
          data.cleared.filter((i) => Number.isInteger(i) && i >= 1 && i <= 10),
        );
      this.checkpoint = data.checkpoint === true;
      if (Number.isSafeInteger(data.points)) game.points = data.points;
      if (Number.isSafeInteger(data.coins) && data.coins >= 0) game.coins = data.coins;
      if (data.mode === "fpv") this.mode = data.mode;
      if (Number.isInteger(data.index) && data.index >= 0 && data.index < orders.length)
        game.reset(data.index === 10 && !this.checkpoint ? 9 : data.index);
    } catch {
      this.canSave = false;
    }
  }
  save(index = this.game.index) {
    const { points, coins } = this.game;
    try {
      this.storage?.setItem(
        this.key,
        JSON.stringify({
          points,
          coins,
          index,
          mode: this.mode,
          cleared: [...this.cleared],
          checkpoint: this.checkpoint,
        }),
      );
    } catch {
      this.canSave = false;
    }
  }
  choose(level) {
    this.game.reset(level === 10 && this.checkpoint ? 10 : level - 1);
    this.save();
  }
  get nextIndex() {
    const g = this.game;
    if (g.outcome !== "success") return g.index;
    if (g.index === 8 && this.checkpoint) return 10;
    if (g.index + 1 < orders.length) return g.index + 1;
    const missing = orders.findIndex((o) => !this.cleared.has(o.level));
    return missing < 0 ? 0 : missing;
  }
  record() {
    const g = this.game;
    if (g.outcome === "success") {
      if (g.index === 9) this.checkpoint = true;
      else {
        this.cleared.add(g.order.level);
        if (g.index === 10) this.checkpoint = false;
      }
    }
    this.save(this.nextIndex);
  }
}
