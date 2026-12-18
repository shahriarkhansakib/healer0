"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { toast } from "sonner";
import {
  CheckCircle2,
  ClipboardList,
  Code2,
  Copy,
  FileJson,
  HeartPulse,
  Loader2,
  Pencil,
  Sparkles,
  Trash2,
  Upload,
  AlertCircle,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { JsonStudioPreview } from "@/components/features/admin/json-studio-preview";
import {
  createAssessmentApi,
  createTherapyProgramApi,
  deleteAssessmentApi,
  deleteTherapyProgramApi,
  fetchAdminAssessmentById,
  fetchAdminAssessments,
  fetchAdminTherapyPrograms,
  updateAssessmentApi,
  updateTherapyProgramApi,
  type AdminAssessmentDetail,
  type AdminAssessmentSummary,
  type AdminTherapyProgram,
} from "@/lib/api/admin";

type StudioTab = "therapy" | "assessment";
type AssessmentExampleFormat = "classic" | "normalized";

const TherapyProgramJsonSchema = z.object({
  title: z.string().min(1, "title is required").max(255),
  resourceType: z.enum(["Therapy", "Meditation", "Exercise", "Relaxation"]),
  category: z.string().min(1, "category is required").max(100),
  description: z.string().min(1, "description is required").max(2000),
  difficultyLevel: z.enum(["Beginner", "Intermediate", "Advanced"]).optional(),
  durationMinutes: z.number().int().min(1).max(300).optional(),
  sessionCount: z.number().int().min(1).max(100).optional(),
  durationWeeks: z.number().int().min(1).max(52).optional(),
  dailyMinutes: z.number().int().min(1).max(120).optional(),
  emoji: z.string().max(20).optional(),
  gradientStyle: z.string().max(50).optional(),
  audioUrl: z.string().url("audioUrl must be a valid URL").optional(),
  videoUrl: z.string().url("videoUrl must be a valid URL").optional(),
});

const AssessmentOptionJsonSchema = z.object({
  id: z.string().min(1).max(64),
  label: z.string().min(1).max(500),
  score: z.number(),
});

const AssessmentQuestionJsonSchema = z
  .object({
    questionCode: z.string().min(1).max(100).optional(),
    questionText: z.string().min(1, "questionText is required").max(1000),
    options: z.array(AssessmentOptionJsonSchema).min(2).optional(),
    optionA: z.string().min(1).max(255).optional(),
    optionB: z.string().min(1).max(255).optional(),
    optionC: z.string().min(1).max(255).optional(),
    optionD: z.string().min(1).max(255).optional(),
    optionE: z.string().max(255).optional(),
    scoreMapping: z.record(z.string(), z.number()).optional(),
    orderIndex: z.number().int().min(0).optional(),
  })
  .refine(
    (q) =>
      (Array.isArray(q.options) && q.options.length >= 2) ||
      (!!q.optionA && !!q.optionB && !!q.optionC && !!q.optionD),
    {
      message:
        "Each question must provide either options (min 2 items) or optionA through optionD.",
    },
  );

const AssessmentJsonSchema = z.object({
  code: z.string().min(1).max(100).optional(),
  title: z.string().min(1, "title is required").max(255),
  category: z.string().min(1, "category is required").max(100),
  description: z.string().min(1, "description is required").max(2000),
  timeframe: z.string().max(500).optional(),
  scoringConfig: z.record(z.string(), z.unknown()).optional(),
  officialReferenceBands: z.record(z.string(), z.unknown()).optional(),
  questions: z.array(AssessmentQuestionJsonSchema).min(1, "At least 1 question is required"),
});

const THERAPY_EXAMPLE_JSON = JSON.stringify(
  {
    title: "Mindful Breathing & Anxiety Reset",
    resourceType: "Therapy",
    category: "CBT",
    description:
      "An 8-session structured CBT and breathwork program to reduce daily anxiety and cognitive rumination.",
    difficultyLevel: "Beginner",
    durationMinutes: 15,
    sessionCount: 8,
    durationWeeks: 4,
    dailyMinutes: 15,
    emoji: "🌿",
    gradientStyle: "emerald",
    audioUrl: "https://example.com/audio/session-1.mp3",
    videoUrl: "https://example.com/video/session-1.mp4",
  },
  null,
  2,
);

const ASSESSMENT_CLASSIC_EXAMPLE_JSON = JSON.stringify(
  {
    code: "gad_custom",
    title: "Generalized Anxiety Check-In",
    category: "Anxiety",
    description: "A short screening questionnaire to reflect on recent worry and restlessness.",
    timeframe: "past_2_weeks",
    questions: [
      {
        questionCode: "gad_custom_01",
        questionText: "Over the last 2 weeks, how often have you felt nervous, anxious, or on edge?",
        optionA: "Not at all",
        optionB: "Several days",
        optionC: "More than half the days",
        optionD: "Nearly every day",
        optionE: "Prefer not to say",
        scoreMapping: { A: 0, B: 1, C: 2, D: 3, E: 0 },
        orderIndex: 0,
      },
      {
        questionCode: "gad_custom_02",
        questionText: "Over the last 2 weeks, how often have you had trouble relaxing?",
        optionA: "Not at all",
        optionB: "Several days",
        optionC: "More than half the days",
        optionD: "Nearly every day",
        scoreMapping: { A: 0, B: 1, C: 2, D: 3 },
        orderIndex: 1,
      },
    ],
  },
  null,
  2,
);

const ASSESSMENT_NORMALIZED_EXAMPLE_JSON = JSON.stringify(
  {
    code: "stress_checkin",
    title: "Perceived Stress Quick Check",
    category: "Stress",
    description: "Self-reflection on perceived stress and coping balance over the past 14 days.",
    timeframe: "past_2_weeks",
    questions: [
      {
        questionCode: "stress_01",
        questionText: "In the past 14 days, how often did you feel overwhelmed by daily demands?",
        orderIndex: 0,
        options: [
          { id: "opt_0", label: "Never", score: 0 },
          { id: "opt_1", label: "Rarely", score: 1 },
          { id: "opt_2", label: "Sometimes", score: 2 },
          { id: "opt_3", label: "Often", score: 3 },
          { id: "opt_4", label: "Always", score: 4 },
        ],
      },
    ],
  },
  null,
  2,
);

interface ValidationResult {
  valid: boolean;
  parsed?: unknown;
  errors: string[];
}

function validateJsonInput(rawText: string, tab: StudioTab): ValidationResult {
  if (!rawText.trim()) {
    return { valid: false, errors: ["Paste JSON or load an example to begin."] };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid JSON syntax.";
    return { valid: false, errors: [`JSON syntax error: ${message}`] };
  }

  const schema = tab === "therapy" ? TherapyProgramJsonSchema : AssessmentJsonSchema;
  const check = schema.safeParse(parsed);
  if (!check.success) {
    const issues = check.error.issues.map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join(".") : "root";
      return `${path}: ${issue.message}`;
    });
    return { valid: false, errors: issues };
  }

  return { valid: true, parsed: check.data, errors: [] };
}

function serializeTherapyProgramForEditor(prog: AdminTherapyProgram): string {
  const payload: Record<string, unknown> = {
    title: prog.title,
    resourceType: prog.resourceType,
    category: prog.category,
    description: prog.description,
    difficultyLevel: prog.difficultyLevel,
    durationMinutes: prog.durationMinutes,
    sessionCount: prog.sessionCount,
    durationWeeks: prog.durationWeeks,
    dailyMinutes: prog.dailyMinutes,
    emoji: prog.emoji,
    gradientStyle: prog.gradientStyle,
  };
  if (prog.audioUrl) payload.audioUrl = prog.audioUrl;
  if (prog.videoUrl) payload.videoUrl = prog.videoUrl;
  return JSON.stringify(payload, null, 2);
}

function serializeAssessmentForEditor(detail: AdminAssessmentDetail): string {
  const payload: Record<string, unknown> = {};
  if (detail.code) payload.code = detail.code;
  payload.title = detail.title;
  payload.category = detail.category;
  payload.description = detail.description;
  if (detail.timeframe) payload.timeframe = detail.timeframe;
  if (detail.scoringConfig) payload.scoringConfig = detail.scoringConfig;
  if (detail.officialReferenceBands) {
    payload.officialReferenceBands = detail.officialReferenceBands;
  }

  payload.questions = detail.questions.map((q) => {
    const item: Record<string, unknown> = {};
    if (q.questionCode) item.questionCode = q.questionCode;
    item.questionText = q.questionText;
    item.orderIndex = q.orderIndex;

    if (q.optionA && q.optionB && q.optionC && q.optionD) {
      item.optionA = q.optionA;
      item.optionB = q.optionB;
      item.optionC = q.optionC;
      item.optionD = q.optionD;
      if (q.optionE) item.optionE = q.optionE;
      if (q.scoreMapping) item.scoreMapping = q.scoreMapping;
    } else if (Array.isArray(q.options) && q.options.length > 0) {
      item.options = q.options;
    }

    return item;
  });

  return JSON.stringify(payload, null, 2);
}

/**
 * Interactive Admin JSON Studio for inspecting example payloads, validating JSON,
 * and publishing, editing, or deleting Therapy Programs and Patient Assessments.
 */
export function TherapyAssessmentJsonStudio() {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const editorCardRef = useRef<HTMLDivElement | null>(null);

  const [activeTab, setActiveTab] = useState<StudioTab>("therapy");
  const [assessmentFormat, setAssessmentFormat] = useState<AssessmentExampleFormat>("classic");
  const [therapyJson, setTherapyJson] = useState<string>(THERAPY_EXAMPLE_JSON);
  const [assessmentJson, setAssessmentJson] = useState<string>(ASSESSMENT_CLASSIC_EXAMPLE_JSON);

  const [editingTherapy, setEditingTherapy] = useState<{ id: string; title: string } | null>(null);
  const [editingAssessment, setEditingAssessment] = useState<{ id: string; title: string } | null>(
    null,
  );
  const [loadingAssessmentId, setLoadingAssessmentId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    type: StudioTab;
    id: string;
    title: string;
  } | null>(null);

  const activeJson = activeTab === "therapy" ? therapyJson : assessmentJson;
  const setActiveJson = activeTab === "therapy" ? setTherapyJson : setAssessmentJson;
  const activeEditing = activeTab === "therapy" ? editingTherapy : editingAssessment;

  const activeExample =
    activeTab === "therapy"
      ? THERAPY_EXAMPLE_JSON
      : assessmentFormat === "classic"
        ? ASSESSMENT_CLASSIC_EXAMPLE_JSON
        : ASSESSMENT_NORMALIZED_EXAMPLE_JSON;

  const validation = useMemo(
    () => validateJsonInput(activeJson, activeTab),
    [activeJson, activeTab],
  );

  const [lastValidPreview, setLastValidPreview] = useState<{
    therapy: unknown;
    assessment: unknown;
  }>({
    therapy: null,
    assessment: null,
  });

  useEffect(() => {
    const timer = setTimeout(() => {
      if (validation.valid && validation.parsed !== undefined) {
        setLastValidPreview((prev) => ({
          ...prev,
          [activeTab]: validation.parsed,
        }));
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [validation.valid, validation.parsed, activeTab]);

  const therapyQuery = useQuery<AdminTherapyProgram[]>({
    queryKey: ["admin-therapy-programs"],
    queryFn: fetchAdminTherapyPrograms,
  });

  const assessmentsQuery = useQuery<AdminAssessmentSummary[]>({
    queryKey: ["admin-assessments"],
    queryFn: fetchAdminAssessments,
  });

  const createTherapyMutation = useMutation({
    mutationFn: (payload: unknown) => createTherapyProgramApi(payload),
    onSuccess: (created) => {
      toast.success(`Therapy program "${created.title}" added successfully.`);
      queryClient.invalidateQueries({ queryKey: ["admin-therapy-programs"] });
      queryClient.invalidateQueries({ queryKey: ["therapy-programs"] });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to create therapy program.";
      toast.error(message);
    },
  });

  const createAssessmentMutation = useMutation({
    mutationFn: (payload: unknown) => createAssessmentApi(payload),
    onSuccess: (created) => {
      toast.success(`Assessment "${created.title}" added successfully.`);
      queryClient.invalidateQueries({ queryKey: ["admin-assessments"] });
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to create assessment.";
      toast.error(message);
    },
  });

  const updateTherapyMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: unknown }) =>
      updateTherapyProgramApi(id, payload),
    onSuccess: (updated) => {
      toast.success(`Therapy program "${updated.title}" updated.`);
      setEditingTherapy(null);
      queryClient.invalidateQueries({ queryKey: ["admin-therapy-programs"] });
      queryClient.invalidateQueries({ queryKey: ["therapy-programs"] });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to update therapy program.";
      toast.error(message);
    },
  });

  const updateAssessmentMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: unknown }) =>
      updateAssessmentApi(id, payload),
    onSuccess: (updated) => {
      toast.success(`Assessment "${updated.title}" updated.`);
      setEditingAssessment(null);
      queryClient.invalidateQueries({ queryKey: ["admin-assessments"] });
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to update assessment.";
      toast.error(message);
    },
  });

  const deleteTherapyMutation = useMutation({
    mutationFn: (id: string) => deleteTherapyProgramApi(id),
    onSuccess: (_data, deletedId) => {
      toast.success("Therapy program deleted.");
      if (editingTherapy?.id === deletedId) {
        setEditingTherapy(null);
      }
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-therapy-programs"] });
      queryClient.invalidateQueries({ queryKey: ["therapy-programs"] });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to delete therapy program.";
      toast.error(message);
    },
  });

  const deleteAssessmentMutation = useMutation({
    mutationFn: (id: string) => deleteAssessmentApi(id),
    onSuccess: (_data, deletedId) => {
      toast.success("Assessment deleted.");
      if (editingAssessment?.id === deletedId) {
        setEditingAssessment(null);
      }
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-assessments"] });
      queryClient.invalidateQueries({ queryKey: ["assessments"] });
    },
    onError: (err: unknown) => {
      const message = err instanceof Error ? err.message : "Failed to delete assessment.";
      toast.error(message);
    },
  });

  const isSubmitting =
    activeTab === "therapy"
      ? createTherapyMutation.isPending || updateTherapyMutation.isPending
      : createAssessmentMutation.isPending || updateAssessmentMutation.isPending;

  const isDeleting = deleteTherapyMutation.isPending || deleteAssessmentMutation.isPending;

  const handleLoadExample = () => {
    setActiveJson(activeExample);
    toast.success("Loaded example JSON into editor.");
  };

  const handleFormatJson = () => {
    try {
      const parsed: unknown = JSON.parse(activeJson);
      setActiveJson(JSON.stringify(parsed, null, 2));
    } catch {
      toast.error("Cannot format: fix JSON syntax errors first.");
    }
  };

  const handleCopyExample = async () => {
    try {
      await navigator.clipboard.writeText(activeExample);
      toast.success("Copied example JSON to clipboard.");
    } catch {
      toast.error("Unable to copy to clipboard.");
    }
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      setActiveJson(content);
      toast.success(`Loaded "${file.name}" into editor.`);
    };
    reader.onerror = () => {
      toast.error("Failed to read the selected JSON file.");
    };
    reader.readAsText(file);
    event.target.value = "";
  };

  const handleSubmit = () => {
    if (!validation.valid || validation.parsed === undefined) {
      toast.error("Please fix the JSON validation errors before submitting.");
      return;
    }
    if (activeTab === "therapy") {
      if (editingTherapy) {
        updateTherapyMutation.mutate({ id: editingTherapy.id, payload: validation.parsed });
      } else {
        createTherapyMutation.mutate(validation.parsed);
      }
      return;
    }

    if (editingAssessment) {
      updateAssessmentMutation.mutate({ id: editingAssessment.id, payload: validation.parsed });
    } else {
      createAssessmentMutation.mutate(validation.parsed);
    }
  };

  const handleEditTherapy = (prog: AdminTherapyProgram) => {
    setActiveTab("therapy");
    setTherapyJson(serializeTherapyProgramForEditor(prog));
    setEditingTherapy({ id: prog.id, title: prog.title });
    editorCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    toast.success(`Loaded "${prog.title}" into editor for editing.`);
  };

  const handleEditAssessment = async (item: AdminAssessmentSummary) => {
    setLoadingAssessmentId(item.id);
    try {
      const detail = await fetchAdminAssessmentById(item.id);
      setActiveTab("assessment");
      setAssessmentJson(serializeAssessmentForEditor(detail));
      setEditingAssessment({ id: detail.id, title: detail.title });
      editorCardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      toast.success(`Loaded "${detail.title}" into editor for editing.`);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to load assessment details.";
      toast.error(message);
    } finally {
      setLoadingAssessmentId(null);
    }
  };

  const handleCancelEdit = () => {
    if (activeTab === "therapy") {
      setEditingTherapy(null);
    } else {
      setEditingAssessment(null);
    }
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.type === "therapy") {
      deleteTherapyMutation.mutate(deleteTarget.id);
    } else {
      deleteAssessmentMutation.mutate(deleteTarget.id);
    }
  };

  return (
    <div className="space-y-6">
      {/* Segmented Tab Switcher */}
      <div className="inline-flex p-1 rounded-xl bg-muted border border-border/60">
        <button
          type="button"
          onClick={() => setActiveTab("therapy")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === "therapy"
              ? "bg-card text-foreground shadow-xs border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <HeartPulse className="w-4 h-4" />
          Therapy Program JSON
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("assessment")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeTab === "assessment"
              ? "bg-card text-foreground shadow-xs border border-border/60"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          Patient Assessment JSON
        </button>
      </div>

      {/* Main Editor & Example Grid */}
      <div ref={editorCardRef} className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: JSON Editor */}
        <Card className="xl:col-span-7">
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  <FileJson className="w-4 h-4 text-primary" />
                  {activeTab === "therapy"
                    ? editingTherapy
                      ? "Edit Therapy Program JSON"
                      : "Create Therapy Program from JSON"
                    : editingAssessment
                      ? "Edit Patient Assessment JSON"
                      : "Create Patient Assessment from JSON"}
                </CardTitle>
                <CardDescription className="text-xs mt-1">
                  {activeTab === "therapy"
                    ? editingTherapy
                      ? `Updates existing program via PATCH /api/therapy/programs/${editingTherapy.id}.`
                      : "Posts directly to POST /api/therapy/programs and publishes to /patient/therapy."
                    : editingAssessment
                      ? `Updates existing assessment via PATCH /api/assessments/${editingAssessment.id}.`
                      : "Posts directly to POST /api/assessments and publishes to /patient/assessments."}
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button type="button" variant="outline" size="sm" onClick={handleLoadExample}>
                  <Sparkles className="w-3.5 h-3.5" />
                  Load Example
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={handleFormatJson}>
                  <Code2 className="w-3.5 h-3.5" />
                  Format
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload .json
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setActiveJson("")}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {activeEditing && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-300">
                <span className="font-medium truncate">
                  Editing: <strong className="font-semibold">{activeEditing.title}</strong>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelEdit}
                  className="h-7 px-2 text-xs shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  Cancel Edit
                </Button>
              </div>
            )}

            <textarea
              value={activeJson}
              onChange={(e) => setActiveJson(e.target.value)}
              spellCheck={false}
              aria-label="JSON payload editor"
              placeholder="Paste valid JSON payload here..."
              className="w-full min-h-[360px] p-3.5 rounded-xl bg-muted/40 border border-border font-mono text-xs leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-primary/25 resize-y"
            />

            {/* Fixed minimum-height validation status box to avoid layout shift */}
            <div
              className={`min-h-[56px] p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                validation.valid
                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300"
                  : "bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300"
              }`}
            >
              {validation.valid ? (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Valid JSON schema</div>
                    <div className="opacity-85 mt-0.5">
                      Ready to submit to the backend API.
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-semibold">Validation issues</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {validation.errors.slice(0, 4).map((err) => (
                        <li key={err}>{err}</li>
                      ))}
                      {validation.errors.length > 4 && (
                        <li>+{validation.errors.length - 4} more issues</li>
                      )}
                    </ul>
                  </div>
                </>
              )}
            </div>

            <div className="flex items-center justify-end gap-3">
              {activeEditing && (
                <Button type="button" variant="outline" onClick={handleCancelEdit}>
                  Cancel Edit
                </Button>
              )}
              <Button
                type="button"
                onClick={handleSubmit}
                disabled={!validation.valid || isSubmitting}
                className="font-semibold"
              >
                {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                {activeEditing
                  ? "Save Changes"
                  : activeTab === "therapy"
                    ? "Publish Therapy Program"
                    : "Publish Assessment"}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Live Frontend Preview */}
        <div className="xl:col-span-12">
          <JsonStudioPreview
            tab={activeTab}
            parsedData={
              validation.valid && validation.parsed !== undefined
                ? validation.parsed
                : lastValidPreview[activeTab]
            }
            isValid={validation.valid}
            errors={validation.errors}
          />
        </div>

        {/* Right: Example JSON Structure & Field Reference */}
        <Card className="xl:col-span-5">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base">Expected JSON Structure</CardTitle>
                <CardDescription className="text-xs mt-1">
                  Copy or load this verified schema structure.
                </CardDescription>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleCopyExample}>
                <Copy className="w-3.5 h-3.5" />
                Copy
              </Button>
            </div>

            {activeTab === "assessment" && (
              <div className="flex items-center gap-1.5 pt-2">
                <button
                  type="button"
                  onClick={() => setAssessmentFormat("classic")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border transition-colors ${
                    assessmentFormat === "classic"
                      ? "bg-primary/10 text-primary border-primary/30"
                      : "bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground"
                  }`}
                >
                  optionA–E + scoreMapping
                </button>
                <button
                  type="button"
                  onClick={() => setAssessmentFormat("normalized")}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border transition-colors ${
                    assessmentFormat === "normalized"
                      ? "bg-primary/10 text-primary border-primary/30"
                      : "bg-muted/40 text-muted-foreground border-border/60 hover:text-foreground"
                  }`}
                >
                  options[ ] Array
                </button>
              </div>
            )}
          </CardHeader>

          <CardContent className="space-y-4">
            <pre className="p-3.5 rounded-xl bg-muted/50 border border-border font-mono text-[11px] leading-relaxed overflow-x-auto max-h-[300px] text-foreground">
              <code>{activeExample}</code>
            </pre>

            <div className="space-y-2 text-xs">
              <div className="font-semibold text-foreground">Field Reference</div>
              {activeTab === "therapy" ? (
                <ul className="space-y-1.5 text-muted-foreground">
                  <li>
                    <code className="text-foreground font-mono">resourceType</code> (required):{" "}
                    <code>Therapy | Meditation | Exercise | Relaxation</code>
                  </li>
                  <li>
                    <code className="text-foreground font-mono">category</code> (required):{" "}
                    <code>DBT | CBT | ACT | Sleep | Anxiety | Focus | Relaxation</code>
                  </li>
                  <li>
                    <code className="text-foreground font-mono">difficultyLevel</code> (optional):{" "}
                    <code>Beginner | Intermediate | Advanced</code>
                  </li>
                  <li>
                    <code className="text-foreground font-mono">gradientStyle</code> (optional):{" "}
                    <code>purple | emerald | teal | green | blue | lime | ocean | mint</code>
                  </li>
                  <li>
                    <code className="text-foreground font-mono">durationMinutes, sessionCount, durationWeeks, dailyMinutes</code> (optional ints)
                  </li>
                </ul>
              ) : (
                <ul className="space-y-1.5 text-muted-foreground">
                  <li>
                    <code className="text-foreground font-mono">title, category, description</code> (required)
                  </li>
                  <li>
                    <code className="text-foreground font-mono">code, timeframe, scoringConfig, officialReferenceBands</code> (optional)
                  </li>
                  <li>
                    <code className="text-foreground font-mono">questions[]</code> (min 1):{" "}
                    <code>questionText</code> + either <code>optionA..optionD</code> (+ optional <code>optionE</code> &amp; <code>scoreMapping</code>) or <code>options: [&#123; id, label, score &#125;]</code>
                  </li>
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Existing Catalogue */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {activeTab === "therapy"
              ? `Published Therapy Programs (${therapyQuery.data?.length ?? 0})`
              : `Published Patient Assessments (${assessmentsQuery.data?.length ?? 0})`}
          </CardTitle>
          <CardDescription className="text-xs">
            Live records currently stored in the database and visible to patients.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activeTab === "therapy" ? (
            therapyQuery.isLoading ? (
              <div className="min-h-[160px] flex items-center justify-center text-xs text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading therapy programs…
              </div>
            ) : therapyQuery.isError ? (
              <div className="min-h-[160px] flex items-center justify-center text-xs text-rose-500">
                Failed to load therapy programs.
              </div>
            ) : (therapyQuery.data?.length ?? 0) === 0 ? (
              <div className="min-h-[160px] flex items-center justify-center text-xs text-muted-foreground">
                No therapy programs found yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {therapyQuery.data?.map((prog) => (
                  <div
                    key={prog.id}
                    className="p-3.5 rounded-xl border border-border/60 bg-muted/20 flex flex-col justify-between gap-2.5"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-sm text-foreground truncate">
                          {prog.emoji} {prog.title}
                        </span>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                          {prog.resourceType}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {prog.description}
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-muted-foreground">
                        <span>{prog.category}</span>
                        <span>•</span>
                        <span>{prog.difficultyLevel}</span>
                        <span>•</span>
                        <span>{prog.sessionCount} sessions</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-border/40">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditTherapy(prog)}
                        className="h-7 px-2.5 text-xs"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          setDeleteTarget({ type: "therapy", id: prog.id, title: prog.title })
                        }
                        className="h-7 px-2.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                      >
                        <Trash2 className="w-3 h-3" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : assessmentsQuery.isLoading ? (
            <div className="min-h-[160px] flex items-center justify-center text-xs text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading assessments…
            </div>
          ) : assessmentsQuery.isError ? (
            <div className="min-h-[160px] flex items-center justify-center text-xs text-rose-500">
              Failed to load assessments.
            </div>
          ) : (assessmentsQuery.data?.length ?? 0) === 0 ? (
            <div className="min-h-[160px] flex items-center justify-center text-xs text-muted-foreground">
              No assessments found yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {assessmentsQuery.data?.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-border/60 bg-muted/20 flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-foreground truncate">
                        {item.title}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
                        {item.totalQuestions} Qs
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">
                      {item.description}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1 text-[11px] text-muted-foreground">
                      <span>{item.category}</span>
                      {item.code && (
                        <>
                          <span>•</span>
                          <span className="font-mono">{item.code}</span>
                        </>
                      )}
                      {item.timeframe && (
                        <>
                          <span>•</span>
                          <span>{item.timeframe}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-border/40">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={loadingAssessmentId === item.id}
                      onClick={() => handleEditAssessment(item)}
                      className="h-7 px-2.5 text-xs"
                    >
                      {loadingAssessmentId === item.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Pencil className="w-3 h-3" />
                      )}
                      Edit
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setDeleteTarget({ type: "assessment", id: item.id, title: item.title })
                      }
                      className="h-7 px-2.5 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-500/10"
                    >
                      <Trash2 className="w-3 h-3" />
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-lg flex items-center gap-2 text-rose-600 dark:text-rose-400">
              <Trash2 className="w-5 h-5" />
              Delete {deleteTarget?.type === "therapy" ? "Therapy Program" : "Assessment"}
            </DialogTitle>
            <DialogDescription>
              Are you sure you want to delete{" "}
              <strong className="text-foreground">{deleteTarget?.title}</strong>?{" "}
              {deleteTarget?.type === "therapy"
                ? "This action cannot be undone and will remove any patient progress linked to this program."
                : "This action cannot be undone and will remove all associated questions and patient results."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="ghost"
              disabled={isDeleting}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="font-semibold"
            >
              {isDeleting && <Loader2 className="w-4 h-4 animate-spin" />}
              Delete Permanently
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
