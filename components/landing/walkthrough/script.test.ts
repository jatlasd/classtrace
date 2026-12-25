import { describe, expect, it } from "vitest";
import { CARD, carriedAt, isInHand, PAGE, SCREENS, SCRIPT, stationAt, STATIONS, TAG, walkedAt } from "./script";

const times = Array.from({ length: SCREENS * 50 + 1 }, (_, i) => i / 50);
const during = ([from, to]: readonly [number, number]) => times.filter((time) => time >= from && time <= to);
const things = { card: CARD, tag: TAG, page: PAGE };
const inHand = (time: number) => Object.entries(things).filter(([, stops]) => isInHand(stops, time)).map(([name]) => name);

describe("the walk through the app", () => {
  it("only ever walks on, and stands still at each station", () => {
    for (let i = 1; i < times.length; i++) expect(walkedAt(times[i])).toBeGreaterThanOrEqual(walkedAt(times[i - 1]));
    STATIONS.forEach(({ id, at }, index) => {
      expect(walkedAt(at)).toBe(index);
      expect(stationAt(at)).toBe(id);
    });
    expect(walkedAt(SCREENS)).toBe(STATIONS.length - 1);
  });

  it("has whatever goes to the next station firmly in its trunk on the way", () => {
    const loads = [["card", SCRIPT.toReview], ["card", SCRIPT.toTimeline], ["tag", SCRIPT.toExplore], ["page", SCRIPT.toReport]] as const;
    for (const [name, [from, to]] of loads) {
      for (const time of during([from + 0.04, to - 0.08])) {
        expect(inHand(time)).toEqual([name]);
        expect(carriedAt(things[name], time).held).toBe(1);
      }
    }
  });

  it("keeps its trunk off the note while the teacher writes, rewords and approves it", () => {
    for (const time of [...during(SCRIPT.typing), ...during([SCRIPT.rewording[0], SCRIPT.approved + 0.05])]) {
      expect(inHand(time)).toEqual([]);
      expect(carriedAt(CARD, time).held).toBe(0);
    }
  });

  it("leaves everything where it belongs", () => {
    expect(carriedAt(CARD, 0)).toEqual({ slot: "capture", held: 0 });
    expect(carriedAt(CARD, SCRIPT.approved)).toEqual({ slot: "review", held: 0 });
    expect(carriedAt(CARD, SCREENS)).toEqual({ slot: "timeline", held: 0 });
    expect(carriedAt(TAG, SCREENS)).toEqual({ slot: "applied", held: 0 });
    expect(carriedAt(PAGE, SCREENS)).toEqual({ slot: "report", held: 0 });
  });
});
