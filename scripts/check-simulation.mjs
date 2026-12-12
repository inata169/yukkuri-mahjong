// Run a deterministic sample at each decision, independently from the live game.
import assert from "node:assert/strict";
import { Session } from "../src/game/engine.js";
import { position, sample, unseen, rollout } from "../src/game/simulation.js";
import { pcg32 } from "../src/game/random.js";
const stats = {
  matches: 0,
  rounds: 0,
  positions: 0,
  rollouts: 0,
  riichi: 0,
  kan: 0,
  meld: 0,
};
for (let seed = 0; seed < 12; seed++) {
  const styles =
    seed % 2 ? ["attack", "guard", "fast"] : ["balanced", "value", "standard"];
  const session = new Session(
    { styles, level: (seed % 5) + 1, length: seed % 4 === 0 ? 2 : 1 },
    "normal",
    { seed },
  );
  const next = pcg32(seed, 200);
  for (let step = 0; !session.finished; step++) {
    assert.ok(step < 20000);
    const options = session.actions().filter((a) => a.kind === "discard");
    if (options.length) {
      const pos = position(session.me),
        pool = unseen(pos),
        draw = sample(pos, pool, next);
      assert.deepEqual(
        [...draw.hands.flat(), ...draw.wall].sort(),
        [...pool, ...pos.dora].sort(),
      );
      const copy = JSON.stringify(draw);
      for (const a of options.slice(0, 2)) {
        const result = rollout(pos, draw, a.tile);
        assert.ok(
          Number.isInteger(result.net) &&
            result.net % 100 === 0 &&
            !(result.win && result.loss),
        );
        stats.rollouts++;
      }
      assert.equal(JSON.stringify(draw), copy);
      if (pos.ready.some(Boolean)) stats.riichi++;
      if (pos.melds.flat().length) stats.meld++;
      if (pos.melds.flat().some((m) => m.match(/\d/g).length === 4))
        stats.kan++;
      stats.positions++;
    }
    session.step(null, { record: false });
  }
  stats.matches++;
  stats.rounds += session.game._paipu.log.length;
  assert.equal(
    session.game.model.defen.reduce((a, b) => a + b),
    100000,
  );
  assert.ok(Session.load(session.save()).finished);
  console.log(JSON.stringify(stats));
}
