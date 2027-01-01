import RelatedServices from '@/components/RelatedServices';
import { useParams, useLocation } from "wouter";
import { Helmet } from "react-helmet-async";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ChevronLeft, Star, Sparkles, Zap, Briefcase, Activity, Heart, Quote, ScrollText, TrendingUp, Shield, ChevronDown, ChevronUp } from "lucide-react";
import { Link } from "wouter";
import { shareContent } from "@/lib/share";
import { autoLinkKeywordsToJSX } from "@/lib/auto-link-keywords";
import { LinkedText } from '@/hooks/useLinkedText';

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { calculateSaju, SajuResult, generateFortuneDetails, STEM_ELEMENTS, BRANCH_ELEMENTS } from "@/lib/saju";
import { convertToSolarDate } from "@/lib/lunar-converter";
import SajuChart from "@/components/SajuChart";
import LuckyItems from "@/components/LuckyItems";
import SajuGlossary from "@/components/SajuGlossary";
import YearlyFortuneContent from "@/components/YearlyFortuneContent";
import SajuGuide from "@/components/SajuGuide";
import { iljuData } from "@/lib/ilju-data";
import { convertToHanja } from "@/lib/hanja-converter";
import FortuneShareCard from "@/components/FortuneShareCard";
import { trackEvent, trackCustomEvent } from "@/lib/ga4";
import { YearlyFortuneSchema } from "@/components/YearlyFortuneSchema";
import { generateYearlyFortune } from "@/lib/fortune-templates";
import { FORTUNE_YEAR_TEXT, FORTUNE_YEAR_GANJI_TEXT, getMonthlyTheme } from "@/lib/yearly-fortune-data";
import {
  STEM_READINGS,
  BRANCH_READINGS,
  ELEMENT_READINGS,
  ELEMENT_KOREAN,
  withReading,
  pillarReading,
  STEM_PERSONALITY,
  TEN_GOD_MEANINGS,
  analyzeElementBalance,
  getElementRelation,
} from "@/lib/saju-reading";

// 신년운세 생성기 반환 타입
// 스키마와 화면 상태가 동일한 데이터 모델을 사용하도록 고정한다.
type YearlyFortuneResult = ReturnType<typeof generateYearlyFortune>;

// 월별 운세 생성 함수 (연도별 문구는 yearly-fortune-data.ts에서 관리)
function generateMonthlyFortune(saju: SajuResult): { month: number; title: string; content: string; score: number; color: string }[] {
  const themes = getMonthlyTheme(saju.dayPillar.stem);
  const months = [];
  const colors = ['from-red-500', 'from-orange-500', 'from-yellow-500', 'from-green-500', 'from-blue-500', 'from-indigo-500'];

  for (let i = 0; i < 12; i++) {
    months.push({
      month: i + 1,
      title: `${i + 1}월`,
      content: themes.themes[i],
      score: themes.scores[i],
      color: colors[i % colors.length],
    });
  }

  return months;
}

export default function YearlyFortuneDetail() {
  const params = useParams();
  const [, navigate] = useLocation();
  const birthDateStr = params.birthDate; // "1990-01-15"
  
  const [result, setResult] = useState<SajuResult | null>(null);
  const [fortune, setFortune] = useState<YearlyFortuneResult | null>(null);
  const [extraInfo, setExtraInfo] = useState<any>(null);
  const [monthlyFortune, setMonthlyFortune] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      // 생년월일 파싱
      if (!birthDateStr) {
        setError('생년월일이 없습니다.');
        setLoading(false);
        return;
      }
      const dateStr = birthDateStr;
      const [year, month, day] = dateStr.split('-').map(Number);
      
      // 유효성 검사
      if (!year || !month || !day || month < 1 || month > 12 || day < 1 || day > 31) {
        setError('유효하지 않은 생년월일입니다.');
        setLoading(false);
        return;
      }
      
      // convertToSolarDate를 사용하여 음력->양력 변환
      // YearlyFortune.tsx와 동일한 로직 적용
      const date = convertToSolarDate(dateStr, '12:00', 'solar', false);
      
      // 사주 계산 (성별 미지정 - 기본값 'male')
      const sajuResult = calculateSaju(date, 'male');
      setResult(sajuResult);
      
      // 운세 생성
      const fortune = generateYearlyFortune(sajuResult);
      setFortune(fortune);
      
      // 추가 정보
      const details = generateFortuneDetails(sajuResult);
      setExtraInfo(details);
      
      // 월별 운세
      const monthly = generateMonthlyFortune(sajuResult);
      setMonthlyFortune(monthly);
      
      // GA4 추적
      trackCustomEvent("view_fortune_detail", {
        fortune_type: "올해운세",
      });
      
      setLoading(false);
    } catch (err) {
      console.error('Error calculating saju:', err);
      setError('사주 계산 중 오류가 발생했습니다.');
      setLoading(false);
    }
  }, [birthDateStr]);

  if (loading) {
    return (
      <div className="mu-subpage-screen min-h-screen bg-background text-foreground pb-16 relative antialiased flex items-center justify-center">
        <div className="text-center">
          <Sparkles className="w-12 h-12 animate-spin mx-auto mb-4 text-primary" />
          <p>운세를 계산 중입니다...</p>
        </div>
      </div>
    );
  }

  if (error || !result || !fortune) {
    return (
      <div className="mu-subpage-screen min-h-screen bg-background text-foreground pb-16 relative antialiased">
        <div className="mu-service-main container mx-auto px-4 py-8">
          <Link href="/yearly-fortune">
            <Button variant="ghost" size="sm" className="mb-4">
              <ChevronLeft className="w-4 h-4 mr-2" />
              돌아가기
            </Button>
          </Link>
          <Card className="border-destructive">
            <CardContent className="pt-6">
              <p className="text-destructive">{error || '오류가 발생했습니다.'}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  const zodiacSign = BRANCH_READINGS[result.dayPillar.branch] || '미상';
  const zodiacAnimal = ({
    '子': '쥐', '丑': '소', '寅': '호랑이', '卯': '토끼', '辰': '용', '巳': '뱀',
    '午': '말', '未': '양', '申': '원숭이', '酉': '닭', '戌': '개', '亥': '돼지',
  } as Record<string, string>)[result.dayPillar.branch] || zodiacSign;
  const dayElement = STEM_ELEMENTS[result.dayPillar.stem];
  const elementKorean = ELEMENT_KOREAN[dayElement] || dayElement;

  return (
    <div className="mu-subpage-screen min-h-screen bg-background text-foreground pb-16 relative antialiased">
      <Helmet>
        <title>{birthDateStr ? `${birthDateStr.split('-')[0]}년생 ${FORTUNE_YEAR_TEXT} 신년운세 | 무운사주` : `${FORTUNE_YEAR_TEXT} 신년운세 결과 | 무운사주`}</title>
        <meta name="description" content={birthDateStr ? `${birthDateStr.split('-')[0]}년생의 ${FORTUNE_YEAR_GANJI_TEXT} 신년운세 분석 결과입니다. 월별 운세, 재물운, 직업운, 애정운을 확인하세요.` : `${FORTUNE_YEAR_TEXT} 신년운세 분석 결과입니다.`} />
        <link rel="canonical" href="https://muunsaju.com/yearly-fortune" />
        <meta name="robots" content="noindex, follow" />
      </Helmet>
      {result && fortune && <YearlyFortuneSchema birthDate={birthDateStr!} saju={result} fortune={fortune} />}

      <div className="mu-service-main container mx-auto px-4 py-8">
        {/* 뒤로가기 버튼 */}
        <Link href="/yearly-fortune">
          <Button variant="ghost" size="sm" className="mb-4">
            <ChevronLeft className="w-4 h-4 mr-2" />
            돌아가기
          </Button>
        </Link>

        {/* 제목 */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="mb-8">
          <h1 className="text-4xl font-bold mb-2">
            {FORTUNE_YEAR_TEXT} 신년운세 결과
          </h1>
          <p className="text-lg text-muted-foreground">
            {zodiacAnimal}띠 · {elementKorean}의 기운
          </p>
        </motion.div>

        {/* 공유 카드 */}
        <FortuneShareCard
          type="yearly"
          result={result}
          userName={`${zodiacAnimal}띠`}
        />

        {/* 사주 차트 */}
        <SajuChart result={result} />

        {/* 운세 내용 */}
        <YearlyFortuneContent />

        {/* 월별 운세 */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              📅 {FORTUNE_YEAR_TEXT} 월별 운세
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {monthlyFortune.map((month) => (
                <motion.div
                  key={month.month}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: month.month * 0.05 }}
                >
                  <Card className="h-full">
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">{month.title}</CardTitle>
                        <div className="text-2xl font-bold text-primary">{month.score}</div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm text-muted-foreground"><LinkedText text={month.content} /></p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 길한 물건 */}
        {extraInfo && <LuckyItems result={result} />}

        {/* 사주 용어 설명 */}
        <SajuGlossary />

        {/* 가이드 */}
              <RelatedServices
        title="올해운세와 함께 보면 좋은 서비스"
        services={[
        { href: '/lifelong-saju', emoji: '🔮', label: '평생사주', description: '올해 운세의 바탕이 되는 타고난 기질까지 확인해보세요.' },
        { href: '/daily-fortune', emoji: '📅', label: '오늘의 운세', description: '연간 흐름 안에서 오늘의 구체적인 운세를 확인하세요.' },
        { href: '/fortune-dictionary', emoji: '📖', label: '운세 사전', description: '결과에 나온 사주 용어의 의미를 사전에서 찾아보세요.' },
        { href: '/compatibility', emoji: '💞', label: '궁합', description: '올해의 인연운과 함께 궁합도 분석해보세요.' },
        ]}
      />
        <SajuGuide userName="" />
      </div>
    </div>
  );
}
