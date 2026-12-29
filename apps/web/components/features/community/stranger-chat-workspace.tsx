"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Flag,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareDashed,
  Phone,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Unlock,
  UserX,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";

const StrangerAudioCallBar = dynamic(
  () => import("./stranger-audio-call-bar").then((m) => m.StrangerAudioCallBar),
  { ssr: false },
);

interface StrangerChatWorkspaceProps {
  onBackToGroups: () => void;
}

interface SanitizedStrangerMessage {
  id: string;
  sender: "me" | "stranger" | "system";
  messageText: string;
  aiModerationStatus: string;
  createdAt: string;
}

interface StrangerAudioCallDto {
  status: "idle" | "requested" | "active";
  requestedByMe: boolean;
  requestedByPartner: boolean;
  startedAt: string | null;
}

interface StrangerCredentialShareDto {
  unlocked: boolean;
  requestedByMe: boolean;
  requestedByPartner: boolean;
}

interface StrangerSessionDto {
  id: string;
  mySlot: "A" | "B";
  myAlias: string;
  myAvatarColor: string;
  partnerAlias: string;
  partnerAvatarColor: string;
  topic: string | null;
  piiUnlocked: boolean;
  credentialShare: StrangerCredentialShareDto;
  partnerTyping: boolean;
  totalMessages: number;
  canRequestAudio: boolean;
  audioCall: StrangerAudioCallDto;
  createdAt: string;
}

interface StrangerStateResponse {
  state: "idle" | "waiting" | "active" | "ended";
  livekitConfigured: boolean;
  waiting?: {
    topic: string | null;
    queuedAt: string;
  };
  session?: StrangerSessionDto;
  messages?: SanitizedStrangerMessage[];
  messagesDelta?: boolean;
  endedReason?: "partner_left" | "timeout" | "self_ended";
}

interface SendMessageResponse {
  message: SanitizedStrangerMessage;
  crisisGuidance?: string;
}

const STRANGER_TOPICS = [
  "Anxiety Recovery",
  "Academic Pressure",
  "Sleep Improvement",
  "Stress Management",
  "Depression Support",
  "Just Vent",
] as const;

const REPORT_REASONS = [
  "Harassment or abusive language",
  "Inappropriate or sexual content",
  "Spam or promotional links",
  "Pressuring for personal information",
  "Self-harm or urgent safety concern",
  "Other",
] as const;

const COLOR_BADGES: Record<string, string> = {
  emerald: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  sky: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  indigo: "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  violet: "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  amber: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  rose: "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  teal: "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  cyan: "bg-cyan-500/15 text-cyan-700 dark:text-cyan-300",
};

export function StrangerChatWorkspace({ onBackToGroups }: StrangerChatWorkspaceProps) {
  const queryClient = useQueryClient();

  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [lastSessionId, setLastSessionId] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [piiWarning, setPiiWarning] = useState<string | null>(null);
  const [crisisAlert, setCrisisAlert] = useState<string | null>(null);
  const [waitSeconds, setWaitSeconds] = useState(0);

  // Report modal state
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState("");
  const [blockUser, setBlockUser] = useState(true);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const lastTypingSentRef = useRef<number>(0);

  const stateQueryKey = ["stranger-chat", "state", lastSessionId] as const;

  const { data: strangerState, isLoading } = useQuery<StrangerStateResponse>({
    queryKey: stateQueryKey,
    queryFn: async () => {
      const cached = queryClient.getQueryData<StrangerStateResponse>(stateQueryKey);
      const params = new URLSearchParams();
      if (lastSessionId) {
        params.set("lastSessionId", lastSessionId);
      }

      const confirmedMessages =
        cached?.state === "active"
          ? (cached.messages ?? []).filter((m) => !m.id.startsWith("optimistic-"))
          : [];
      const lastConfirmed = confirmedMessages[confirmedMessages.length - 1];

      if (cached?.state === "active" && cached.session?.id && lastConfirmed) {
        params.set("sessionId", cached.session.id);
        params.set("after", lastConfirmed.createdAt);
      }

      const qs = params.toString() ? `?${params.toString()}` : "";
      const res = await apiFetch<StrangerStateResponse>(`/community/stranger/state${qs}`);

      if (
        res.messagesDelta &&
        res.state === "active" &&
        cached?.state === "active" &&
        res.session?.id &&
        res.session.id === cached.session?.id
      ) {
        const byId = new Map<string, SanitizedStrangerMessage>();
        const optimisticItems: SanitizedStrangerMessage[] = [];

        for (const msg of cached.messages ?? []) {
          if (msg.id.startsWith("optimistic-")) {
            optimisticItems.push(msg);
          } else {
            byId.set(msg.id, msg);
          }
        }
        for (const msg of res.messages ?? []) {
          byId.set(msg.id, msg);
        }

        const confirmedSorted = Array.from(byId.values()).sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        );

        return {
          ...res,
          messages: [...confirmedSorted, ...optimisticItems],
          messagesDelta: false,
        };
      }

      return res;
    },
    refetchInterval: (query) => {
      const data = query.state.data;
      const current = data?.state;
      if (current === "waiting") return 1500;
      if (current === "active") {
        if (data?.session?.partnerTyping) return 1200;
        const msgs = data?.messages;
        const lastMsg = msgs && msgs.length > 0 ? msgs[msgs.length - 1] : null;
        if (lastMsg && Date.now() - new Date(lastMsg.createdAt).getTime() < 15_000) {
          return 1200;
        }
        return 2500;
      }
      return false;
    },
    refetchIntervalInBackground: false,
  });

  // Track active session id so we can detect when the partner disconnects
  useEffect(() => {
    if (strangerState?.state === "active" && strangerState.session?.id) {
      setLastSessionId(strangerState.session.id);
    }
  }, [strangerState?.state, strangerState?.session?.id]);

  // Queue wait timer
  useEffect(() => {
    if (strangerState?.state !== "waiting") {
      setWaitSeconds(0);
      return;
    }
    const startMs = strangerState.waiting?.queuedAt
      ? new Date(strangerState.waiting.queuedAt).getTime()
      : Date.now();
    const update = () => setWaitSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [strangerState?.state, strangerState?.waiting?.queuedAt]);

  // Auto-scroll messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [strangerState?.messages?.length]);

  // Leave queue on tab close if waiting
  useEffect(() => {
    const handleUnload = () => {
      if (strangerState?.state === "waiting") {
        navigator.sendBeacon?.("/api/community/stranger/queue/leave");
      }
    };
    window.addEventListener("beforeunload", handleUnload);
    return () => window.removeEventListener("beforeunload", handleUnload);
  }, [strangerState?.state]);

  const invalidateState = () => {
    void queryClient.invalidateQueries({ queryKey: ["stranger-chat", "state"] });
  };

  const joinQueueMutation = useMutation({
    mutationFn: (topic: string | null) =>
      apiFetch<StrangerStateResponse>("/community/stranger/queue/join", {
        method: "POST",
        body: JSON.stringify({ topic }),
      }),
    onSuccess: (res) => {
      setCrisisAlert(null);
      setPiiWarning(null);
      const nextSessionId = res.session?.id ?? null;
      setLastSessionId(nextSessionId);
      queryClient.setQueryData<StrangerStateResponse>(
        ["stranger-chat", "state", nextSessionId],
        res,
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const leaveQueueMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>("/community/stranger/queue/leave", {
        method: "POST",
      }),
    onSuccess: () => {
      setLastSessionId(null);
      queryClient.setQueryData<StrangerStateResponse>(
        ["stranger-chat", "state", null],
        (old) => ({
          state: "idle",
          livekitConfigured:
            old?.livekitConfigured ?? strangerState?.livekitConfigured ?? false,
        }),
      );
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const sendMessageMutation = useMutation({
    mutationFn: (messageText: string) =>
      apiFetch<SendMessageResponse>("/community/stranger/session/messages", {
        method: "POST",
        body: JSON.stringify({ messageText }),
      }),
    onMutate: async (messageText: string) => {
      const queryKey = ["stranger-chat", "state", lastSessionId] as const;
      await queryClient.cancelQueries({ queryKey });

      const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticMessage: SanitizedStrangerMessage = {
        id: optimisticId,
        sender: "me",
        messageText,
        aiModerationStatus: "Approved",
        createdAt: new Date().toISOString(),
      };

      queryClient.setQueryData<StrangerStateResponse>(queryKey, (old) => {
        if (!old || old.state !== "active" || !old.session) return old;
        return {
          ...old,
          session: {
            ...old.session,
            totalMessages: old.session.totalMessages + 1,
          },
          messages: [...(old.messages ?? []), optimisticMessage],
        };
      });

      setInputText("");
      setPiiWarning(null);

      return { optimisticId, submittedText: messageText, queryKey };
    },
    onSuccess: (res, _vars, context) => {
      if (context) {
        queryClient.setQueryData<StrangerStateResponse>(context.queryKey, (old) => {
          if (!old || old.state !== "active") return old;
          const existing = old.messages ?? [];
          const hasConfirmed = existing.some((m) => m.id === res.message.id);
          const nextMessages = hasConfirmed
            ? existing.filter((m) => m.id !== context.optimisticId)
            : existing.map((m) =>
                m.id === context.optimisticId ? res.message : m,
              );
          return {
            ...old,
            messages: nextMessages,
          };
        });
      }
      if (res.crisisGuidance) {
        setCrisisAlert(res.crisisGuidance);
      }
    },
    onError: (err: Error, _vars, context) => {
      if (context) {
        queryClient.setQueryData<StrangerStateResponse>(context.queryKey, (old) => {
          if (!old || old.state !== "active" || !old.session) return old;
          const existing = old.messages ?? [];
          const removed = existing.some((m) => m.id === context.optimisticId);
          if (!removed) return old;
          return {
            ...old,
            session: {
              ...old.session,
              totalMessages: Math.max(0, old.session.totalMessages - 1),
            },
            messages: existing.filter((m) => m.id !== context.optimisticId),
          };
        });
        setInputText((curr) => (curr ? curr : context.submittedText));
      }
      setPiiWarning(err.message);
      toast.error(err.message);
    },
  });

  const requestCredentialShareMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>("/community/stranger/session/credential/request", {
        method: "POST",
      }),
    onSuccess: () => {
      toast.info("Credential sharing request sent to stranger...");
      invalidateState();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const credentialConsentMutation = useMutation({
    mutationFn: (decision: "accepted" | "declined") =>
      apiFetch<{ ok: boolean; piiUnlocked: boolean; myConsent: string }>(
        "/community/stranger/session/credential-consent",
        {
          method: "POST",
          body: JSON.stringify({ decision }),
        },
      ),
    onSuccess: (res) => {
      if (res.piiUnlocked) {
        toast.success("Both strangers agreed — credential sharing is now unlocked.");
      } else {
        toast.info("Declined — strict anonymity remains active.");
      }
      invalidateState();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const requestAudioMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>("/community/stranger/session/audio/request", {
        method: "POST",
      }),
    onSuccess: () => {
      toast.info("Audio call request sent to stranger...");
      invalidateState();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const respondAudioMutation = useMutation({
    mutationFn: (decision: "accepted" | "declined") =>
      apiFetch<{ ok: boolean }>("/community/stranger/session/audio/respond", {
        method: "POST",
        body: JSON.stringify({ decision }),
      }),
    onSuccess: (_, decision) => {
      if (decision === "accepted") {
        toast.success("Audio call accepted — connecting...");
      }
      invalidateState();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const endAudioMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>("/community/stranger/session/audio/end", {
        method: "POST",
      }),
    onSuccess: () => {
      toast.info("Audio call ended.");
      invalidateState();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const nextStrangerMutation = useMutation({
    mutationFn: () =>
      apiFetch<StrangerStateResponse>("/community/stranger/session/next", {
        method: "POST",
      }),
    onSuccess: (res) => {
      setInputText("");
      setPiiWarning(null);
      setCrisisAlert(null);
      const nextSessionId = res.session?.id ?? null;
      setLastSessionId(nextSessionId);
      queryClient.setQueryData<StrangerStateResponse>(
        ["stranger-chat", "state", nextSessionId],
        res,
      );
      toast.info("Disconnected and searching for a new stranger...");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const endSessionMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>("/community/stranger/session/end", {
        method: "POST",
      }),
    onSuccess: () => {
      setInputText("");
      setPiiWarning(null);
      setCrisisAlert(null);
      setLastSessionId(null);
      queryClient.setQueryData<StrangerStateResponse>(
        ["stranger-chat", "state", null],
        (old) => ({
          state: "idle",
          livekitConfigured:
            old?.livekitConfigured ?? strangerState?.livekitConfigured ?? false,
        }),
      );
      toast.success("Chat ended and messages permanently cleared.");
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reportMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean }>("/community/stranger/session/report", {
        method: "POST",
        body: JSON.stringify({
          reason: reportReason,
          details: reportDetails.trim() || undefined,
          blockUser,
          sessionId: strangerState?.session?.id ?? lastSessionId ?? undefined,
        }),
      }),
    onSuccess: () => {
      setIsReportOpen(false);
      setReportDetails("");
      setLastSessionId(null);
      toast.success("Report submitted. Session closed and safety team notified.");
      invalidateState();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const handleInputChange = (value: string) => {
    setInputText(value);
    if (piiWarning) setPiiWarning(null);

    const now = Date.now();
    if (value.trim() && now - lastTypingSentRef.current > 2500) {
      lastTypingSentRef.current = now;
      void apiFetch("/community/stranger/session/typing", { method: "POST" }).catch(() => {});
    }
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    sendMessageMutation.mutate(trimmed);
  };

  const currentState = strangerState?.state ?? "idle";
  const session = strangerState?.session;
  const messages = strangerState?.messages ?? [];

  const showConsentModal = Boolean(
    currentState === "active" && session?.credentialShare.requestedByPartner,
  );

  const showIncomingAudioModal = Boolean(
    currentState === "active" && session?.audioCall.requestedByPartner,
  );

  if (isLoading) {
    return (
      <div className="max-w-4xl mx-auto py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
        <Loader2 className="w-7 h-7 animate-spin text-primary" />
        <p className="text-xs font-medium">Loading Anonymous Stranger Chat...</p>
      </div>
    );
  }

  return (
    <div className="w-full max-w-5xl mx-auto space-y-4 sm:space-y-6 animate-in fade-in-50 duration-200">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={onBackToGroups}
          className="gap-1.5 sm:gap-2 text-xs font-semibold rounded-xl px-2.5 sm:px-3"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Support Groups</span>
        </Button>

        <div className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1 rounded-full text-[10px] sm:text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>1-on-1 Zero-History Anonymous Mode</span>
        </div>
      </div>

      {/* =================================================================== */}
      {/* STATE 1: LOBBY                                                      */}
      {/* =================================================================== */}
      {currentState === "idle" && (
        <Card className="p-4 sm:p-6 md:p-8 rounded-2xl sm:rounded-3xl border shadow-xs space-y-5 sm:space-y-7 bg-card">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-primary/10 text-primary border border-primary/20">
              <Shuffle className="w-3.5 h-3.5" />
              <span>Two Strangers · Peer Support</span>
            </div>
            <h1 className="text-xl sm:text-2xl md:text-3xl font-extrabold tracking-tight">
              Talk 1-on-1 with a Stranger, Fully Anonymous
            </h1>
            <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
              Get paired instantly with another peer. Neither of you sees names, profiles, or account
              details. Messages vanish permanently the moment you click <strong>Next</strong> or{" "}
              <strong>End Chat</strong>.
            </p>
          </div>

          {/* Safety highlights */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="p-4 rounded-2xl bg-muted/40 border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Lock className="w-4 h-4 text-primary" />
                <span>PII Blocked by Default</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Phone numbers, emails, links, and social handles are blocked by default. Either
                stranger can ask to share info, and it unlocks only if the other agrees.
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-muted/40 border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold">
                <MessageSquareDashed className="w-4 h-4 text-primary" />
                <span>Traceless Conversations</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Chat history is permanently erased when the session ends (unless a safety report is
                submitted).
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-muted/40 border space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-bold">
                <Phone className="w-4 h-4 text-primary" />
                <span>Optional Voice Call</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Ask the other stranger for an IP-safe anonymous audio call anytime — it connects
                only if they agree.
              </p>
            </div>
          </div>

          {/* Matching mode: Pure random vs optional topic */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Matching Preference
              </label>
              <span className="text-[11px] text-muted-foreground">
                {selectedTopic ? `Matching by topic: ${selectedTopic}` : "Pure Random (Any Stranger)"}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedTopic(null)}
                className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold border transition-all flex items-center gap-1.5 ${
                  selectedTopic === null
                    ? "bg-primary text-primary-foreground border-primary shadow-xs"
                    : "bg-muted/40 text-muted-foreground hover:bg-muted border-border"
                }`}
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Pure Random (No Topic)</span>
              </button>

              {STRANGER_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  onClick={() => setSelectedTopic(topic)}
                  className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-[11px] sm:text-xs font-semibold border transition-all ${
                    selectedTopic === topic
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-muted/40 text-muted-foreground hover:bg-muted border-border"
                  }`}
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-1 sm:pt-2 flex items-center gap-3">
            <Button
              type="button"
              size="lg"
              disabled={joinQueueMutation.isPending}
              onClick={() => joinQueueMutation.mutate(selectedTopic)}
              className="w-full sm:w-auto h-11 sm:h-12 px-5 sm:px-6 rounded-xl font-bold text-sm gap-2 shadow-md"
            >
              {joinQueueMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{selectedTopic ? `Find Stranger (${selectedTopic})` : "Start Random Chat"}</span>
            </Button>
          </div>
        </Card>
      )}

      {/* =================================================================== */}
      {/* STATE 2: WAITING IN QUEUE                                           */}
      {/* =================================================================== */}
      {currentState === "waiting" && (
        <Card className="p-6 sm:p-10 rounded-2xl sm:rounded-3xl border shadow-xs flex flex-col items-center justify-center text-center space-y-5 bg-card">
          <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
            <Loader2 className="w-8 h-8 text-primary animate-spin" />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-xl font-bold">Looking for a Stranger...</h2>
            <p className="text-xs text-muted-foreground">
              Mode:{" "}
              <span className="font-semibold text-foreground">
                {strangerState?.waiting?.topic ?? "Pure Random Match"}
              </span>{" "}
              · Waiting {waitSeconds}s
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={leaveQueueMutation.isPending}
            onClick={() => leaveQueueMutation.mutate()}
            className="rounded-xl gap-2 text-xs font-semibold"
          >
            <X className="w-4 h-4" />
            <span>Cancel Search</span>
          </Button>
        </Card>
      )}

      {/* =================================================================== */}
      {/* STATE 3: ENDED                                                      */}
      {/* =================================================================== */}
      {currentState === "ended" && (
        <Card className="p-6 sm:p-10 rounded-2xl sm:rounded-3xl border shadow-xs flex flex-col items-center justify-center text-center space-y-5 bg-card">
          <div className="w-14 h-14 rounded-full bg-muted flex items-center justify-center">
            <UserX className="w-7 h-7 text-muted-foreground" />
          </div>
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-lg sm:text-xl font-bold">
              {strangerState?.endedReason === "timeout"
                ? "Session Timed Out"
                : strangerState?.endedReason === "partner_left"
                ? "Stranger Disconnected"
                : "Chat Ended"}
            </h2>
            <p className="text-xs text-muted-foreground">
              All messages from this conversation have been permanently deleted.
            </p>
          </div>
          <div className="w-full sm:w-auto flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 justify-center">
            <Button
              type="button"
              onClick={() => joinQueueMutation.mutate(selectedTopic)}
              disabled={joinQueueMutation.isPending}
              className="w-full sm:w-auto rounded-xl gap-2 font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Find New Stranger</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsReportOpen(true)}
              className="w-full sm:w-auto rounded-xl gap-2 text-xs font-semibold text-rose-600 hover:text-rose-700"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Report Last Stranger</span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLastSessionId(null)}
              className="w-full sm:w-auto rounded-xl text-xs"
            >
              Back to Lobby
            </Button>
          </div>
        </Card>
      )}

      {/* =================================================================== */}
      {/* STATE 4: ACTIVE 1-ON-1 CHAT                                         */}
      {/* =================================================================== */}
      {currentState === "active" && session && (
        <Card className="rounded-2xl sm:rounded-3xl border shadow-sm overflow-hidden flex flex-col h-[calc(100dvh-10.5rem)] sm:h-[calc(100dvh-12rem)] min-h-[420px] bg-card">
          {/* Chat Header */}
          <div className="px-3 py-2.5 sm:px-4 sm:py-3 border-b bg-muted/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 shrink-0">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div
                className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 ${
                  COLOR_BADGES[session.partnerAvatarColor] ?? COLOR_BADGES.sky
                }`}
              >
                {session.partnerAlias.slice(0, 2).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                  <span className="font-bold text-xs sm:text-sm truncate">{session.partnerAlias}</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-muted text-muted-foreground font-medium">
                    You: {session.myAlias}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 flex-wrap">
                  <span className="text-[11px] text-muted-foreground">
                    {session.topic ? `Topic: ${session.topic}` : "Pure Random Match"}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                      session.piiUnlocked
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                        : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    }`}
                  >
                    {session.piiUnlocked ? (
                      <>
                        <Unlock className="w-3 h-3" />
                        <span>Credentials Unlocked</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>PII Protected</span>
                      </>
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Action Controls */}
            <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-1.5 sm:gap-2 flex-wrap">
              {!session.credentialShare.unlocked && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    requestCredentialShareMutation.isPending ||
                    session.credentialShare.requestedByMe ||
                    session.credentialShare.requestedByPartner
                  }
                  onClick={() => requestCredentialShareMutation.mutate()}
                  title={
                    session.credentialShare.requestedByMe
                      ? "Waiting for stranger to agree..."
                      : "Ask stranger to unlock sharing contact info"
                  }
                  className="h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span className="sm:hidden">
                    {session.credentialShare.requestedByMe ? "Sent..." : "Info"}
                  </span>
                  <span className="hidden sm:inline">
                    {session.credentialShare.requestedByMe ? "Info Requested..." : "Share Info"}
                  </span>
                </Button>
              )}

              {session.audioCall.status !== "active" && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={
                    !session.canRequestAudio ||
                    requestAudioMutation.isPending ||
                    session.audioCall.requestedByMe ||
                    session.audioCall.requestedByPartner
                  }
                  onClick={() => requestAudioMutation.mutate()}
                  title={
                    session.audioCall.requestedByMe
                      ? "Waiting for stranger to accept..."
                      : "Ask stranger for an anonymous 1-on-1 audio call"
                  }
                  className="h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span className="sm:hidden">
                    {session.audioCall.requestedByMe ? "Calling..." : "Call"}
                  </span>
                  <span className="hidden sm:inline">
                    {session.audioCall.requestedByMe ? "Calling..." : "Audio Call"}
                  </span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={nextStrangerMutation.isPending}
                onClick={() => nextStrangerMutation.mutate()}
                className="h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="sm:hidden">Next</span>
                <span className="hidden sm:inline">Next Stranger</span>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setIsReportOpen(true)}
                className="h-8 px-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:text-rose-700"
                title="Report & Block Stranger"
                aria-label="Report and block stranger"
              >
                <Flag className="w-3.5 h-3.5" />
              </Button>

              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={endSessionMutation.isPending}
                onClick={() => endSessionMutation.mutate()}
                className="h-8 px-2.5 sm:px-3 rounded-xl text-xs font-semibold"
              >
                <span className="sm:hidden">End</span>
                <span className="hidden sm:inline">End Chat</span>
              </Button>
            </div>
          </div>

          {/* Active Audio Call Bar */}
          {session.audioCall.status === "active" && (
            <StrangerAudioCallBar
              sessionId={session.id}
              partnerAlias={session.partnerAlias}
              startedAt={session.audioCall.startedAt}
              onEndCall={() => endAudioMutation.mutate()}
              isEnding={endAudioMutation.isPending}
            />
          )}

          {/* Crisis Guidance Banner */}
          {crisisAlert && (
            <div className="px-4 py-2.5 bg-rose-500/10 border-b border-rose-500/20 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300 shrink-0">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{crisisAlert}</span>
              </div>
              <button
                type="button"
                onClick={() => setCrisisAlert(null)}
                className="text-rose-600 hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-muted/10">
            {messages.map((m) => {
              if (m.sender === "system") {
                return (
                  <div key={m.id} className="flex justify-center my-2">
                    <span className="text-[11px] text-muted-foreground bg-muted/60 border px-3 py-1 rounded-full text-center max-w-lg">
                      {m.messageText}
                    </span>
                  </div>
                );
              }

              const isMe = m.sender === "me";
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] sm:max-w-[78%] break-words rounded-2xl px-3.5 sm:px-4 py-2 sm:py-2.5 text-xs sm:text-sm leading-relaxed shadow-xs ${
                      isMe
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : "bg-card border text-foreground rounded-bl-sm"
                    }`}
                  >
                    {m.messageText}
                  </div>
                  <span className="text-[10px] text-muted-foreground mt-1 px-1">
                    {isMe ? "You" : session.partnerAlias}
                  </span>
                </div>
              );
            })}

            {session.partnerTyping && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground px-1">
                <span className="inline-flex gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:300ms]" />
                </span>
                <span>{session.partnerAlias} is typing...</span>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Inline PII Warning */}
          {piiWarning && (
            <div className="px-4 py-2 bg-amber-500/10 border-t border-amber-500/20 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300 shrink-0">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{piiWarning}</span>
              </div>
              <button type="button" onClick={() => setPiiWarning(null)}>
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={handleSend}
            className="p-2.5 sm:p-3 border-t bg-card flex items-center gap-2 shrink-0"
          >
            <Input
              value={inputText}
              onChange={(e) => handleInputChange(e.target.value)}
              placeholder={
                session.piiUnlocked
                  ? "Type a message (credential sharing unlocked)..."
                  : "Type anonymously (phone numbers, emails & links are blocked)..."
              }
              className="h-10 rounded-xl text-base sm:text-sm"
              maxLength={2000}
            />
            <Button
              type="submit"
              disabled={!inputText.trim()}
              className="h-10 px-4 rounded-xl gap-1.5 font-semibold"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </Card>
      )}

      {/* =================================================================== */}
      {/* DIALOG 1: MUTUAL CREDENTIAL SHARING CONSENT POPUP                   */}
      {/* =================================================================== */}
      <Dialog open={showConsentModal}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md rounded-2xl">
          <DialogHeader>
            <div className="w-11 h-11 rounded-full bg-amber-500/15 text-amber-600 flex items-center justify-center mb-2">
              <KeyRound className="w-5 h-5" />
            </div>
            <DialogTitle>Request to Share Contact Credentials</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              <strong>{session?.partnerAlias}</strong> is asking to unlock sharing contact
              credentials (phone numbers, emails, or social handles) in this chat.
              <br />
              <br />
              <strong>Strict Mutual Consent:</strong> Sharing will unlock <strong>only</strong> if
              you agree. If you decline, full PII protection stays active.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              disabled={credentialConsentMutation.isPending}
              onClick={() => credentialConsentMutation.mutate("declined")}
              className="rounded-xl text-xs font-semibold"
            >
              Decline
            </Button>
            <Button
              type="button"
              disabled={credentialConsentMutation.isPending}
              onClick={() => credentialConsentMutation.mutate("accepted")}
              className="rounded-xl text-xs font-semibold gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Agree &amp; Unlock</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* DIALOG 2: INCOMING AUDIO CALL ACCEPT / DECLINE                      */}
      {/* =================================================================== */}
      <Dialog open={showIncomingAudioModal}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md rounded-2xl">
          <DialogHeader>
            <div className="w-11 h-11 rounded-full bg-emerald-500/15 text-emerald-600 flex items-center justify-center mb-2">
              <Phone className="w-5 h-5 animate-pulse" />
            </div>
            <DialogTitle>Incoming Anonymous Audio Call</DialogTitle>
            <DialogDescription className="text-xs leading-relaxed pt-1">
              <strong>{session?.partnerAlias}</strong> is inviting you to a 1-on-1 audio call.
              Your IP address and account profile remain hidden, though your voice may reveal
              personal cues like accent or background noise.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="outline"
              disabled={respondAudioMutation.isPending}
              onClick={() => respondAudioMutation.mutate("declined")}
              className="rounded-xl text-xs font-semibold"
            >
              Decline
            </Button>
            <Button
              type="button"
              disabled={respondAudioMutation.isPending}
              onClick={() => respondAudioMutation.mutate("accepted")}
              className="rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Accept &amp; Join Audio</span>
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* =================================================================== */}
      {/* DIALOG 3: REPORT & BLOCK STRANGER                                   */}
      {/* =================================================================== */}
      <Dialog open={isReportOpen} onOpenChange={setIsReportOpen}>
        <DialogContent className="w-[calc(100vw-2rem)] sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-600">
              <Flag className="w-4 h-4" />
              <span>Report Stranger</span>
            </DialogTitle>
            <DialogDescription className="text-xs">
              Submitting a report saves a confidential transcript snapshot for safety review and
              immediately ends the chat.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 pt-2">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Reason</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value)}
                className="w-full h-9 rounded-xl border bg-background px-3 text-xs"
              >
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Additional Details (optional)</label>
              <Input
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                placeholder="Briefly describe what happened..."
                className="h-9 rounded-xl text-xs"
                maxLength={1000}
              />
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={blockUser}
                onChange={(e) => setBlockUser(e.target.checked)}
                className="rounded border-border"
              />
              <span>Never match me with this person again</span>
            </label>
          </div>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-3">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsReportOpen(false)}
              className="rounded-xl text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={reportMutation.isPending}
              onClick={() => reportMutation.mutate()}
              className="rounded-xl text-xs font-semibold"
            >
              {reportMutation.isPending ? "Submitting..." : "Submit Report"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
