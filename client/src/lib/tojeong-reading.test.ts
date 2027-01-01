import { describe, expect, it } from "vitest";
import { getTojeongReading } from "./tojeong-reading";

const ALL = Array.from({ length: 8 }, (_, u) =>
  Array.from({ length: 6 }, (_, m) => Array.from({ length: 3 }, (_, l) => [u + 1, m + 1, l + 1] as const)),
).flat(2);

describe("getTojeongReading", () => {
  it("144괘 모두 12달 풀이와 총평을 가진다", () => {
    expect(ALL).toHaveLength(144);
    for (const [u, m, l] of ALL) {
      const reading = getTojeongReading(u, m, l);
      expect(reading.label).toBe(`제 ${u}${m}${l}괘`);
      expect(reading.monthly).toHaveLength(12);
      expect(reading.monthly.map((item) => item.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
      expect(reading.summary).toHaveLength(3);
    }
  });

  it("괘가 다르면 월별 풀이도 다르다", () => {
    const sequences = new Set(ALL.map(([u, m, l]) => getTojeongReading(u, m, l).monthly.map((item) => item.content).join("|")));
    expect(sequences.size).toBe(144);
  });

  it("한 괘 안에서 같은 문장이 반복되지 않는다", () => {
    for (const [u, m, l] of ALL) {
      const contents = getTojeongReading(u, m, l).monthly.map((item) => item.content);
      expect(new Set(contents).size).toBe(12);
    }
  });
});
