import { useState, useEffect } from "react";
import { CURRENT_FORTUNE_YEAR, FORTUNE_YEAR_TEXT, FORTUNE_YEAR_GANJI_TEXT } from "@/lib/yearly-fortune-data";
import RelatedServices from '@/components/RelatedServices';
import { useCanonical } from '@/lib/use-canonical';
import { Helmet } from "react-helmet-async";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion } from "framer-motion";
import { ChevronLeft, Share2, Sparkles, User, BookOpen, Info, Calendar, ScrollText, RefreshCw, Star } from "lucide-react";
import DatePickerInput from "@/components/DatePickerInput";
import { Link } from "wouter";
import { shareContent } from "@/lib/share";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { calculateTojeong } from "@/lib/tojeong";
import { getTojeongReading, type TojeongTag } from "@/lib/tojeong-reading";
import { convertToSolarDate } from "@/lib/lunar-converter";
import TojeongContent from "@/components/TojeongContent";
import RecommendedContent from "@/components/RecommendedContent";
import { getHeroBirthForForm, isHeroBirthFresh } from "@/lib/user-birth";

// 폼 스키마 정의 (태어난 시간 제외)
const formSchema = z.object({
  name: z.string().min(1, "이름을 입력해주세요"),
  gender: z.enum(["male", "female"]),
  birthDate: z.string().min(1, "생년월일을 입력해주세요"),
  calendarType: z.enum(["solar", "lunar"]),
  isLeapMonth: z.boolean().default(false),
});

type FormInput = z.input<typeof formSchema>;
type FormValues = z.output<typeof formSchema>;

// 월별 운세 꼬리표 색: 길운은 보라, 평탄은 회색, 주의는 주황
const TAG_STYLES: Record<TojeongTag, string> = {
  '길운': 'bg-[#6B5FFF]/10 text-[#6B5FFF] border-[#6B5FFF]/20',
  '평탄': 'bg-[#F2F4F6] text-[#4E5968] border-black/[0.06]',
  '주의': 'bg-[#FFF4E5] text-[#C2410C] border-[#FDBA74]/40',
};

export default function Tojeong() {
  useCanonical('/tojeong');

  const [result, setResult] = useState<any>(null);
  const [initialLoadDone, setInitialLoadDone] = useState(false);
  
  const form = useForm<FormInput, unknown, FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      gender: "male",
      birthDate: "",
      calendarType: "lunar", // 음력 기본값
      isLeapMonth: false,
    },
  });

  // 생년월일·성별·음양력 변경 시 기존 결과 초기화
  const watchedBirthDate = form.watch("birthDate");
  const watchedGender = form.watch("gender");
  const watchedCalendarType = form.watch("calendarType");
  useEffect(() => {
    if (!initialLoadDone) return;
    setResult(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedBirthDate, watchedGender, watchedCalendarType]);

  useEffect(() => {
    // muun_user_birth가 최근(5분 이내) 저장된 경우 메인화면 입력값 우선 적용
    const heroBirth = getHeroBirthForForm();
    if (heroBirth && isHeroBirthFresh()) {
      form.setValue("birthDate", heroBirth.birthDate);
      form.setValue("calendarType", heroBirth.calendarType);
      setTimeout(() => setInitialLoadDone(true), 100);
      return;
    }
    const savedData = localStorage.getItem("muun_user_data");
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        const { birthTime, ...rest } = parsed;
        form.reset({
          ...form.getValues(),
          ...rest,
          birthDate: /^\d{4}-\d{2}-\d{2}$/.test(rest.birthDate) ? rest.birthDate : form.getValues().birthDate || "",
        });
        setTimeout(() => setInitialLoadDone(true), 100);
        return;
      } catch {}
    }
    if (heroBirth) {
      form.setValue("birthDate", heroBirth.birthDate);
      form.setValue("calendarType", heroBirth.calendarType);
    }
    setTimeout(() => setInitialLoadDone(true), 100);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSubmit = (data: FormValues) => {
    localStorage.setItem("muun_user_data", JSON.stringify(data));
        // 생년월일 데이터 표준화 (YYYY.MM.DD, YYYY/MM/DD 등 -> YYYY-MM-DD)
    let birthDateStr = data.birthDate;
    if (typeof birthDateStr === 'string') {
      birthDateStr = birthDateStr.replace(/[\.\/]/g, '-').replace(/\s/g, '');
      if (/^\d{8}$/.test(birthDateStr)) {
        birthDateStr = `${birthDateStr.substring(0, 4)}-${birthDateStr.substring(4, 6)}-${birthDateStr.substring(6, 8)}`;
      }
    }
    
    // 숫자 추출 및 유효성 체크
    const dateParts = String(birthDateStr).match(/\d+/g);
    let finalDateStr = "2000-01-01";
    if (dateParts && dateParts.length >= 3) {
      finalDateStr = `${dateParts[0]}-${dateParts[1].padStart(2, '0')}-${dateParts[2].padStart(2, '0')}`;
    }

    const date = convertToSolarDate(finalDateStr, "12:00", data.calendarType, data.isLeapMonth);
    const tojeongResult = calculateTojeong(date, CURRENT_FORTUNE_YEAR.year);
    const reading = getTojeongReading(tojeongResult.upper, tojeongResult.middle, tojeongResult.lower);
    
    setResult({
      ...tojeongResult,
      reading,
      name: data.name
    });
    
    window.scrollTo(0, 0);
  };

  const commonMaxWidth = "w-full";

  if (!result) {
    return (
      <>
        <Helmet>
          <title>{`${FORTUNE_YEAR_TEXT} 무료 토정비결 - ${CURRENT_FORTUNE_YEAR.ganjiKorean}년 한 해 운세 | 무운사주`}</title>
          <meta name="description" content={`이지함 선생의 원문 괘 계산법으로 보는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 토정비결. 회원가입·개인정보 저장 없이 한 해의 흐름을 100% 무료로 확인하세요.`} />
        <meta name="keywords" content={`토정비결, 무료토정비결, ${CURRENT_FORTUNE_YEAR.year}년토정비결, ${CURRENT_FORTUNE_YEAR.ganjiKorean}년토정비결, 무료운세, 한해운세, 토정비결무료`} />
        <link rel="canonical" href="https://muunsaju.com/tojeong" />
          <meta property="og:title" content={`${FORTUNE_YEAR_TEXT} 무료 토정비결 - 회원가입 없이 한 해 운세 확인 | 무운사주`} />
          <meta property="og:description" content={`이지함 선생의 원문 괘 계산법으로 보는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 토정비결. 회원가입·개인정보 저장 없이 한 해의 흐름을 100% 무료로 확인하세요.`} />
                <meta property="og:image" content="https://muunsaju.com/images/horse_mascot.png" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content="무운 (MuUn)" />
        <meta property="og:locale" content="ko_KR" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://muunsaju.com/images/horse_mascot.png" />
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "홈", "item": "https://muunsaju.com" },
              { "@type": "ListItem", "position": 2, "name": "토정비결", "item": "https://muunsaju.com/tojeong" }
            ]
          })}
        </script>
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Service",
            "name": `${FORTUNE_YEAR_TEXT} 무료 토정비결`,
            "description": `이지함 선생의 원문 괘 계산법으로 보는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 토정비결`,
            "provider": { "@type": "Organization", "name": "무운 (MuUn)", "url": "https://muunsaju.com" },
            "url": "https://muunsaju.com/tojeong",
            "serviceType": "토정비결 운세",
            "areaServed": "KR",
            "isAccessibleForFree": true,
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "KRW" }
          })}
        </script>
</Helmet>
      <div className="mu-subpage-screen min-h-screen bg-[#F5F4F8] text-foreground pb-16 antialiased">

        <header className="mu-subpage-header sticky top-[82px] z-50 bg-white border-b border-black/[0.06]">
          <div className="w-full px-4 h-14 flex items-center">
            <Link href="/">
              <Button variant="ghost" className="mr-2 text-[#191F28] hover:bg-black/[0.06] -ml-2 flex items-center gap-1 text-sm font-medium">
                <ChevronLeft className="h-5 w-5" />
                <span>홈</span>
              </Button>
            </Link>
            <h2 className="text-base font-bold text-[#191F28]">무료 토정비결</h2>
          </div>
        </header>

        <main className="mu-service-main relative z-10 w-full px-4 py-5">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className={`${commonMaxWidth} space-y-5`}
          >
            {/* Hero Section - 컴팩트하게 */}
            <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#6B5FFF]/20 text-[#6B5FFF] text-xs font-medium">
                <ScrollText className="w-3 h-3" />
                <span>{FORTUNE_YEAR_GANJI_TEXT} 운세</span>
              </div>
              <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#191F28]">전통 토정비결</h2>
              <p className="text-muted-foreground text-xs md:text-sm">
                이지함 선생의 원문 괘 계산법으로 한 해의 흐름을 읽어드립니다
              </p>
            </div>

            {/* Input Form Card - 컴팩트하게 */}
            <Card className="bg-white rounded-2xl shadow-sm border border-black/[0.06] overflow-hidden">
              <CardHeader className="border-b border-black/[0.06] px-4 py-3 md:px-6">
                <CardTitle className="text-[#191F28] flex items-center gap-2 text-base">
                  <div className="w-8 h-8 rounded-lg bg-[#6B5FFF]/20 flex items-center justify-center">
                    <User className="w-4 h-4 text-[#6B5FFF]" />
                  </div>
                  운세 정보 입력
                </CardTitle>
              </CardHeader>
              <CardContent className="p-4 md:p-6">
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  {/* Name & Gender Row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="name" className="text-[#191F28] text-sm font-medium flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-[#6B5FFF]" />
                        이름
                      </Label>
                      <Input
                        id="name"
                        placeholder="이름"
                        {...form.register("name")}
                        className="h-11 bg-[#F7F5F3] border-[#E8E5E0] text-[#191F28] placeholder:text-[#b0ada6] rounded-xl focus:ring-[#6B5FFF]/30 focus:border-[#6B5FFF] transition-all text-sm"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[#191F28] text-sm font-medium flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-[#6B5FFF]" />
                        성별
                      </Label>
                      <ToggleGroup
                        type="single"
                        value={form.watch("gender")}
                        onValueChange={(value) => {
                          if (value) form.setValue("gender", value as "male" | "female");
                        }}
                        className="w-full h-11 grid grid-cols-2 gap-[3px] bg-[#EDE8E8] rounded-xl p-[3px]"
                      >
                        <ToggleGroupItem
                          value="male"
                          className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#6B5FFF] data-[state=on]:shadow-sm text-[#4E5968] transition-all font-medium text-sm"
                        >
                          남성
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="female"
                          className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#6B5FFF] data-[state=on]:shadow-sm text-[#4E5968] transition-all font-medium text-sm"
                        >
                          여성
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </div>
                  </div>

                  {/* Birth Date & Calendar Type */}
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="birthDate" className="text-[#191F28] text-sm font-medium flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#6B5FFF]" />
                        생년월일
                      </Label>
                      <DatePickerInput
                        id="birthDate"
                        {...form.register("birthDate")}
                        value={form.watch("birthDate")}
                        accentColor="amber"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-[#191F28] text-sm font-medium flex items-center gap-1.5">
                        <ScrollText className="w-3.5 h-3.5 text-[#6B5FFF]" />
                        날짜 구분
                      </Label>
                      <ToggleGroup
                        type="single"
                        value={form.watch("calendarType")}
                        onValueChange={(value) => {
                          if (value) {
                            form.setValue("calendarType", value as "solar" | "lunar");
                            if (value === "solar") form.setValue("isLeapMonth", false);
                          }
                        }}
                        className="w-full h-11 grid grid-cols-2 gap-[3px] bg-[#EDE8E8] rounded-xl p-[3px]"
                      >
                        <ToggleGroupItem
                          value="solar"
                          className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#6B5FFF] data-[state=on]:shadow-sm text-[#4E5968] transition-all font-medium text-sm"
                        >
                          양력
                        </ToggleGroupItem>
                        <ToggleGroupItem
                          value="lunar"
                          className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#6B5FFF] data-[state=on]:shadow-sm text-[#4E5968] transition-all font-medium text-sm"
                        >
                          음력
                        </ToggleGroupItem>
                      </ToggleGroup>
                    </div>
                  </div>

                  {/* 윤달 여부 (음력일 때만 표시) */}
                  {form.watch("calendarType") === "lunar" && (
                    <div className="flex items-center gap-2 px-1">
                      <label className="flex items-center gap-2 cursor-pointer group">
                        <Checkbox
                          checked={form.watch("isLeapMonth") || false}
                          onCheckedChange={(checked) => form.setValue("isLeapMonth", checked === true)}
                          className="data-[state=checked]:bg-[#6B5FFF] data-[state=checked]:border-[#6B5FFF]"
                        />
                        <span className="text-sm text-[#191F28] group-hover:text-[#6B5FFF] transition-colors">윤달(Leap Month)인 경우 체크</span>
                      </label>
                    </div>
                  )}

                  {/* Info Box */}
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-[#6B5FFF]/5 border border-[#6B5FFF]/10">
                    <Info className="w-3.5 h-3.5 text-[#6B5FFF] mt-0.5 flex-shrink-0" />
                    <p className="text-xs text-[#4E5968] leading-relaxed">
                      토정비결은 전통적으로 <strong className="text-[#6B5FFF]">음력 생일</strong>을 기준으로 할 때 가장 정확합니다.
                    </p>
                  </div>

                  {/* Submit Button */}
                  <Button 
                    type="submit" 
                    style={{ background: 'linear-gradient(135deg, #6B5FFF, #4F46E5)' }}
                    className="w-full h-12 text-white font-bold text-sm rounded-xl shadow-sm transition-all hover:opacity-90 active:scale-[0.98]"
                  >
                    <ScrollText className="w-4 h-4 mr-2" />
                    {FORTUNE_YEAR_TEXT} 토정비결 보기
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Feature Cards - 더 컴팩트하게 */}
            <div className="grid grid-cols-3 gap-2 md:gap-3">
              <Card className="bg-white border border-black/[0.06] rounded-xl shadow-sm">
                <CardContent className="p-2.5 md:p-3 text-center space-y-1">
                  <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-[#6B5FFF]/10 flex items-center justify-center mx-auto">
                    <ScrollText className="w-4 h-4 text-[#6B5FFF]" />
                  </div>
                  <p className="text-xs font-medium text-[#191F28]">144괴 해석</p>
                </CardContent>
              </Card>
              <Card className="bg-white border border-black/[0.06] rounded-xl shadow-sm">
                <CardContent className="p-2.5 md:p-3 text-center space-y-1">
                  <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-yellow-500/10 flex items-center justify-center mx-auto">
                    <Calendar className="w-4 h-4 text-yellow-500" />
                  </div>
                  <p className="text-xs font-medium text-[#191F28]">월별 운세</p>
                </CardContent>
              </Card>
              <Card className="bg-white border border-black/[0.06] rounded-xl shadow-sm">
                <CardContent className="p-2.5 md:p-3 text-center space-y-1">
                  <div className="w-8 h-8 md:w-9 md:h-9 rounded-lg bg-orange-500/10 flex items-center justify-center mx-auto">
                    <BookOpen className="w-4 h-4 text-orange-500" />
                  </div>
                  <p className="text-xs font-medium text-[#191F28]">전통 해석</p>
                </CardContent>
              </Card>
            </div>

            {/* SEO 콘텐츠 */}
            <TojeongContent />
          </motion.div>
        </main>
      </div>
      </>
    );
  }

  return (
    <>
      <Helmet>
        <title>{`${FORTUNE_YEAR_TEXT} 토정비결 결과 | 무운사주`}</title>
        <meta name="description" content={`전통 방식에 따른 ${FORTUNE_YEAR_TEXT} 토정비결 분석 결과입니다. 한 해의 흐름과 월별 상세 운세를 확인하세요.`} />
        <meta property="og:title" content={`${FORTUNE_YEAR_TEXT} 무료 토정비결 - 회원가입 없이 한 해 운세 확인 | 무운사주`} />
        <meta property="og:description" content={`이지함 선생의 원문 괘 계산법으로 보는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 토정비결. 회원가입·개인정보 저장 없이 한 해의 흐름을 100% 무료로 확인하세요.`} />
        <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
      </Helmet>
    <div className="mu-subpage-screen min-h-screen bg-[#F5F4F8] text-foreground pb-16 antialiased">
      {/* 토정비결은 원래 삼주(연,월,일)만 사용하므로 안내 라벨 표시 */}
      <div className="bg-[#6B5FFF]/10 border-b border-[#6B5FFF]/20 py-2 px-4 relative z-50">
        <p className="text-xs text-[#6B5FFF] text-center font-medium">
          전통 방식에 따른 연, 월, 일(삼주) 분석 결과입니다
        </p>
      </div>

      <header className="mu-subpage-header sticky top-[82px] z-50 bg-white border-b border-black/[0.06]">
        <div className="w-full px-4 h-14 flex items-center justify-between">
          <div className="flex items-center">
            <Button variant="ghost" className="mr-2 text-[#191F28] hover:bg-black/[0.06] -ml-2 flex items-center gap-1 text-sm font-medium" onClick={() => setResult(null)}>
              <ChevronLeft className="h-5 w-5" />
              <span>다시입력</span>
            </Button>
            <h1 className="text-base font-bold text-[#191F28]">토정비결 결과</h1>
          </div>
          <Button 
            variant="ghost" 
            size="icon" 
            className="text-[#6B5FFF] min-w-[44px] min-h-[44px]" 
            onClick={() => shareContent({ title: '무운 토정비결', text: `나의 ${FORTUNE_YEAR_TEXT} 운세는?`, page: 'tojeong', buttonType: 'icon' })}
          >
            <Share2 className="h-5 w-5" />
          </Button>
        </div>
      </header>

      <main className="mu-service-main relative z-10 px-4 py-5">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className={`${commonMaxWidth} space-y-5 md:space-y-6`}
        >
          {/* Hero Section */}
          <div className="text-center space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#6B5FFF]/20 text-[#6B5FFF] text-xs font-medium">
              <span>{result.reading.label} · {result.reading.symbol}</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-[#191F28]">{FORTUNE_YEAR_TEXT} 토정비결 결과</h2>
            <p className="text-[#4E5968] text-sm md:text-base font-medium">{result.reading.title}</p>
          </div>

          {/* 한 해 총평 */}
          <Card className="bg-white border border-black/[0.06] rounded-xl overflow-hidden">
            <CardContent className="p-4 md:p-5 space-y-3">
              <h3 className="text-base font-bold text-[#191F28]">한 해 총평</h3>
              {result.reading.summary.map((line: string) => (
                <p key={line} className="text-[#4E5968] leading-relaxed text-sm">{line}</p>
              ))}
              <p className="text-sm leading-relaxed text-[#191F28] bg-[#6B5FFF]/5 border border-[#6B5FFF]/15 rounded-lg px-3 py-2">
                <strong className="text-[#6B5FFF]">올해의 조언</strong> {result.reading.advice}
              </p>
            </CardContent>
          </Card>

          {/* 월별 운세 타임라인 */}
          <section className="space-y-4">
            <div className="flex items-center gap-2 border-b border-black/10 pb-3">
              <div className="w-8 h-8 rounded-lg bg-[#6B5FFF]/20 flex items-center justify-center">
                <Calendar className="w-4 h-4 text-[#6B5FFF]" />
              </div>
              <h3 className="text-base font-bold text-[#191F28]">월별 상세 운세</h3>
              <span className="ml-auto text-xs text-[#8B95A1]">음력 기준</span>
            </div>
            
            <div className="relative border-l-2 border-black/10 ml-3 pl-5 space-y-4">
              {result.reading.monthly.map((item: { month: number; tag: TojeongTag; content: string }) => (
                <motion.div 
                  key={item.month} 
                  initial={{ opacity: 0, x: -20 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  className="relative"
                >
                  <div className="absolute -left-[27px] top-0 w-3 h-3 rounded-full bg-[#6B5FFF] border-3 border-background shadow-[0_0_10px_rgba(245,158,11,0.5)]" />
                  <Card className="bg-white border border-black/[0.06] rounded-xl overflow-hidden hover:shadow-md transition-all duration-300 group">
                    <CardContent className="p-3 md:p-4">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-base font-bold text-[#6B5FFF] group-hover:scale-110 transition-transform origin-left">{item.month}월</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold border ${TAG_STYLES[item.tag]}`}>{item.tag}</span>
                      </div>
                      <p className="text-[#4E5968] leading-relaxed text-xs md:text-sm">{item.content}</p>
                    </CardContent>
                  </Card>
                </motion.div>
              ))}
            </div>
          </section>

          {/* Quote Card */}
          <Card className="bg-[#6B5FFF]/5 border-[#6B5FFF]/20 rounded-xl overflow-hidden">
            <CardContent className="p-4 md:p-6 text-center">
              <p className="text-[#4E5968] italic text-xs md:text-sm leading-relaxed">
                "운명은 정해진 것이 아니라, 스스로 만들어가는 것입니다. 
                오늘의 지혜를 바탕으로 더 나은 내일을 설계하시기 바랍니다."
              </p>
            </CardContent>
          </Card>

          {/* Action Buttons */}
          <div className="space-y-2 pt-2">
            {/* 신년운세 배너 */}
            <a href="/yearly-fortune" className="rounded-2xl p-4 flex items-center gap-4 block" style={{ background: 'linear-gradient(135deg, #2D1B5E, #1A0F3C)' }}>
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
                <Star className="w-5 h-5 text-yellow-300" />
              </div>
              <div className="flex-1">
                <p className="text-xs text-white/60 mb-0.5">올해의 운을 미리 확인하려면</p>
                <p className="text-sm font-bold text-white">{FORTUNE_YEAR_TEXT} 신년운세 바로가기</p>
              </div>
              <ChevronLeft className="w-4 h-4 text-white/40 rotate-180" />
            </a>
            <div className="flex gap-2">
              <Button
                className="flex-1 h-11 font-bold text-sm rounded-xl text-white"
                style={{ background: 'linear-gradient(135deg, #6B5FFF, #4F46E5)' }}
                onClick={() => shareContent({ title: '무운 토정비결', text: `나의 ${FORTUNE_YEAR_TEXT} 운세는?`, page: 'tojeong', buttonType: 'text_button' })}
              >
                <Share2 className="w-4 h-4 mr-2" />
                결과 공유
              </Button>
              <Button
                variant="outline"
                className="flex-1 h-11 font-medium text-sm rounded-xl border-[#E8E5E0] text-[#191F28]"
                onClick={() => setResult(null)}
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                다시보기
              </Button>
            </div>
          </div>          <RecommendedContent />
        </motion.div>
      </main>
    </div>
    </>
  );
}
