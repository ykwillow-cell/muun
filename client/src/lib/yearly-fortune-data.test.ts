import { describe, expect, it } from "vitest";
import {
  CURRENT_FORTUNE_YEAR,
  getDetailedYearFortune,
  getMonthlyTheme,
  getTargetFortuneYear,
  getYearSummaryParagraphs,
} from "./yearly-fortune-data";
import { getYearGanji } from "./tojeong";
import { TOJEONG_TABLE } from "./tojeong-data";

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];

describe("getYearGanji", () => {
  it("연도별 간지를 60갑자 순서대로 계산한다", () => {
    expect(getYearGanji(1984)).toBe("甲子");
    expect(getYearGanji(2026)).toBe("丙午");
    expect(getYearGanji(2027)).toBe("丁未");
    expect(getYearGanji(2028)).toBe("戊申");
  });

  it("토정비결 표에 올해 간지의 태세수가 있다", () => {
    expect(TOJEONG_TABLE[getYearGanji(CURRENT_FORTUNE_YEAR.year)]?.tae).toBeTypeOf("number");
  });
});

describe("getTargetFortuneYear", () => {
  it("11월부터는 다음 해를 기준으로 삼는다", () => {
    expect(getTargetFortuneYear(new Date(2027, 0, 1))).toBe(2027);
    expect(getTargetFortuneYear(new Date(2027, 9, 31))).toBe(2027);
    expect(getTargetFortuneYear(new Date(2027, 10, 1))).toBe(2028);
  });
});

describe("신년운세 연도 데이터", () => {
  it("연도 표기와 간지가 서로 맞는다", () => {
    expect(getYearGanji(CURRENT_FORTUNE_YEAR.year)).toBe(CURRENT_FORTUNE_YEAR.ganji);
    expect(CURRENT_FORTUNE_YEAR.label).toContain(`${CURRENT_FORTUNE_YEAR.year}년`);
  });

  it.each(STEMS)("%s 일간에 요약·상세·월별 문구가 모두 있다", (stem) => {
    expect(getYearSummaryParagraphs(stem).length).toBeGreaterThan(0);

    const detailed = getDetailedYearFortune(stem);
    for (const text of Object.values(detailed)) {
      expect(text.length).toBeGreaterThan(50);
      expect(text).not.toMatch(/2026|병오|丙午|붉은 말/);
    }

    const monthly = getMonthlyTheme(stem);
    expect(monthly.themes).toHaveLength(12);
    expect(monthly.scores).toHaveLength(12);
  });

  it("정임합 문장은 임수(壬) 일간에게만 나온다", () => {
    expect(getDetailedYearFortune("壬").yearAnalysis).toContain("정임합");
    expect(getDetailedYearFortune("癸").yearAnalysis).not.toContain("정임합");
  });
});
