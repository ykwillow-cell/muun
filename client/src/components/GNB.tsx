import { Link, useLocation } from "wouter";
import { FORTUNE_YEAR_TEXT } from "@/lib/yearly-fortune-data";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { 
  Menu, 
  Calendar, 
  User, 
  BookOpen, 
  Sparkles, 
  Heart, 
  BrainCircuit, 
  Info,
  ChevronRight,
  Star,
  Zap,
  History,
  Share2,
  Users,
  Brain,
  CloudMoon,
  Scroll,
  PenLine
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { trackCustomEvent } from "@/lib/ga4";

// 메뉴 순서 가이드 준수: 올해운세, 평생사주, 가족사주, 타로, 토정비결, 궁합, 사주xmbti궁합, 만세력, 운세사전, 점성술, 오늘의운세, 심리테스트, 내 타로 기록, 소개, 문의
const navItems = [
  { name: "작명소", href: "/naming", icon: PenLine, description: "81수리 성명학 기반 이름 분석" },
  { name: "올해운세", href: "/yearly-fortune", icon: Sparkles, description: `${FORTUNE_YEAR_TEXT} 신년운세 확인` },
  { name: "평생사주", href: "/lifelong-saju", icon: User, description: "인생의 전체적인 흐름" },
  { name: "가족사주", href: "/family-saju", icon: Users, description: "가족의 오행 조화 분석" },
  { name: "타로", href: "/tarot", icon: Sparkles, description: "운명의 카드를 통한 인사이트" },
  { name: "토정비결", href: "/tojeong", icon: BookOpen, description: "전통 방식으로 보는 운세" },
  { name: "궁합", href: "/compatibility", icon: Heart, description: "상대방과의 조화" },
  { name: "사주xMBTI 궁합", href: "/hybrid-compatibility", icon: Brain, description: "사주와 성격, 둘 다 보는 진짜 궁합" },
  { name: "만세력", href: "/manselyeok", icon: Calendar, description: "나의 타고난 기운 확인" },
  { name: "운세 사전", href: "/fortune-dictionary", icon: BookOpen, description: "사주 용어를 쉽게 배우기" },
  { name: "꿈해몽", href: "/dream", icon: CloudMoon, description: "어젯밤 꾼 꿈의 의미 찾기" },
  { name: "점성술", href: "/astrology", icon: Star, description: "별들이 들려주는 나의 운명" },
  { name: "오늘의 운세", href: "/daily-fortune", icon: Zap, description: "매일 확인하는 나의 행운" },
  { name: "심리테스트", href: "/psychology", icon: BrainCircuit, description: "나도 모르는 내 마음" },
  { name: "내 타로 기록", href: "/tarot-history", icon: History, description: "지난 상담 기록 조회" },
  { name: "소개", href: "/about", icon: Info, description: "MUUN 서비스 이야기" },
  { name: "문의", href: "/contact", icon: Info, description: "문의 및 피드백" },
];

export function GNB() {
  const [location] = useLocation();
  const [isOpen, setIsOpen] = useState(false);

  const handleShare = async () => {
    const shareData = {
      title: '무운 (MUUN) - 무료 사주 및 운세',
      text: '회원가입 없이 바로 보는 30년 내공의 명리학 운세 서비스',
      url: window.location.origin,
    };

    // GA4 이벤트 추적: GNB 공유 버튼 클릭
    try {
      trackCustomEvent("share_click", {
        page: 'gnb_header',
        button_type: 'icon',
        share_title: shareData.title,
        share_url: shareData.url,
      });
    } catch (e) {
      console.error('GA4 share tracking failed:', e);
    }

    try {
      if (navigator.share) {
        await navigator.share(shareData);
        try { trackCustomEvent("share_success", { page: 'gnb_header', method: 'native_share' }); } catch {}
      } else {
        await navigator.clipboard.writeText(window.location.origin);
        toast.success("링크가 클립보드에 복사되었습니다.");
        try { trackCustomEvent("share_success", { page: 'gnb_header', method: 'clipboard_copy' }); } catch {}
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') {
        try { trackCustomEvent("share_cancel", { page: 'gnb_header' }); } catch {}
        return;
      }
      console.error('Share failed:', err);
    }
  };

  const isHome = location === "/";

  return (
    <div className="w-full flex flex-col">
      {/* 상단 신뢰 배너 — 홈에서는 숨김 (히어로 신뢰 배지와 중복) */}
      {!isHome && (
        <div className="w-full bg-primary/8 py-2 md:py-3 border-b border-primary/15 overflow-hidden">
          <div className="container max-w-[1280px] px-5 flex items-center justify-center gap-2 animate-in fade-in slide-in-from-top duration-1000">
            <Sparkles className="w-3.5 h-3.5 md:w-4 md:h-4 text-primary animate-pulse" />
            <p className="text-xs md:text-sm font-medium text-foreground/70 tracking-tight text-center">
              회원가입 없이 1초 만에 확인하는 <span className="text-primary font-semibold">100% 무료</span> 운세 서비스
            </p>
            <Sparkles className="w-3.5 h-3.5 md:w-4 md:h-4 text-primary animate-pulse" />
          </div>
        </div>
      )}

      <header className={cn(
        "sticky top-0 z-50 w-full transition-all duration-300",
        isHome
          ? "border-b border-white/10 bg-transparent backdrop-blur-none"
          : "border-b border-black/10 bg-white/80 backdrop-blur-3xl"
      )}>
        <div className="container max-w-[1280px] flex h-16 md:h-20 items-center justify-between px-5 md:px-8">
          <div className="flex items-center">
            <Link href="/" className="flex items-center space-x-3 group">
              <div className={cn(
                "w-10 h-10 md:w-12 md:h-12 rounded-2xl flex items-center justify-center group-hover:rotate-12 transition-all duration-500",
                isHome
                  ? "bg-white/20"
                  : "bg-primary shadow-[0_4px_16px_rgba(107,95,255,0.25)]"
              )}>
                <Sparkles className="w-6 h-6 md:w-7 md:h-7 text-white" />
              </div>
              <span className={cn(
                "text-2xl md:text-3xl font-bold tracking-tighter",
                isHome ? "text-white" : "text-primary"
              )}>
                MUUN
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-1">
            <Button 
              variant="ghost" 
              size="icon" 
              onClick={handleShare}
              className={cn(
                "w-12 h-12 md:w-14 md:h-14 flex items-center justify-center",
                isHome ? "text-white hover:bg-white/10" : "text-primary hover:bg-primary/10"
              )}
              aria-label="Share"
            >
              <Share2 className="h-7 w-7 md:h-8 md:w-8" strokeWidth={2.5} />
            </Button>

            <Sheet open={isOpen} onOpenChange={setIsOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className={cn(
                  "w-12 h-12 md:w-14 md:h-14 flex items-center justify-center",
                  isHome ? "text-white hover:bg-white/10" : "text-primary hover:bg-primary/10"
                )}>
                  <Menu className="h-7 w-7 md:h-8 md:w-8" strokeWidth={2.5} />
                  <span className="sr-only">Toggle menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[300px] bg-white/95 backdrop-blur-2xl border-l border-black/10 p-0">
                <div className="flex flex-col h-full">
                  <SheetHeader className="p-6 border-b border-black/10">
                    <SheetTitle className="text-left flex items-center gap-2">
                      <div className="w-6 h-6 bg-primary rounded flex items-center justify-center">
                        <Sparkles className="w-4 h-4 text-white" />
                      </div>
                      <span className="text-primary font-bold tracking-tighter">MUUN</span>
                    </SheetTitle>
                  </SheetHeader>
                  
                  <div className="flex-1 overflow-y-auto py-4 px-2">
                    <div className="grid gap-1">
                      {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = location === item.href;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setIsOpen(false)}
                            className={cn(
                              "group flex items-center gap-4 p-4 rounded-xl transition-all duration-200 min-h-[44px]",
                              isActive 
                                ? "bg-primary/10 text-primary" 
                                : "hover:bg-black/[0.05] text-foreground/70 hover:text-foreground"
                            )}
                          >
                            <div className={cn(
                              "w-10 h-10 rounded-lg flex items-center justify-center transition-colors",
                              isActive ? "bg-primary text-background" : "bg-black/[0.05] group-hover:bg-primary/20 group-hover:text-primary"
                            )}>
                              <Icon className="w-5 h-5" />
                            </div>
                            <div className="flex-1">
                              <div className="text-sm font-bold">{item.name}</div>
                              <div className="text-xs opacity-50 font-medium">{item.description}</div>
                            </div>
                            <ChevronRight className={cn(
                              "w-4 h-4 transition-transform",
                              isActive ? "opacity-100 translate-x-0" : "opacity-0 -translate-x-2 group-hover:opacity-100 group-hover:translate-x-0"
                            )} />
                          </Link>
                        );
                      })}
                    </div>
                  </div>

                  <div className="p-6 border-t border-black/10 bg-black/[0.05]">
                    <p className="text-xs text-center text-foreground/40 font-medium uppercase tracking-widest">
                      © {new Date().getFullYear()} MUUN Celestial Services
                    </p>
                  </div>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </header>
    </div>
  );
}
