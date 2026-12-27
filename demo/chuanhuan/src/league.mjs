import { roundRobin } from './round-robin-model.js';

// 名單順序就是固定隊伍。缺額保留給電腦，奇數隊時再補一支電腦隊。
export class League {
  constructor(courts, roster) {
    this.schedule = roundRobin(courts * 2, courts);
    this.roster = roster;
    this.round = 1;
    this.scores = {};
  }

  get matches() {
    return this.schedule.rounds[this.round - 1].games.map(({ court, red, blue, id }) =>
      ({ round: this.round, court, red, blue, id }));
  }

  get finished() {
    return this.matches.every(g => Object.hasOwn(this.scores, g.id));
  }

  get complete() {
    return this.finished && this.round === this.schedule.rounds.length;
  }

  summary(withScores = false) {
    const { rounds, teams, total } = this.schedule;
    return {
      round: this.round, rounds: rounds.length, teams: teams.length, total,
      done: Object.keys(this.scores).length, finished: this.finished, complete: this.complete,
      ...(withScores && { scores: { ...this.scores } }),
    };
  }

  // 每輪由下一位同學當前鋒。即使有人缺席，其餘隊員的位置也不會因報到順序而改變。
  place(name) {
    const index = this.roster.indexOf(name);
    if (index < 0) return null;
    const team = this.schedule.teams[Math.floor(index / 3)];
    const match = this.matches.find(g => g.red === team || g.blue === team);
    const position = (index % 3 - (this.round - 1) % 3 + 3) % 3;
    return { court: match.court, slot: position + (team === match.red ? 0 : 3) };
  }

  record(room) {
    const { round, id } = room.match;
    if (round !== this.round || room.state !== 'end' || Object.hasOwn(this.scores, id)) return false;
    this.scores[id] = [...room.sim.score];
    return true;
  }
}
