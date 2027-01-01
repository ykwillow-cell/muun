// Force redeploy - Fix YearlyFortune rendering
import { useState, useEffect } from "react";
import RelatedServices from '@/components/RelatedServices';
import { useCanonical } from '@/lib/use-canonical';
import { setYearlyFortuneOGTags } from '@/lib/og-tags';
import { Helmet } from "react-helmet-async";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { motion, AnimatePresence } from "framer-motion";
import { ServiceSchema } from "@/components/SchemaMarkup";
import { ChevronLeft, Star, Sparkles, User, Zap, Briefcase, Share2, Activity, Heart, Quote, ScrollText, Calendar, Clock, TrendingUp, Shield, ChevronDown, ChevronUp, RefreshCw } from "lucide-react";
import DatePickerInput from "@/components/DatePickerInput";
import { Link } from "wouter";
import { shareContent } from "@/lib/share";
import { autoLinkKeywordsToJSX } from "@/lib/auto-link-keywords";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { BirthTimeSelect } from "@/components/ui/birth-time-select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { calculateSaju, SajuResult, calculateElementBalance, generateFortuneDetails, STEM_ELEMENTS, BRANCH_ELEMENTS } from "@/lib/saju";
import { convertToSolarDate } from "@/lib/lunar-converter";
import SajuChart from "@/components/SajuChart";
import LuckyItems from "@/components/LuckyItems";
import SajuGlossary from "@/components/SajuGlossary";
import YearlyFortuneContent from "@/components/YearlyFortuneContent";
import RecommendedContent from "@/components/RecommendedContent";
import SajuGuide from "@/components/SajuGuide";
import { iljuData } from "@/lib/ilju-data";
import { convertToHanja } from "@/lib/hanja-converter";
import FortuneShareCard from "@/components/FortuneShareCard";
import { trackEvent, trackCustomEvent } from "@/lib/ga4";
import { 
 generateYearlyFortune, 
 FortuneResult 
} from "@/lib/fortune-templates";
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
import { getHeroBirthForForm, isHeroBirthFresh } from "@/lib/user-birth";
import { CURRENT_FORTUNE_YEAR, FORTUNE_YEAR_TEXT, FORTUNE_YEAR_GANJI_TEXT, getDetailedYearFortune, getMonthlyTheme, type DetailedYearFortune } from "@/lib/yearly-fortune-data";

const formSchema = z.object({
 name: z.string().optional().default(""),
 gender: z.enum(["male", "female"]),
 birthDate: z.string().min(1, "생년월일을 입력해주세요"),
 birthTime: z.string(),
 birthTimeUnknown: z.boolean().default(false),
 calendarType: z.enum(["solar", "lunar"]),
 isLeapMonth: z.boolean().default(false),
});

type FormInput = z.input<typeof formSchema>;
type FormValues = z.output<typeof formSchema>;

// 월별 운세 생성 함수 (연도별 문구는 yearly-fortune-data.ts에서 관리)
function generateMonthlyFortune(saju: SajuResult): { month: number; title: string; content: string; score: number; color: string }[] {
 const data = getMonthlyTheme(saju.dayPillar.stem);
 const months = [];
 const barColors = (score: number) => {
 if (score >= 85) return 'bg-green-500';
 if (score >= 75) return 'bg-yellow-500';
 if (score >= 70) return 'bg-orange-500';
 return 'bg-red-500';
 };

 for (let i = 0; i < 12; i++) {
 months.push({
 month: i + 1,
 title: `${i + 1}월`,
 content: data.themes[i],
 score: data.scores[i],
 color: barColors(data.scores[i]),
 });
 }
 return months;
}

// 올해 상세 해석 생성 (연도별 문구는 yearly-fortune-data.ts에서 관리)
function generateYearDetailedFortune(saju: SajuResult): DetailedYearFortune {
 return getDetailedYearFortune(saju.dayPillar.stem);
}

export default function YearlyFortune() {
 useCanonical('/yearly-fortune');
 
 useEffect(() => {
 setYearlyFortuneOGTags();
 }, []);

 const [result, setResult] = useState<SajuResult | null>(null);
 const [detailedFortune, setDetailedFortune] = useState<ReturnType<typeof generateYearDetailedFortune> | null>(null);
 const [monthlyFortune, setMonthlyFortune] = useState<ReturnType<typeof generateMonthlyFortune> | null>(null);
 const [extraInfo, setExtraInfo] = useState<any>(null);
 const [expandedMonths, setExpandedMonths] = useState<Set<number>>(new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]));
 
 const form = useForm<FormInput, unknown, FormValues>({
 resolver: zodResolver(formSchema),
 defaultValues: {
 name: "",
 gender: "male",
 birthDate: "",
 birthTime: "12:00",
 birthTimeUnknown: false,
 calendarType: "solar",
 isLeapMonth: false,
 },
 });

 // 생년월일·성별·음양력 변경 시 기존 결과 초기화
 const watchedBirthDate = form.watch("birthDate");
 const watchedGender = form.watch("gender");
 const watchedCalendarType = form.watch("calendarType");
 const [initialLoadDone, setInitialLoadDone] = useState(false);
 useEffect(() => {
 if (!initialLoadDone) return;
 setResult(null);
 setDetailedFortune(null);
 setMonthlyFortune(null);
 setExtraInfo(null);
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [watchedBirthDate, watchedGender, watchedCalendarType]);

 // 생년월일 데이터로 직접 사주 계산 (히어로 자동 진입 등)
 const autoCalculate = (data: FormValues) => {
 let birthDateStr = data.birthDate;
 if (typeof birthDateStr !== 'string') {
   birthDateStr = String(birthDateStr);
 }
 // birthDate 유효성 검사 - YYYY-MM-DD 형식이 아니면 기본값 사용
 if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDateStr)) {
   birthDateStr = "";
 }
 const [year, month, day] = birthDateStr.split('-').map(Number);
 const birthDateObj = new Date(year, month - 1, day);
 const birthDateStrForConverter = `${birthDateObj.getFullYear()}-${String(birthDateObj.getMonth() + 1).padStart(2, '0')}-${String(birthDateObj.getDate()).padStart(2, '0')}`;
 const rawTime = data.birthTimeUnknown ? "12:00" : data.birthTime;
 const time = /^\d{2}:\d{2}$/.test(rawTime) ? rawTime : "12:00";
 const date = convertToSolarDate(birthDateStrForConverter, time, data.calendarType, data.isLeapMonth);
 const sajuResult = calculateSaju(date, data.gender);
 if (!sajuResult) return;
 setResult(sajuResult);
 setExtraInfo(generateFortuneDetails(sajuResult));
 setDetailedFortune(generateYearDetailedFortune(sajuResult));
 setMonthlyFortune(generateMonthlyFortune(sajuResult));
 window.scrollTo(0, 0);
 };

 useEffect(() => {
 const heroBirth = getHeroBirthForForm();
 // muun_user_birth가 최근(5분 이내) 저장된 경우 메인화면 입력값 우선 적용
 if (heroBirth && isHeroBirthFresh()) {
 const autoData = {
 name: "",
 gender: "male" as const,
 birthDate: heroBirth.birthDate,
 calendarType: heroBirth.calendarType,
 birthTime: heroBirth.birthTime,
 birthTimeUnknown: heroBirth.birthTimeUnknown,
 isLeapMonth: false,
 };
 form.reset(autoData);
 setTimeout(() => setInitialLoadDone(true), 100);
 return;
 }
 // 저장된 데이터가 있으면 바로 결과 계산 (히어로 자세히 버튼 등)
 const savedData = localStorage.getItem("muun_user_data");
 if (savedData) {
 try {
 const parsed = JSON.parse(savedData);
 const safeData = {
 ...parsed,
 birthDate: /^\d{4}-\d{2}-\d{2}$/.test(parsed.birthDate) ? parsed.birthDate : "",
 birthTime: /^\d{2}:\d{2}$/.test(parsed.birthTime) ? parsed.birthTime : "12:00",
 };
 form.reset(safeData);
 autoCalculate(safeData);
 setTimeout(() => setInitialLoadDone(true), 100);
 return;
 } catch {}
 }
 // muun_user_data 없으면 muun_user_birth에서 pre-fill 후 자동 계산
 if (heroBirth) {
 const autoData = {
 name: "",
 gender: "male" as const,
 birthDate: heroBirth.birthDate,
 calendarType: heroBirth.calendarType,
 birthTime: heroBirth.birthTime,
 birthTimeUnknown: heroBirth.birthTimeUnknown,
 isLeapMonth: false,
 };
 form.reset(autoData);
 autoCalculate(autoData);
 setTimeout(() => setInitialLoadDone(true), 100);
 } else {
 setInitialLoadDone(true);
 }
 // eslint-disable-next-line react-hooks/exhaustive-deps
 }, []);

 const onSubmit = (data: FormValues) => {
   // 생년월일 데이터 표준화 (YYYY.MM.DD, YYYY/MM/DD 등 -> YYYY-MM-DD)
   let birthDateStr = data.birthDate;
   if (typeof birthDateStr === 'string') {
     birthDateStr = birthDateStr.replace(/[\.\/]/g, '-').replace(/\s/g, '');
     if (/^\d{8}$/.test(birthDateStr)) {
       birthDateStr = `${birthDateStr.substring(0, 4)}-${birthDateStr.substring(4, 6)}-${birthDateStr.substring(6, 8)}`;
     }
   } else {
     birthDateStr = String(birthDateStr);
   }

   // 숫자 추출 및 유효성 체크
   const dateParts = String(birthDateStr).match(/\d+/g);
   let finalDateStr = "2000-01-01";
   if (dateParts && dateParts.length >= 3) {
     finalDateStr = `${dateParts[0]}-${dateParts[1].padStart(2, '0')}-${dateParts[2].padStart(2, '0')}`;
   }

   // finalDateStr 기준으로 Date 객체 생성 (GA4 전송용)
   const [year, month, day] = finalDateStr.split('-').map(Number);
   const birthDateObj = new Date(year, month - 1, day);

 trackCustomEvent("check_fortune_result", {
 fortune_type: "올해운세",
 gender: data.gender,
 birth_date: finalDateStr,
 birth_year: birthDateObj.getFullYear(),
 birth_month: String(birthDateObj.getMonth() + 1).padStart(2, '0'),
 birth_day: String(birthDateObj.getDate()).padStart(2, '0'),
 calendar_type: data.calendarType,
 });
 localStorage.setItem("muun_user_data", JSON.stringify(data));
 const rawTime = data.birthTimeUnknown ? "12:00" : data.birthTime;
 const time = /^\d{2}:\d{2}$/.test(rawTime) ? rawTime : "12:00";
 const date = convertToSolarDate(finalDateStr, time, data.calendarType, data.isLeapMonth);
 console.log('[YearlyFortune] convertToSolarDate result:', date);
 const sajuResult = calculateSaju(date, data.gender);
 console.log('[YearlyFortune] calculateSaju result:', sajuResult);
 console.log('[YearlyFortune] dayPillar:', sajuResult?.dayPillar);
 setResult(sajuResult);
 window.scrollTo(0, 0);

 const details = generateFortuneDetails(sajuResult);
 setExtraInfo(details);
 
 const detailed = generateYearDetailedFortune(sajuResult);
 setDetailedFortune(detailed);
 
 const monthly = generateMonthlyFortune(sajuResult);
 setMonthlyFortune(monthly);
 };

 const toggleMonth = (month: number) => {
 setExpandedMonths(prev => {
 const next = new Set(prev);
 if (next.has(month)) next.delete(month);
 else next.add(month);
 return next;
 });
 };

 const commonMaxWidth = "w-full";

 if (!result) {
 return (
 <>
 <Helmet>
 <title>{`${FORTUNE_YEAR_TEXT} 무료 신년운세 - ${CURRENT_FORTUNE_YEAR.ganjiKorean}년 운세 | 무운사주`}</title>
 <meta name="description" content={`회원가입·개인정보 저장 없이 확인하는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 신년운세. 월별 운세, 재물운, 직업운, 애정운까지 100% 무료로 제공합니다.`} />
 <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
 <link rel="canonical" href="https://muunsaju.com/yearly-fortune" />
 <script type="application/ld+json">{JSON.stringify({"@context":"https://schema.org","@type":"BreadcrumbList","itemListElement":[{"@type":"ListItem","position":1,"name":"홈","item":"https://muunsaju.com"},{"@type":"ListItem","position":2,"name":`${FORTUNE_YEAR_TEXT} 신년운세`,"item":"https://muunsaju.com/yearly-fortune"}]})}</script>
 <script type="application/ld+json">{JSON.stringify({"@context":"https://schema.org","@type":"Service","name":`${FORTUNE_YEAR_TEXT} 무료 신년운세`,"description":`사주팔자 기반의 ${FORTUNE_YEAR_GANJI_TEXT} 무료 신년운세 서비스`,"provider":{"@type":"Organization","name":"무운 (MuUn)","url":"https://muunsaju.com"},"url":"https://muunsaju.com/yearly-fortune","serviceType":"올해운세","areaServed":"KR","isAccessibleForFree":true,"offers":{"@type":"Offer","price":"0","priceCurrency":"KRW"}})}</script>
 </Helmet>
 <div className="mu-subpage-screen min-h-screen bg-[#F5F4F8] text-foreground pb-16 antialiased">

 <header className="mu-subpage-header sticky top-[82px] z-50 bg-white border-b border-black/[0.06]">
 <div className="w-full px-4 h-14 flex items-center">
 <Link href="/">
 <Button variant="ghost" className="mr-2 text-[#1a1a18] hover:bg-black/[0.06] -ml-2 flex items-center gap-1 text-sm font-medium">
 <ChevronLeft className="h-5 w-5" />
 <span>홈</span>
 </Button>
 </Link>
 <h2 className="text-base font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 신년운세</h2>
 </div>
 </header>

 <main className="mu-service-main relative z-10 w-full px-4 py-5">
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 transition={{ duration: 0.6 }}
 className={`${commonMaxWidth} space-y-5`}
 >
 <div className="text-center space-y-2">
 <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-[#3B82F6]/20 text-[#3B82F6] text-xs font-medium">
 <ScrollText className="w-3 h-3" />
 <span>{FORTUNE_YEAR_GANJI_TEXT} 운세</span>
 </div>
 <h2 className="text-2xl md:text-3xl font-bold tracking-tight text-[#1a1a18]">올해운세</h2>
 <p className="text-muted-foreground text-xs md:text-sm">
 새로운 해의 기운을 미리 확인하고 당신의 한 해를 설계해보세요
 </p>
 </div>

 <Card className="bg-white rounded-2xl shadow-sm border border-black/[0.06] overflow-hidden">
 <CardHeader className="border-b border-black/[0.06] px-4 py-3 md:px-6">
 <CardTitle className="text-[#1a1a18] flex items-center gap-2 text-base">
 <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
 <User className="w-4 h-4 text-primary" />
 </div>
 운세 정보 입력
 </CardTitle>
 </CardHeader>
 <CardContent className="p-4 md:p-6">
 <div className="mb-6 p-5 rounded-2xl bg-primary/5 border border-primary/10">
 <p className="text-sm leading-relaxed text-slate-600">
 <strong>{CURRENT_FORTUNE_YEAR.label}</strong>은 {CURRENT_FORTUNE_YEAR.intro} 무운의 신년운세는 단순한 길흉화복을 넘어, 당신의 사주 원국과 올해의 기운이 어떻게 상호작용하는지 <strong>명리학적 근거</strong>를 바탕으로 상세히 분석해 드립니다. 
 <br /><br />
 본 서비스는 회원가입 없이 100% 무료로 제공되며, 입력하신 생년월일 정보는 결과 분석 후 즉시 파기되어 안전합니다. 지금 바로 당신의 {FORTUNE_YEAR_TEXT} 흐름을 확인해보세요.
 </p>
 </div>
 <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div className="space-y-1.5">
 <Label htmlFor="name" className="text-[#1a1a18] text-base md:text-sm font-medium flex items-center gap-1.5">
 <User className="w-3.5 h-3.5 text-primary" />
 이름
 </Label>
 <Input
 id="name"
 placeholder="이름을 입력해주세요"
 {...form.register("name")}
 className="h-11 bg-[#F7F5F3] border-[#E8E5E0] text-[#1a1a18] placeholder:text-[#b0ada6] rounded-xl focus:ring-[#3B82F6]/30 focus:border-[#3B82F6] transition-all text-base md:text-sm"
 />
 </div>
 <div className="space-y-1.5">
 <Label className="text-[#1a1a18] text-base md:text-sm font-medium flex items-center gap-1.5">
 <Sparkles className="w-3.5 h-3.5 text-primary" />
 성별
 </Label>
 <ToggleGroup
 type="single"
 value={form.watch("gender")}
 onValueChange={(value) => {
 if (value) {
 form.setValue("gender", value as "male" | "female");
 trackEvent("User Input", "Change Gender", value);
 }
 }}
 className="w-full h-11 grid grid-cols-2 gap-[3px] bg-[#EDE8E8] rounded-xl p-[3px]"
 >
 <ToggleGroupItem value="male" className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#3B82F6] data-[state=on]:shadow-sm text-[#5a5a56] transition-all font-medium text-base md:text-sm">
 남성
 </ToggleGroupItem>
 <ToggleGroupItem value="female" className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#3B82F6] data-[state=on]:shadow-sm text-[#5a5a56] transition-all font-medium text-base md:text-sm">
 여성
 </ToggleGroupItem>
 </ToggleGroup>
 </div>
 </div>

 <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
 <div className="space-y-1.5">
 <Label htmlFor="birthDate" className="text-[#1a1a18] text-base md:text-sm font-medium flex items-center gap-1.5">
 <Calendar className="w-3.5 h-3.5 text-primary" />
 생년월일
 </Label>
 <DatePickerInput
 id="birthDate"
 {...form.register("birthDate")}
 value={form.watch("birthDate")}
 accentColor="primary"
 />
 </div>
 <div className="space-y-1.5">
 <Label htmlFor="birthTime" className="text-[#1a1a18] text-base md:text-sm font-medium flex items-center gap-1.5">
 <Clock className="w-3.5 h-3.5 text-primary" />
 태어난 시간
 </Label>
 <BirthTimeSelect
 value={form.watch("birthTime")}
 onChange={(val) => form.setValue("birthTime", val)}
 onUnknownChange={(isUnknown) => { form.setValue("birthTimeUnknown", isUnknown); if (isUnknown) form.setValue("birthTime", "12:00"); }}
 isUnknown={form.watch("birthTimeUnknown")}
 accentClass="focus:ring-primary/50 focus:border-primary"
 />
 </div>
 </div>

 <div className="space-y-1.5">
 <Label className="text-[#1a1a18] text-base md:text-sm font-medium flex items-center gap-1.5">
 <ScrollText className="w-3.5 h-3.5 text-primary" />
 날짜 구분
 </Label>
 <ToggleGroup
 type="single"
 value={form.watch("calendarType")}
 onValueChange={(value) => {
 if (value) {
 form.setValue("calendarType", value as "solar" | "lunar");
 if (value === "solar") form.setValue("isLeapMonth", false);
 trackEvent("User Input", "Change Calendar Type", value);
 }
 }}
 className="w-full md:w-48 h-11 grid grid-cols-2 gap-[3px] bg-[#EDE8E8] rounded-xl p-[3px]"
 >
 <ToggleGroupItem value="solar" className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#3B82F6] data-[state=on]:shadow-sm text-[#5a5a56] transition-all font-medium text-base md:text-sm">
 양력
 </ToggleGroupItem>
 <ToggleGroupItem value="lunar" className="h-full rounded-lg data-[state=on]:bg-white data-[state=on]:text-[#3B82F6] data-[state=on]:shadow-sm text-[#5a5a56] transition-all font-medium text-base md:text-sm">
 음력
 </ToggleGroupItem>
 </ToggleGroup>

 {/* 윤달 여부 (음력일 때만 표시) */}
 {form.watch("calendarType") === "lunar" && (
 <div className="flex items-center gap-2 px-1">
 <label className="flex items-center gap-2 cursor-pointer group">
                  <Checkbox
                    checked={form.watch("isLeapMonth") || false}
                    onCheckedChange={(checked) => form.setValue("isLeapMonth", checked === true)}
                    className="data-[state=checked]:bg-primary data-[state=checked]:border-primary"
                  />
                  <span className="text-base md:text-sm text-[#1a1a18] group-hover:text-primary transition-colors">윤달(Leap Month)인 경우 체크</span>
                </label>
 </div>
 )}
 </div>

 <Button 
 type="submit" 
 style={{ background: 'linear-gradient(135deg, #3B82F6, #1D4ED8)' }}
 className="w-full h-12 text-white font-bold text-sm rounded-xl shadow-sm transition-all hover:opacity-90 active:scale-[0.98] mt-2"
 >
 <Sparkles className="w-4 h-4 mr-2" />
 {FORTUNE_YEAR_TEXT} 신년운세 보기 </Button>
 </form>
 </CardContent>
 </Card>

 <div className="grid grid-cols-3 gap-2 md:gap-3">
 <Card className="bg-white border border-black/[0.06] rounded-xl shadow-sm">
 <CardContent className="p-3 md:p-4 text-center space-y-1.5">
 <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg bg-[#3B82F6]/10 flex items-center justify-center mx-auto">
 <Star className="w-4 h-4 md:w-5 md:h-5 text-[#3B82F6]" />
 </div>
 <p className="text-xs font-medium text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 총운</p>
 </CardContent>
 </Card>
 <Card className="bg-white border border-black/[0.06] rounded-xl shadow-sm">
 <CardContent className="p-3 md:p-4 text-center space-y-1.5">
 <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg bg-yellow-500/10 flex items-center justify-center mx-auto">
 <Zap className="w-4 h-4 md:w-5 md:h-5 text-yellow-600" />
 </div>
 <p className="text-xs font-medium text-[#1a1a18]">재물운</p>
 </CardContent>
 </Card>
 <Card className="bg-white border border-black/[0.06] rounded-xl shadow-sm">
 <CardContent className="p-3 md:p-4 text-center space-y-1.5">
 <div className="w-8 h-8 md:w-10 md:h-10 rounded-lg bg-[#3B82F6]/10 flex items-center justify-center mx-auto">
 <Briefcase className="w-4 h-4 md:w-5 md:h-5 text-[#3B82F6]" />
 </div>
 <p className="text-xs font-medium text-[#1a1a18]">직업운</p>
 </CardContent>
 </Card>
 </div>

 <YearlyFortuneContent />
 </motion.div>
 </main>
 </div>
 </>
 );
 }

 // ===== 결과 화면 =====
 const dayStem = result?.dayPillar?.stem;
 const dayElement = STEM_ELEMENTS[dayStem];
 const stemPersonality = STEM_PERSONALITY[dayStem];
 const elementBalance = calculateElementBalance(result);
 const balanceAnalysis = analyzeElementBalance(elementBalance);
 const userName = form.getValues('name');
 
 // 데이터 검증
 if (!result || !dayStem || !stemPersonality) {
 return (
 <div className="mu-subpage-screen min-h-screen bg-background text-foreground pb-16 relative antialiased">
 <div className="container mx-auto px-4 py-8">
 <Button variant="ghost" size="sm" onClick={() => setResult(null)} className="mb-4">
 <ChevronLeft className="w-4 h-4 mr-2" />
 돌아가기
 </Button>
 <Card className="border-destructive">
 <CardContent className="pt-6">
 <p className="text-destructive">사주 계산 중 오류가 발생했습니다. 다시 시도해 주세요.</p>
 </CardContent>
 </Card>
 </div>
 </div>
 );
 }

 const ELEMENT_TEXT_COLOR: Record<string, string> = {
 '木': 'text-green-600', '火': 'text-red-600', '土': 'text-yellow-600', '金': 'text-[#6a6a66]', '水': 'text-blue-600',
 };

 return (
 <>
 <Helmet>
 <title>{`${FORTUNE_YEAR_TEXT} 무료 신년운세 결과 | 무운사주`}</title>
 <meta name="description" content={`회원가입 없이 확인하는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 신년운세. 월별 운세, 재물운, 직업운, 애정운을 개인정보 저장 없이 100% 무료로 제공합니다.`} />
 <meta name="keywords" content={`${CURRENT_FORTUNE_YEAR.year}년운세, 신년운세, ${CURRENT_FORTUNE_YEAR.ganjiKorean}년운세, 무료신년운세, 월별운세, 재물운, 직업운, 애정운, 무료운세`} />
 <meta property="og:title" content={`${FORTUNE_YEAR_TEXT} 무료 신년운세 - 회원가입 없이 확인 | 무운사주`} />
 <meta property="og:description" content={`회원가입·개인정보 저장 없이 확인하는 ${FORTUNE_YEAR_GANJI_TEXT} 무료 신년운세. 월별 운세, 재물운, 직업운, 애정운까지!`} />
 <meta property="og:image" content="https://muunsaju.com/images/og-image.png" />
 <meta property="og:type" content="website" />
 <meta property="og:site_name" content="무운 (MuUn)" />
 <meta name="twitter:card" content="summary_large_image" />
 <meta name="twitter:image" content="https://muunsaju.com/images/og-image.png" />
 <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
 </Helmet>
 <div className="mu-subpage-screen min-h-screen bg-[#F5F4F8] text-foreground pb-20">
 {/* '시간 모름' 시 안내 라벨 */}
 {form.watch("birthTimeUnknown") && (
 <div className="bg-primary/10 border-b border-primary/20 py-2 px-4 relative z-50">
 <p className="text-xs md:text-sm md:text-xs text-primary text-center font-medium">
 태어난 시간을 제외한 삼주 분석 결과입니다
 </p>
 </div>
 )}
 <header className="mu-subpage-header sticky top-[82px] z-50 bg-white border-b border-black/[0.06]">
 <div className="w-full px-4 h-14 flex items-center justify-between">
 <div className="flex items-center">
 <Button variant="ghost" onClick={() => setResult(null)} className="mr-2 text-[#1a1a18] hover:bg-black/[0.06] -ml-2 flex items-center gap-1 text-sm font-medium">
 <ChevronLeft className="h-5 w-5" />
 <span>다시입력</span>
 </Button>
 <h1 className="text-base font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 신년운세 결과</h1>
 </div>
 <Button
 variant="ghost"
 size="icon"
 className="text-primary min-w-[44px] min-h-[44px]"
 onClick={() => {
 shareContent({
 title: `무운 ${FORTUNE_YEAR_TEXT} 신년운세`,
 text: `${FORTUNE_YEAR_TEXT} 신년운세 결과를 확인해보세요!`,
 page: 'yearly_fortune',
 buttonType: 'icon',
 });
 }}
 >
 <Share2 className="h-5 w-5" />
 </Button>
 </div>
 </header>

 <main className="mu-service-main w-full px-4 py-5">
 <motion.div
 initial={{ opacity: 0, y: 20 }}
 animate={{ opacity: 1, y: 0 }}
 className={`${commonMaxWidth} space-y-5 md:space-y-6`}
 >
 {/* 1. 사주팔자표 */}
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
 <ScrollText className="w-4 h-4 text-primary" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{userName}님의 사주팔자</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4 md:p-6">
 <SajuChart result={result} theme="yellow" />
 </CardContent>
 </Card>
 </section>

 {/* 1-1. 사주팔자 설명 가이드 */}
 <SajuGuide userName={userName ?? ''} theme="yellow" />

 {/* 2. 일간 성격 분석 */}
 {stemPersonality && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
 <User className="w-4 h-4 text-purple-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">일간(日干) 성격 분석</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardHeader className="border-b border-black/10 px-4 py-3">
 <CardTitle className="text-sm text-purple-600 flex items-center gap-2">
 <span className={`text-lg ${ELEMENT_TEXT_COLOR[dayElement]}`}>{dayStem}</span>
 {stemPersonality.name} — {stemPersonality.nature} ({stemPersonality.symbol})
 </CardTitle>
 </CardHeader>
 <CardContent className="p-4 space-y-4">
 {stemPersonality.personality.map((p, i) => (
 <p key={i} className="text-base md:text-sm text-[#1a1a18] leading-relaxed">{p}</p>
 ))}
 <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
 <div className="bg-green-500/5 border border-green-500/10 rounded-xl p-3">
 <p className="text-sm md:text-xs font-bold text-green-600 mb-2">강점</p>
 <ul className="space-y-1">
 {stemPersonality.strength.map((s, i) => (
 <li key={i} className="text-sm md:text-xs text-[#5a5a56] flex items-start gap-1.5">
 <span className="w-1 h-1 bg-green-400 rounded-full mt-1.5 shrink-0" />
 {s}
 </li>
 ))}
 </ul>
 </div>
 <div className="bg-red-500/5 border border-red-500/10 rounded-xl p-3">
 <p className="text-sm md:text-xs font-bold text-red-600 mb-2">주의점</p>
 <ul className="space-y-1">
 {stemPersonality.weakness.map((w, i) => (
 <li key={i} className="text-sm md:text-xs text-[#5a5a56] flex items-start gap-1.5">
 <span className="w-1 h-1 bg-red-400 rounded-full mt-1.5 shrink-0" />
 {w}
 </li>
 ))}
 </ul>
 </div>
 </div>
 <div className="bg-yellow-500/5 border border-yellow-500/10 rounded-xl p-3">
 <p className="text-sm md:text-xs font-bold text-yellow-600 mb-1">전문가 조언</p>
 <p className="text-sm md:text-xs text-[#5a5a56] leading-relaxed">{stemPersonality.advice}</p>
 </div>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 3. 오행 분석 */}
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
 <Activity className="w-4 h-4 text-emerald-400" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">오행(五行) 분석</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4 md:p-6 space-y-4">
 <div className="space-y-3">
 {elementBalance.map((element) => {
 const color = ELEMENT_TEXT_COLOR[element.name] || 'text-[#1a1a18]';
 const percentage = Math.round((element.value / 8) * 100);
 return (
 <div key={element.name} className="flex items-center gap-3">
 <span className={`w-12 text-center font-bold text-base md:text-sm ${color}`}>
 {withReading(element.name)}
 </span>
 <div className="flex-1 h-3 bg-black/06 rounded-full overflow-hidden">
 <motion.div
 initial={{ width: 0 }}
 animate={{ width: `${percentage}%` }}
 transition={{ duration: 0.8, delay: 0.2 }}
 className={`h-full rounded-full ${
 element.name === '木' ? 'bg-green-500' :
 element.name === '火' ? 'bg-red-500' :
 element.name === '土' ? 'bg-yellow-500' :
 element.name === '金' ? 'bg-[#c8c8c4]' :
 'bg-blue-500'
 }`}
 />
 </div>
 <span className="w-16 text-right text-sm md:text-xs text-[#5a5a56]">{element.value}개 ({percentage}%)</span>
 </div>
 );
 })}
 </div>
 <div className="bg-black/[0.05] rounded-xl p-3 space-y-2">
 <p className="text-base md:text-sm text-[#1a1a18] leading-relaxed">{balanceAnalysis.analysis}</p>
 {balanceAnalysis.supplement && (
 <p className="text-sm md:text-xs text-[#5a5a56] leading-relaxed">{balanceAnalysis.supplement}</p>
 )}
 </div>
 </CardContent>
 </Card>
 </section>

 {/* 4. 행운 아이템 */}
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-pink-500/20 flex items-center justify-center">
 <Sparkles className="w-4 h-4 text-pink-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">행운 아이템</h2>
 </div>
 <LuckyItems result={result} extraInfo={extraInfo} />
 </section>

 {/* 5. 올해 총운 */}
 {detailedFortune && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center">
 <Star className="w-4 h-4 text-primary" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{CURRENT_FORTUNE_YEAR.label} 총운</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4 space-y-4">
 {form.watch("birthTimeUnknown") && (
 <div className="bg-primary/5 border border-primary/10 rounded-xl p-3 mb-2">
 <p className="text-sm md:text-xs text-primary leading-relaxed">
 💡 태어난 시간을 모르시는 경우, 생년월일(삼주)을 중심으로 핵심 성격과 {FORTUNE_YEAR_TEXT} 운세를 분석해 드립니다.
 </p>
 </div>
 )}
 <div className="text-base md:text-sm text-[#1a1a18] leading-relaxed whitespace-pre-line">{autoLinkKeywordsToJSX(detailedFortune.yearAnalysis)}</div>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 6. 재물운 */}
 {detailedFortune && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-yellow-500/20 flex items-center justify-center">
 <Zap className="w-4 h-4 text-yellow-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 재물운</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4">
 <div className="text-base md:text-sm text-[#1a1a18] leading-relaxed whitespace-pre-line">{autoLinkKeywordsToJSX(detailedFortune.wealthFortune)}</div>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 7. 직업운 */}
 {detailedFortune && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-blue-500/20 flex items-center justify-center">
 <Briefcase className="w-4 h-4 text-blue-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 직업운</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4">
 <div className="text-base md:text-sm text-[#1a1a18] leading-relaxed whitespace-pre-line">{autoLinkKeywordsToJSX(detailedFortune.careerFortune)}</div>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 8. 애정운 */}
 {detailedFortune && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-pink-500/20 flex items-center justify-center">
 <Heart className="w-4 h-4 text-pink-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 애정운</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4">
 <div className="text-base md:text-sm text-[#1a1a18] leading-relaxed whitespace-pre-line">{autoLinkKeywordsToJSX(detailedFortune.loveFortune)}</div>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 9. 건강운 */}
 {detailedFortune && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-emerald-500/20 flex items-center justify-center">
 <Shield className="w-4 h-4 text-emerald-400" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 건강운</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4">
 <div className="text-base md:text-sm text-[#1a1a18] leading-relaxed whitespace-pre-line">{autoLinkKeywordsToJSX(detailedFortune.healthFortune)}</div>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 10. 월별 운세 */}
 {monthlyFortune && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center">
 <Calendar className="w-4 h-4 text-indigo-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">{FORTUNE_YEAR_TEXT} 월별 운세</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4 space-y-2">
 {monthlyFortune.map((m) => (
 <div key={m.month} className="border border-black/10 rounded-xl overflow-hidden">
 <button
 onClick={() => toggleMonth(m.month)}
 className="w-full flex items-center justify-between p-3 hover:bg-black/[0.05] transition-colors min-h-[44px]"
 >
 <div className="flex items-center gap-3">
 <span className="text-base md:text-sm font-bold text-[#1a1a18] w-8">{m.month}월</span>
 <div className="flex-1 h-2 bg-black/06 rounded-full w-20 md:w-32 overflow-hidden">
 <div className={`h-full rounded-full ${m.color}`} style={{ width: `${m.score}%` }} />
 </div>
 <span className={`text-sm md:text-xs font-bold ${
 m.score >= 85 ? 'text-green-600' :
 m.score >= 75 ? 'text-yellow-600' :
 m.score >= 70 ? 'text-orange-600' :
 'text-red-600'
 }`}>{m.score}점</span>
 </div>
 {expandedMonths.has(m.month) ? (
 <ChevronUp className="w-4 h-4 text-[#999891]" />
 ) : (
 <ChevronDown className="w-4 h-4 text-[#999891]" />
 )}
 </button>
 <AnimatePresence>
 {expandedMonths.has(m.month) && (
 <motion.div
 initial={{ height: 0, opacity: 0 }}
 animate={{ height: "auto", opacity: 1 }}
 exit={{ height: 0, opacity: 0 }}
 transition={{ duration: 0.2 }}
 className="overflow-hidden"
 >
 <div className="px-3 pb-3 pt-1 border-t border-black/10">
 <p className="text-sm md:text-xs text-[#5a5a56] leading-relaxed">{m.content}</p>
 </div>
 </motion.div>
 )}
 </AnimatePresence>
 </div>
 ))}
 </CardContent>
 </Card>
 </section>
 )}

 {/* 11. 일주 해석 */}
 {result && (
 <section className="space-y-3">
 <div className="flex items-center gap-2">
 <div className="w-8 h-8 rounded-lg bg-amber-500/20 flex items-center justify-center">
 <Quote className="w-4 h-4 text-amber-600" />
 </div>
 <h2 className="text-lg font-bold text-[#1a1a18]">일주(日柱) 해석</h2>
 </div>
 <Card className="rounded-2xl overflow-hidden" data-result-card>
 <CardContent className="p-4">
 <p className="text-sm md:text-xs text-[#999891] mb-2">
 일주: {pillarReading(result.dayPillar.stem, result.dayPillar.branch)}
 </p>
 <p className="text-base md:text-sm text-[#1a1a18] leading-relaxed">
 {(() => {
 const stem = result.dayPillar.stem;
 const branch = result.dayPillar.branch;
 const hanjaKey = convertToHanja(stem, branch);
 const iljuInfo = (iljuData as Record<string, string>)[hanjaKey];
 
 console.log('=== DEBUG: 일주 렌더링 ===');
 console.log('stem:', stem, 'type:', typeof stem);
 console.log('branch:', branch, 'type:', typeof branch);
 console.log('hanjaKey:', hanjaKey);
 console.log('iljuData type:', typeof iljuData);
 console.log('iljuData is null/undefined:', iljuData == null);
 console.log('iljuData keys sample:', Object.keys(iljuData).slice(0, 10));
 console.log('iljuInfo:', iljuInfo);
 console.log('=== END DEBUG ===');
 
 return iljuInfo || "일주 정보를 불러올 수 없습니다.";
 })()}
 </p>
 </CardContent>
 </Card>
 </section>
 )}

 {/* 12. 용어 설명 */}
 <SajuGlossary />

 {/* 이미지 저장 카드 */}
 <div className="pt-2">
 <FortuneShareCard result={result} userName={userName ?? ''} type="yearly" />
 </div>

 {/* 하단 CTA */}
 <div className="space-y-3 pt-2">
 {/* 평생사주 배너 */}
 <a href="/lifelong-saju" className="rounded-2xl p-4 flex items-center gap-4 block" style={{ background: 'linear-gradient(135deg, #2D1B5E, #1A0F3c)' }}>
 <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
 <Star className="w-5 h-5 text-yellow-300" />
 </div>
 <div className="flex-1">
 <p className="text-xs text-white/60 mb-0.5">더 깊은 분석을 원한다면</p>
 <p className="text-sm font-bold text-white">평생사주 분석 바로가기</p>
 </div>
 <ChevronLeft className="w-4 h-4 text-white/40 rotate-180" />
 </a>
 {/* 공유 + 다시보기 */}
 <div className="flex gap-2">
 <Button
 className="flex-1 h-11 font-bold text-sm rounded-xl text-white"
 style={{ background: 'linear-gradient(135deg, #3B82F6, #1D4ED8)' }}
 onClick={() => {
 shareContent({
 title: `무운 ${FORTUNE_YEAR_TEXT} 신년운세`,
 text: `${FORTUNE_YEAR_TEXT} 신년운세 결과를 확인해보세요!`,
 page: 'yearly_fortune',
 buttonType: 'text_button',
 });
 }}
 >
 <Share2 className="w-4 h-4 mr-2" />
 결과 공유
 </Button>
 <Button
 variant="outline"
 onClick={() => setResult(null)}
 className="flex-1 h-11 font-medium text-sm rounded-xl border-[#E8E5E0] text-[#1a1a18]"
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
