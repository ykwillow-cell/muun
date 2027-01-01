import { Helmet } from "react-helmet-async";
import { FORTUNE_YEAR_TEXT } from "@/lib/yearly-fortune-data";
import { FortuneResult } from "@/lib/fortune-templates";
import { SajuResult } from "@/lib/saju";
import { BRANCH_READINGS, ELEMENT_KOREAN } from "@/lib/saju-reading";
import { STEM_ELEMENTS } from "@/lib/saju";

type YearlyFortuneData = {
  general: FortuneResult;
  wealth: FortuneResult;
  career: FortuneResult;
};

const ZODIAC_ANIMALS: Record<string, string> = {
  "子": "쥐", "丑": "소", "寅": "호랑이", "卯": "토끼", "辰": "용", "巳": "뱀",
  "午": "말", "未": "양", "申": "원숭이", "酉": "닭", "戌": "개", "亥": "돼지",
};

interface YearlyFortuneSchemaProps {
  birthDate: string; // "1990-01-15"
  saju: SajuResult;
  fortune: YearlyFortuneData;
}

/**
 * 신년운세 Schema Markup 컴포넌트
 * 
 * 생성되는 Schema:
 * 1. ArticleSchema - 운세 결과를 기사로 표현
 * 2. FAQSchema - 자주 묻는 질문
 * 3. BreadcrumbSchema - 네비게이션 구조
 */
export function YearlyFortuneSchema({ birthDate, saju, fortune }: YearlyFortuneSchemaProps) {
  const zodiacAnimal = ZODIAC_ANIMALS[saju.dayPillar.branch] || BRANCH_READINGS[saju.dayPillar.branch] || "미상";
  const dayElement = STEM_ELEMENTS[saju.dayPillar.stem];
  const elementKorean = ELEMENT_KOREAN[dayElement] || dayElement;
  const today = new Date().toISOString().split('T')[0];

  // ArticleSchema
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": `${FORTUNE_YEAR_TEXT} 신년운세 - ${zodiacAnimal}띠 ${elementKorean}의 기운`,
    "description": `${zodiacAnimal}띠의 ${FORTUNE_YEAR_TEXT} 신년운세. 총운, 재물운, 직업운, 애정운 상세 분석`,
    "image": "https://muunsaju.com/images/og-image.png",
    "datePublished": today,
    "dateModified": today,
    "author": {
      "@type": "Organization",
      "name": "무운(MUUN)",
      "url": "https://muunsaju.com"
    },
    "publisher": {
      "@type": "Organization",
      "name": "무운(MUUN)",
      "logo": {
        "@type": "ImageObject",
        "url": "https://muunsaju.com/images/muun-mark.png"
      }
    },
    "mainEntity": {
      "@type": "Thing",
      "name": "신년운세 결과",
      "description": `${zodiacAnimal}띠 ${elementKorean}의 기운으로 ${FORTUNE_YEAR_TEXT}을 맞이하는 운세`
    }
  };

  // FAQSchema
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "mainEntity": [
      {
        "@type": "Question",
        "name": `${FORTUNE_YEAR_TEXT} 총운은 어떻게 되나요?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": fortune.general.content || `${FORTUNE_YEAR_TEXT} 운세를 확인해보세요.`
        }
      },
      {
        "@type": "Question",
        "name": `${zodiacAnimal}띠의 재물운은?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": fortune.wealth.content || "재물운 정보를 확인해보세요."
        }
      },
      {
        "@type": "Question",
        "name": "직업운과 사업운은?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": fortune.career.content || "직업운 정보를 확인해보세요."
        }
      },
      {
        "@type": "Question",
        "name": "애정운과 결혼운은?",
        "acceptedAnswer": {
          "@type": "Answer",
          "text": "애정운은 자신의 일간과 올해의 오행 흐름을 함께 고려해 차분히 살펴보세요."
        }
      },
      {
        "@type": "Question",
        "name": `오행의 기운이 ${FORTUNE_YEAR_TEXT}에 어떤 영향을 미치나요?`,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": `${elementKorean}의 기운은 ${FORTUNE_YEAR_TEXT} 운세에 중요한 영향을 미칩니다. 오행의 상생과 상극 관계를 고려하여 운세를 분석했습니다.`
        }
      }
    ]
  };

  // BreadcrumbSchema
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "홈",
        "item": "https://muunsaju.com"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "신년운세",
        "item": "https://muunsaju.com/yearly-fortune"
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": "신년운세 결과",
        "item": `https://muunsaju.com/yearly-fortune/${birthDate}`
      }
    ]
  };

  return (
    <Helmet>
      {/* ArticleSchema */}
      <script type="application/ld+json">
        {JSON.stringify(articleSchema)}
      </script>

      {/* FAQSchema */}
      <script type="application/ld+json">
        {JSON.stringify(faqSchema)}
      </script>

      {/* BreadcrumbSchema */}
      <script type="application/ld+json">
        {JSON.stringify(breadcrumbSchema)}
      </script>

      {/* Open Graph 메타 태그 */}
      <meta property="og:type" content="article" />
      <meta property="og:title" content={`${FORTUNE_YEAR_TEXT} 신년운세 결과 | 무운사주`} />
      <meta property="og:description" content={`${FORTUNE_YEAR_TEXT} 신년운세 분석 결과입니다. 총운, 재물운, 직업운, 애정운 상세 분석을 확인하세요.`} />
      <meta property="og:url" content={`https://muunsaju.com/yearly-fortune/${birthDate}`} />
      <meta property="og:image" content="https://muunsaju.com/images/og-image.png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={`${FORTUNE_YEAR_TEXT} 신년운세 결과 | 무운사주`} />
      <meta name="twitter:description" content={`${FORTUNE_YEAR_TEXT} 신년운세 분석 결과를 확인해보세요.`} />
      <meta name="twitter:image" content="https://muunsaju.com/images/og-image.png" />

      {/* 추가 메타 태그 */}
      <meta name="keywords" content={`${zodiacAnimal}띠 운세, ${FORTUNE_YEAR_TEXT} 신년운세, ${elementKorean} 운세`} />
      <meta name="article:published_time" content={today} />
      <meta name="article:modified_time" content={today} />
      <meta name="article:author" content="무운(MUUN)" />
    </Helmet>
  );
}

/**
 * 평생사주 Schema Markup 컴포넌트
 */
interface LifelongSajuSchemaProps {
  birthDate: string;
  saju: SajuResult;
}

export function LifelongSajuSchema({ birthDate, saju }: LifelongSajuSchemaProps) {
  const zodiacAnimal = ZODIAC_ANIMALS[saju.dayPillar.branch] || BRANCH_READINGS[saju.dayPillar.branch] || "미상";
  const dayElement = STEM_ELEMENTS[saju.dayPillar.stem];
  const elementKorean = ELEMENT_KOREAN[dayElement] || dayElement;
  const today = new Date().toISOString().split('T')[0];

  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": `평생사주 분석 - ${zodiacAnimal}띠 ${elementKorean}의 인생`,
    "description": `${zodiacAnimal}띠의 평생 사주 분석. 성격, 재능, 운명, 길한 방향 등 상세 분석`,
    "image": "https://muunsaju.com/images/og-image.png",
    "datePublished": today,
    "dateModified": today,
    "author": {
      "@type": "Organization",
      "name": "무운(MUUN)",
      "url": "https://muunsaju.com"
    },
    "publisher": {
      "@type": "Organization",
      "name": "무운(MUUN)",
      "logo": {
        "@type": "ImageObject",
        "url": "https://muunsaju.com/images/muun-mark.png"
      }
    }
  };

  return (
    <Helmet>
      <script type="application/ld+json">
        {JSON.stringify(articleSchema)}
      </script>

      <meta property="og:type" content="article" />
      <meta property="og:title" content="평생사주 분석 결과 - 무운" />
      <meta property="og:description" content="사주팔자를 기반으로 한 평생 사주 분석 결과입니다." />
      <meta property="og:url" content={`https://muunsaju.com/lifelong-saju/${birthDate}`} />
      <meta property="og:image" content="https://muunsaju.com/images/og-image.png" />

      <meta name="keywords" content={`${zodiacAnimal}띠 사주, 평생사주, 사주 분석`} />
      <meta name="article:published_time" content={today} />
      <meta name="article:modified_time" content={today} />
      <meta name="article:author" content="무운(MUUN)" />
    </Helmet>
  );
}
