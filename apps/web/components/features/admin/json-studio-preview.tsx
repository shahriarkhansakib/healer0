"use client";

import { useState } from "react";
import {
  Clock,
  Sparkles,
  Headphones,
  Video,
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  Layers,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const GRADIENT_MAP: Record<string, string> = {
  purple: "from-indigo-600/90 via-purple-600/80 to-purple-400/90",
  emerald: "from-emerald-600/90 via-emerald-500/80 to-teal-400/90",
  teal: "from-teal-600/90 via-teal-500/80 to-cyan-400/90",
  green: "from-green-600/90 via-emerald-500/80 to-lime-400/90",
  blue: "from-sky-500/90 via-blue-600/80 to-indigo-500/90",
  lime: "from-emerald-500/90 via-lime-500/80 to-green-400/90",
  ocean: "from-blue-600/90 via-sky-500/80 to-cyan-400/90",
  mint: "from-teal-500/90 via-emerald-500/80 to-teal-400/90",
};

interface TherapyPreviewData {
  title: string;
  resourceType: string;
  category: string;
  description: string;
  difficultyLevel?: string;
  durationMinutes?: number;
  sessionCount?: number;
  durationWeeks?: number;
  dailyMinutes?: number;
  emoji?: string;
  gradientStyle?: string;
  audioUrl?: string;
  videoUrl?: string;
}

interface AssessmentOption {
  id: string;
  label: string;
  score: number;
}

interface AssessmentQuestion {
  questionCode?: string;
  questionText: string;
  options?: AssessmentOption[];
  optionA?: string;
  optionB?: string;
  optionC?: string;
  optionD?: string;
  optionE?: string;
  scoreMapping?: Record<string, number>;
}

interface AssessmentBand {
  label?: string;
  min?: number;
  max?: number;
  severity?: string;
}

interface AssessmentPreviewData {
  code?: string;
  title: string;
  category: string;
  description: string;
  timeframe?: string;
  questions: AssessmentQuestion[];
  officialReferenceBands?: AssessmentBand[] | Record<string, unknown>;
}

interface JsonStudioPreviewProps {
  tab: "therapy" | "assessment";
  parsedData: unknown;
  isValid: boolean;
  errors: string[];
}

function getQuestionOptions(q: AssessmentQuestion): { id: string; label: string; score?: number }[] {
  if (Array.isArray(q.options) && q.options.length > 0) {
    return q.options.map((o) => ({ id: o.id, label: o.label, score: o.score }));
  }
  const items: { id: string; label: string; score?: number }[] = [];
  const keys: Array<["A" | "B" | "C" | "D" | "E", string | undefined]> = [
    ["A", q.optionA],
    ["B", q.optionB],
    ["C", q.optionC],
    ["D", q.optionD],
    ["E", q.optionE],
  ];
  for (const [letter, text] of keys) {
    if (text) {
      items.push({
        id: letter,
        label: text,
        score: q.scoreMapping?.[letter],
      });
    }
  }
  return items;
}

export function JsonStudioPreview({
  tab,
  parsedData,
  isValid,
  errors,
}: JsonStudioPreviewProps) {
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [questionIndex, setQuestionIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, string>>({});

  const therapyData = tab === "therapy" && parsedData ? (parsedData as TherapyPreviewData) : null;
  const assessmentData =
    tab === "assessment" && parsedData ? (parsedData as AssessmentPreviewData) : null;

  const questions = assessmentData?.questions || [];
  const safeIndex = questions.length > 0 ? Math.min(questionIndex, questions.length - 1) : 0;
  const currentQuestion = questions[safeIndex];
  const currentOptions = currentQuestion ? getQuestionOptions(currentQuestion) : [];

  return (
    <Card className="p-5 rounded-2xl border-border/80 bg-card space-y-4">
      {/* Preview Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/60 pb-3">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-500" />
            Live Frontend Preview
          </h3>
          <p className="text-xs text-muted-foreground">
            Interactive preview of how this {tab === "therapy" ? "therapy program" : "assessment"} will render for patients.
          </p>
        </div>

        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-muted/60 border border-border w-fit">
          <button
            type="button"
            onClick={() => setViewport("desktop")}
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
              viewport === "desktop"
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Monitor className="w-3.5 h-3.5" /> Desktop
          </button>
          <button
            type="button"
            onClick={() => setViewport("mobile")}
            className={cn(
              "inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer",
              viewport === "mobile"
                ? "bg-background text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Smartphone className="w-3.5 h-3.5" /> Mobile
          </button>
        </div>
      </div>

      {!isValid && (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold">Showing last valid preview (JSON currently has issues):</span>{" "}
            {errors[0] || "Fix validation issues to update preview."}
          </div>
        </div>
      )}

      {/* Preview Stage */}
      <div
        className={cn(
          "mx-auto transition-all duration-200 rounded-2xl border border-border/70 bg-background/70 p-4 sm:p-5",
          viewport === "mobile" ? "max-w-[390px]" : "w-full",
          !isValid && "opacity-70"
        )}
      >
        {tab === "therapy" && therapyData ? (
          <div className="space-y-4">
            {/* Patient Therapy Card Preview */}
            <div
              className={cn(
                "relative overflow-hidden rounded-2xl p-5 text-white bg-gradient-to-br shadow-sm",
                GRADIENT_MAP[therapyData.gradientStyle || "teal"] || GRADIENT_MAP.teal
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/20 backdrop-blur-xs">
                      {therapyData.category}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-black/20">
                      {therapyData.resourceType}
                    </span>
                    {therapyData.difficultyLevel && (
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white/15">
                        {therapyData.difficultyLevel}
                      </span>
                    )}
                  </div>
                  <h4 className="text-lg sm:text-xl font-bold leading-snug">
                    {therapyData.emoji ? `${therapyData.emoji} ` : ""}
                    {therapyData.title}
                  </h4>
                </div>
              </div>

              <p className="text-xs sm:text-sm text-white/90 mt-2.5 leading-relaxed">
                {therapyData.description}
              </p>

              <div className="flex flex-wrap items-center gap-3 mt-4 pt-3 border-t border-white/20 text-xs text-white/90">
                {therapyData.durationMinutes && (
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> {therapyData.durationMinutes} min
                  </span>
                )}
                {therapyData.sessionCount && (
                  <span className="inline-flex items-center gap-1">
                    <Layers className="w-3.5 h-3.5" /> {therapyData.sessionCount} sessions
                  </span>
                )}
                {therapyData.durationWeeks && (
                  <span>{therapyData.durationWeeks} weeks</span>
                )}
                {therapyData.dailyMinutes && (
                  <span>{therapyData.dailyMinutes} min/day</span>
                )}
                {therapyData.audioUrl && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15">
                    <Headphones className="w-3 h-3" /> Audio
                  </span>
                )}
                {therapyData.videoUrl && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15">
                    <Video className="w-3 h-3" /> Video
                  </span>
                )}
              </div>
            </div>
          </div>
        ) : tab === "assessment" && assessmentData ? (
          <div className="space-y-5">
            {/* Assessment Header Card */}
            <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="p-2 rounded-xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
                    <ClipboardList className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/10 text-primary">
                    {assessmentData.category}
                  </span>
                  {assessmentData.code && (
                    <span className="text-[11px] font-mono text-muted-foreground">
                      {assessmentData.code}
                    </span>
                  )}
                </div>
                <span className="text-xs font-medium text-muted-foreground">
                  {questions.length} {questions.length === 1 ? "Question" : "Questions"}
                </span>
              </div>

              <h4 className="text-base sm:text-lg font-bold text-foreground">
                {assessmentData.title}
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {assessmentData.description}
              </p>
              {assessmentData.timeframe && (
                <p className="text-[11px] text-teal-600 dark:text-teal-400 font-medium">
                  Timeframe: {assessmentData.timeframe}
                </p>
              )}
            </div>

            {/* Interactive Question Stepper */}
            {currentQuestion && (
              <div className="rounded-2xl border border-border bg-card p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">
                    Question {safeIndex + 1} of {questions.length}
                  </span>
                  {currentQuestion.questionCode && (
                    <span className="font-mono text-[11px]">{currentQuestion.questionCode}</span>
                  )}
                </div>

                <p className="text-sm font-semibold text-foreground leading-snug">
                  {currentQuestion.questionText}
                </p>

                <div className="space-y-2">
                  {currentOptions.map((opt) => {
                    const isSelected = selectedAnswers[safeIndex] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setSelectedAnswers((prev) => ({ ...prev, [safeIndex]: opt.id }))
                        }
                        className={cn(
                          "w-full text-left px-3.5 py-2.5 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-2 transition-all cursor-pointer",
                          isSelected
                            ? "border-teal-500 bg-teal-500/10 text-foreground font-medium"
                            : "border-border bg-background/60 hover:bg-muted/60 text-foreground"
                        )}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <span className="w-5 h-5 rounded-full border border-border flex items-center justify-center text-[10px] font-bold shrink-0">
                            {opt.id}
                          </span>
                          <span className="truncate">{opt.label}</span>
                        </span>
                        {typeof opt.score === "number" && (
                          <span className="text-[11px] font-mono text-muted-foreground shrink-0">
                            {opt.score} pts
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-border/60">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safeIndex === 0}
                    onClick={() => setQuestionIndex((i) => Math.max(0, i - 1))}
                    className="text-xs gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" /> Previous
                  </Button>
                  <span className="text-[11px] text-muted-foreground inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-500" /> Preview only (not saved)
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={safeIndex >= questions.length - 1}
                    onClick={() => setQuestionIndex((i) => Math.min(questions.length - 1, i + 1))}
                    className="text-xs gap-1 cursor-pointer"
                  >
                    Next <ChevronRight className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="py-10 text-center text-xs text-muted-foreground">
            Paste or load a valid {tab} JSON payload on the left to see the live frontend preview.
          </div>
        )}
      </div>
    </Card>
  );
}
