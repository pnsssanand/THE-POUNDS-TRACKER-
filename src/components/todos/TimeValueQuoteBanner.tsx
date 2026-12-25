import { useEffect, useMemo, useState } from "react";
import { Quote, Clock, Flame, RefreshCw, Timer } from "lucide-react";
import { TIME_VALUE_QUOTES } from "@/data/timeQuotes";
import { getGMTDateParts, formatGMTLiveTime } from "@/services/availabilityService";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function TimeValueQuoteBanner() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [manualOffset, setManualOffset] = useState<number>(0);

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const totalQuotes = TIME_VALUE_QUOTES.length;
  const currentMinuteEpoch = Math.floor(now.getTime() / 60000);
  const quoteIndex = ((currentMinuteEpoch + manualOffset) % totalQuotes + totalQuotes) % totalQuotes;
  const currentQuote = TIME_VALUE_QUOTES[quoteIndex] ?? TIME_VALUE_QUOTES[0]!;

  const timeMetrics = useMemo(() => {
    const { hour, minute, second } = getGMTDateParts(now);
    const elapsedSecondsToday = hour * 3600 + minute * 60 + second;
    const remainingSecondsToday = Math.max(0, 86400 - elapsedSecondsToday);
    const remainingMinutesToday = Math.floor(remainingSecondsToday / 60);
    const remHours = Math.floor(remainingSecondsToday / 3600);
    const remMins = Math.floor((remainingSecondsToday % 3600) / 60);
    const secondsToNextQuote = Math.max(1, 60 - second);
    const minuteProgressPct = Math.min(100, Math.round((second / 60) * 100));

    return {
      liveTime: formatGMTLiveTime(now),
      remainingSecondsToday,
      remainingMinutesToday,
      remHours,
      remMins,
      secondsToNextQuote,
      minuteProgressPct,
    };
  }, [now]);

  return (
    <Card className="h-full relative overflow-hidden border-emerald-200/90 dark:border-emerald-900/70 bg-gradient-to-r from-emerald-50/80 via-white to-indigo-50/70 dark:from-emerald-950/30 dark:via-zinc-950 dark:to-indigo-950/25 shadow-xs">
      <CardContent className="p-4 sm:p-5 space-y-3">
        {/* Top Row: Tag + Live Second/Minute/Hour Value */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[11px] font-semibold gap-1">
              <Flame className="w-3 h-3" />
              {currentQuote.tag}
            </Badge>
            <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
              Quote #{quoteIndex + 1} of {totalQuotes} • Updates every minute
            </span>
          </div>

          {/* Live Second / Minute / Hour Countdown */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900 text-white dark:bg-zinc-800 font-semibold">
              <Clock className="w-3 h-3 text-emerald-400" />
              {timeMetrics.liveTime}
            </span>
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/90 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300"
              title="Time remaining today (out of 24h / 1,440m / 86,400s)"
            >
              <Timer className="w-3 h-3 text-amber-500" />
              <span>
                {timeMetrics.remHours}h {timeMetrics.remMins}m
              </span>
              <span className="text-zinc-400">•</span>
              <span>{timeMetrics.remainingMinutesToday.toLocaleString()}m</span>
              <span className="text-zinc-400">•</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                {timeMetrics.remainingSecondsToday.toLocaleString()}s
              </span>
              <span className="text-zinc-400 font-sans">left today</span>
            </span>
          </div>
        </div>

        {/* Quote Body */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5">
              <Quote className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <p className="text-sm sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                “{currentQuote.quote}”
              </p>
              <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                — {currentQuote.author}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setManualOffset((prev) => prev + 1)}
            className="h-8 w-8 shrink-0 text-zinc-500 hover:text-emerald-600"
            title="Next quote"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>

        {/* Subtle 60-second progress bar to next automatic quote */}
        <div className="flex items-center gap-2.5 pt-0.5">
          <div className="flex-1 h-1 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
            <div
              className="h-full bg-emerald-500 transition-all duration-500 ease-linear"
              style={{ width: `${timeMetrics.minuteProgressPct}%` }}
            />
          </div>
          <span className="text-[10px] font-mono text-zinc-400 shrink-0">
            Next quote in {timeMetrics.secondsToNextQuote}s
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
