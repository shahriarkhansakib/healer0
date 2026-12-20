"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import Link from "next/link";
import {
  Send,
  ShieldCheck,
  Clock,
  Calendar,
  CheckCheck,
  Check,
  Search,
  Sparkles,
  ArrowLeft,
  Info,
  MapPin,
  Lock,
  ExternalLink,
  MessageSquare,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { format, isToday, isYesterday, isSameDay } from "date-fns";

export interface MessengerParticipant {
  userId: string;
  doctorId?: string;
  patientId?: string;
  name: string;
  email: string;
  image: string | null;
  role: "doctor" | "patient";
  specialization?: string;
  hospitalAffiliation?: string;
  dutyStartTime?: string;
  dutyEndTime?: string;
  offDay?: string;
  isAvailableToday?: boolean;
}

export interface MessengerConversation {
  otherUser: MessengerParticipant;
  lastMessage: {
    id: string;
    text: string;
    senderId: string;
    senderRole: "doctor" | "patient";
    createdAt: string | Date;
    isRead: boolean;
  } | null;
  unreadCount: number;
}

export interface MessengerMessage {
  id: string;
  patientUserId: string;
  doctorUserId: string;
  senderId: string;
  senderRole: "patient" | "doctor";
  messageText: string;
  attachmentUrl: string | null;
  isRead: boolean;
  readAt: string | Date | null;
  createdAt: string | Date;
}

interface ThreadResponse {
  messages: MessengerMessage[];
  otherUser: MessengerParticipant;
}

export interface MessengerChatWorkspaceProps {
  initialDoctorId?: string | null;
  onBookDoctor?: (doctorId: string) => void;
  className?: string;
}

const QUICK_PROMPTS = [
  "Hi Doctor, I have a follow-up question from our session.",
  "Could we review my medication / coping plan?",
  "I’d like to check in about my recent symptoms.",
  "When is your next available consultation slot?",
] as const;

function getInitials(name: string): string {
  return (
    name
      .replace(/^Dr\.\s*/i, "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "DR"
  );
}

function formatCompactTime(rawDate: string | Date): string {
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return "";
  if (isToday(date)) return format(date, "h:mm a");
  if (isYesterday(date)) return "Yesterday";
  return format(date, "MMM d");
}

function formatDayDivider(rawDate: string | Date): string {
  const date = new Date(rawDate);
  if (Number.isNaN(date.getTime())) return "";
  if (isToday(date)) return "Today";
  if (isYesterday(date)) return "Yesterday";
  return format(date, "EEEE, MMM d");
}

export function MessengerChatWorkspace({
  initialDoctorId,
  onBookDoctor,
  className,
}: MessengerChatWorkspaceProps) {
  const queryClient = useQueryClient();

  const [activeDoctorUserId, setActiveDoctorUserId] = useState<string | null>(
    initialDoctorId || null
  );
  const [mobileShowThread, setMobileShowThread] = useState<boolean>(Boolean(initialDoctorId));
  const [showInfoPanel, setShowInfoPanel] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [messageInput, setMessageInput] = useState<string>("");
  const [showQuickPrompts, setShowQuickPrompts] = useState<boolean>(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const hasInitialized = useRef(false);

  // 1. Live conversations list (includes all verified psychologists + latest message + unread count)
  const { data: conversations = [], isLoading: loadingConversations } =
    useQuery<MessengerConversation[]>({
      queryKey: ["messages", "conversations"],
      queryFn: async () => {
        const res = await apiFetch<
          { data: MessengerConversation[] } | MessengerConversation[]
        >("/messages/conversations");
        if (Array.isArray(res)) return res;
        if (res && Array.isArray(res.data)) return res.data;
        return [];
      },
      refetchInterval: 5000,
    });

  // Select initial conversation once when conversations load
  useEffect(() => {
    if (hasInitialized.current || conversations.length === 0) return;

    if (initialDoctorId) {
      const matched = conversations.find(
        (c) =>
          c.otherUser.userId === initialDoctorId ||
          c.otherUser.doctorId === initialDoctorId
      );
      if (matched) {
        setActiveDoctorUserId(matched.otherUser.userId);
        hasInitialized.current = true;
        return;
      }
    }

    setActiveDoctorUserId(conversations[0].otherUser.userId);
    hasInitialized.current = true;
  }, [initialDoctorId, conversations]);

  // 2. Live active thread
  const { data: threadData, isLoading: loadingThread } = useQuery<ThreadResponse>({
    queryKey: ["messages", "thread", activeDoctorUserId],
    queryFn: async () => {
      const res = await apiFetch<{ data: ThreadResponse } | ThreadResponse>(
        `/messages/thread/${activeDoctorUserId}`
      );
      if ("data" in res && res.data) return res.data;
      return res as ThreadResponse;
    },
    enabled: Boolean(activeDoctorUserId),
    refetchInterval: 3000,
  });

  // Auto-scroll to newest message
  useEffect(() => {
    if (threadData?.messages) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [threadData?.messages?.length, activeDoctorUserId]);

  // 3. Send message mutation
  const sendMutation = useMutation({
    mutationFn: (payload: { targetUserId: string; messageText: string }) =>
      apiFetch("/messages/send", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setMessageInput("");
      setShowQuickPrompts(false);
      queryClient.invalidateQueries({ queryKey: ["messages", "thread", activeDoctorUserId] });
      queryClient.invalidateQueries({ queryKey: ["messages", "conversations"] });
      queryClient.invalidateQueries({ queryKey: ["messages", "unread-count"] });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to send message.");
    },
  });

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filterMode === "unread" && conv.unreadCount === 0) return false;
      if (!q) return true;
      return (
        conv.otherUser.name.toLowerCase().includes(q) ||
        (conv.otherUser.specialization || "").toLowerCase().includes(q) ||
        (conv.lastMessage?.text || "").toLowerCase().includes(q)
      );
    });
  }, [conversations, searchQuery, filterMode]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );

  const activeConversation = useMemo(
    () =>
      conversations.find(
        (c) =>
          c.otherUser.userId === activeDoctorUserId ||
          c.otherUser.doctorId === activeDoctorUserId
      ) || null,
    [conversations, activeDoctorUserId]
  );

  const activeDoctor = threadData?.otherUser || activeConversation?.otherUser || null;
  const messages = threadData?.messages || [];

  const handleSelectConversation = (userId: string) => {
    setActiveDoctorUserId(userId);
    setMobileShowThread(true);
  };

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = messageInput.trim();
    if (!trimmed || !activeDoctor?.userId || sendMutation.isPending) return;
    sendMutation.mutate({
      targetUserId: activeDoctor.userId,
      messageText: trimmed,
    });
  };

  return (
    <div
      className={cn(
        "w-full h-[calc(100vh-14.5rem)] min-h-[580px] rounded-2xl border border-border bg-card shadow-sm overflow-hidden flex",
        className
      )}
    >
      {/* LEFT PANE: Messenger Chats Sidebar */}
      <aside
        className={cn(
          "w-full md:w-80 lg:w-[320px] shrink-0 border-r border-border flex flex-col bg-card",
          mobileShowThread ? "hidden md:flex" : "flex"
        )}
      >
        {/* Sidebar Header */}
        <div className="px-4 pt-4 pb-3 space-y-3 border-b border-border/60">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold tracking-tight text-foreground">Chats</h2>
              {totalUnread > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary text-primary-foreground">
                  {totalUnread}
                </span>
              )}
            </div>
            <Link
              href={
                activeDoctor?.userId
                  ? `/patient/messages?doctorId=${activeDoctor.userId}`
                  : "/patient/messages"
              }
              title="Open full-screen inbox"
              className="w-8 h-8 rounded-full bg-muted/70 hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors"
            >
              <ExternalLink className="w-4 h-4" />
            </Link>
          </div>

          {/* Messenger Pill Search */}
          <div className="relative">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search psychologists..."
              className="w-full h-9 pl-9 pr-3 rounded-full bg-muted/70 border border-transparent focus:border-primary/40 focus:bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors"
            />
          </div>

          {/* All / Unread Filter Pills */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterMode("all")}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                filterMode === "all"
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-muted"
              )}
            >
              Inbox
            </button>
            <button
              type="button"
              onClick={() => setFilterMode("unread")}
              className={cn(
                "px-3 py-1 rounded-full text-xs font-semibold transition-colors cursor-pointer",
                filterMode === "unread"
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-muted"
              )}
            >
              Unread {totalUnread > 0 ? `(${totalUnread})` : ""}
            </button>
          </div>
        </div>

        {/* Conversations List */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingConversations ? (
            <div className="space-y-2 p-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 p-2 rounded-xl animate-pulse">
                  <div className="w-12 h-12 rounded-full bg-muted shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3.5 w-2/3 rounded bg-muted" />
                    <div className="h-3 w-4/5 rounded bg-muted/70" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-6 text-center space-y-1.5">
              <p className="text-xs font-semibold text-foreground">No conversations found</p>
              <p className="text-[11px] text-muted-foreground">
                {filterMode === "unread"
                  ? "You are all caught up on messages."
                  : "Try a different search term."}
              </p>
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const doc = conv.otherUser;
              const isSelected = activeDoctor?.userId === doc.userId;
              const hasUnread = conv.unreadCount > 0;
              const previewText = conv.lastMessage
                ? `${conv.lastMessage.senderRole === "patient" ? "You: " : ""}${conv.lastMessage.text}`
                : doc.specialization || "Start a confidential conversation";

              return (
                <button
                  key={doc.userId}
                  type="button"
                  onClick={() => handleSelectConversation(doc.userId)}
                  className={cn(
                    "w-full p-2.5 rounded-xl flex items-center gap-3 text-left transition-colors cursor-pointer",
                    isSelected
                      ? "bg-primary/12"
                      : "hover:bg-muted/60"
                  )}
                >
                  {/* Circular Avatar + Presence Dot */}
                  <div className="relative shrink-0">
                    <div className="w-12 h-12 rounded-full overflow-hidden bg-primary/12 text-primary border border-primary/20 flex items-center justify-center font-bold text-sm">
                      {doc.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={doc.image}
                          alt={doc.name}
                          className="w-full h-full object-cover object-[50%_20%]"
                        />
                      ) : (
                        <span>{getInitials(doc.name)}</span>
                      )}
                    </div>
                    {doc.isAvailableToday !== false && (
                      <span
                        title="Available today"
                        className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-500 border-2 border-card"
                      />
                    )}
                  </div>

                  {/* Name, Preview & Timestamp */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={cn(
                          "text-sm truncate",
                          hasUnread
                            ? "font-bold text-foreground"
                            : "font-semibold text-foreground/95"
                        )}
                      >
                        {doc.name}
                      </p>
                      {conv.lastMessage && (
                        <span
                          className={cn(
                            "text-[10px] shrink-0",
                            hasUnread
                              ? "font-bold text-primary"
                              : "text-muted-foreground"
                          )}
                        >
                          {formatCompactTime(conv.lastMessage.createdAt)}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p
                        className={cn(
                          "text-xs truncate",
                          hasUnread
                            ? "font-semibold text-foreground"
                            : "text-muted-foreground"
                        )}
                      >
                        {previewText}
                      </p>
                      {hasUnread && (
                        <span className="w-2.5 h-2.5 rounded-full bg-primary shrink-0" />
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* CENTER PANE: Active Conversation Stream */}
      <section
        className={cn(
          "flex-1 flex flex-col min-w-0 bg-background/40",
          !mobileShowThread ? "hidden md:flex" : "flex"
        )}
      >
        {!activeDoctor ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center">
              <MessageSquare className="w-7 h-7" />
            </div>
            <div className="space-y-1 max-w-sm">
              <h3 className="text-base font-bold text-foreground">
                Select a psychologist to start chatting
              </h3>
              <p className="text-xs text-muted-foreground">
                Your messages are private, encrypted, and synced directly with your clinician.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Top Messenger Chat Header */}
            <div className="h-16 px-4 border-b border-border bg-card flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileShowThread(false)}
                  className="md:hidden w-8 h-8 rounded-full hover:bg-muted flex items-center justify-center text-foreground cursor-pointer shrink-0"
                  aria-label="Back to chats"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>

                <div className="relative shrink-0">
                  <div className="w-10 h-10 rounded-full overflow-hidden bg-primary/12 text-primary border border-primary/20 flex items-center justify-center font-bold text-xs">
                    {activeDoctor.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={activeDoctor.image}
                        alt={activeDoctor.name}
                        className="w-full h-full object-cover object-[50%_20%]"
                      />
                    ) : (
                      <span>{getInitials(activeDoctor.name)}</span>
                    )}
                  </div>
                  {activeDoctor.isAvailableToday !== false && (
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-card" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-foreground truncate">
                      {activeDoctor.name}
                    </h3>
                    <ShieldCheck className="w-3.5 h-3.5 text-teal-500 shrink-0" />
                  </div>
                  <p className="text-[11px] text-muted-foreground truncate">
                    {activeDoctor.isAvailableToday !== false
                      ? `Available today • ${activeDoctor.dutyStartTime || "09:00"} – ${activeDoctor.dutyEndTime || "18:00"}`
                      : `Off duty today (${activeDoctor.offDay || "Off day"})`}
                  </p>
                </div>
              </div>

              {/* Messenger-Style Circular Header Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                {onBookDoctor && (
                  <button
                    type="button"
                    onClick={() => onBookDoctor(activeDoctor.userId)}
                    title="Book consultation with this psychologist"
                    className="h-9 px-3 rounded-full bg-primary/12 hover:bg-primary/20 text-primary text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Book</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowInfoPanel((prev) => !prev)}
                  title="Toggle conversation details"
                  aria-label="Toggle conversation details"
                  className={cn(
                    "hidden xl:flex w-9 h-9 rounded-full items-center justify-center transition-colors cursor-pointer",
                    showInfoPanel
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Messages Stream */}
            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5 space-y-4">
              {/* Messenger-Style Top Profile Hero Inside Thread */}
              <div className="flex flex-col items-center text-center pt-2 pb-5 border-b border-border/50">
                <div className="w-16 h-16 rounded-full overflow-hidden bg-primary/12 text-primary border border-primary/25 flex items-center justify-center font-bold text-lg shadow-xs mb-2.5">
                  {activeDoctor.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={activeDoctor.image}
                      alt={activeDoctor.name}
                      className="w-full h-full object-cover object-[50%_20%]"
                    />
                  ) : (
                    <span>{getInitials(activeDoctor.name)}</span>
                  )}
                </div>
                <p className="text-base font-bold text-foreground flex items-center gap-1.5">
                  {activeDoctor.name}
                  <ShieldCheck className="w-4 h-4 text-teal-500" />
                </p>
                <p className="text-xs text-primary font-medium mt-0.5">
                  {activeDoctor.specialization || "Verified Clinical Psychologist"}
                </p>
                {activeDoctor.hospitalAffiliation && (
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {activeDoctor.hospitalAffiliation}
                  </p>
                )}
                <span className="mt-2.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-muted/70 text-[10px] font-medium text-muted-foreground">
                  <Lock className="w-3 h-3" /> End-to-end confidential clinical chat
                </span>
              </div>

              {loadingThread ? (
                <div className="space-y-3 py-4">
                  <div className="h-9 w-48 rounded-2xl bg-muted animate-pulse" />
                  <div className="h-9 w-56 rounded-2xl bg-primary/20 ml-auto animate-pulse" />
                  <div className="h-9 w-44 rounded-2xl bg-muted animate-pulse" />
                </div>
              ) : messages.length === 0 ? (
                <div className="py-6 text-center space-y-3">
                  <p className="text-xs text-muted-foreground">
                    Say hello or pick a quick topic below to start your conversation:
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 max-w-lg mx-auto">
                    {QUICK_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => setMessageInput(prompt)}
                        className="px-3 py-1.5 rounded-full border border-border bg-card hover:border-primary/40 hover:bg-primary/5 text-xs text-foreground transition-colors cursor-pointer"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {messages.map((msg, idx) => {
                    const isOwn = msg.senderRole === "patient";
                    const prevMsg = idx > 0 ? messages[idx - 1] : null;
                    const nextMsg = idx < messages.length - 1 ? messages[idx + 1] : null;
                    const showDayHeader =
                      !prevMsg ||
                      !isSameDay(new Date(prevMsg.createdAt), new Date(msg.createdAt));
                    const isFirstInGroup =
                      showDayHeader || !prevMsg || prevMsg.senderRole !== msg.senderRole;
                    const isLastInGroup =
                      !nextMsg ||
                      nextMsg.senderRole !== msg.senderRole ||
                      !isSameDay(new Date(nextMsg.createdAt), new Date(msg.createdAt));

                    return (
                      <div key={msg.id}>
                        {showDayHeader && (
                          <div className="flex justify-center my-4">
                            <span className="px-3 py-0.5 rounded-full bg-muted/80 text-[10px] font-semibold text-muted-foreground">
                              {formatDayDivider(msg.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          className={cn(
                            "flex items-end gap-2",
                            isOwn ? "justify-end" : "justify-start",
                            isFirstInGroup && "mt-2.5"
                          )}
                        >
                          {/* Incoming small avatar on last bubble in a group */}
                          {!isOwn && (
                            <div className="w-7 h-7 shrink-0">
                              {isLastInGroup && (
                                <div className="w-7 h-7 rounded-full overflow-hidden bg-primary/12 text-primary border border-primary/20 flex items-center justify-center text-[10px] font-bold">
                                  {activeDoctor.image ? (
                                    // eslint-disable-next-line @next/next/no-img-element
                                    <img
                                      src={activeDoctor.image}
                                      alt={activeDoctor.name}
                                      className="w-full h-full object-cover object-[50%_20%]"
                                    />
                                  ) : (
                                    <span>{getInitials(activeDoctor.name)}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          <div
                            className={cn(
                              "max-w-[78%] sm:max-w-[70%] space-y-0.5",
                              isOwn ? "items-end flex flex-col" : "items-start flex flex-col"
                            )}
                          >
                            <div
                              title={format(new Date(msg.createdAt), "MMM d, h:mm a")}
                              className={cn(
                                "px-3.5 py-2 text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap break-words",
                                isOwn
                                  ? "bg-primary text-primary-foreground rounded-2xl"
                                  : "bg-card border border-border/80 text-foreground rounded-2xl",
                                isOwn && !isLastInGroup && "rounded-br-md",
                                isOwn && !isFirstInGroup && "rounded-tr-md",
                                !isOwn && !isLastInGroup && "rounded-bl-md",
                                !isOwn && !isFirstInGroup && "rounded-tl-md"
                              )}
                            >
                              {msg.messageText}
                            </div>

                            {isLastInGroup && (
                              <div className="flex items-center gap-1 px-1 text-[10px] text-muted-foreground">
                                <span>{format(new Date(msg.createdAt), "h:mm a")}</span>
                                {isOwn &&
                                  (msg.isRead ? (
                                    <CheckCheck className="w-3 h-3 text-primary" />
                                  ) : (
                                    <Check className="w-3 h-3 text-muted-foreground" />
                                  ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>

            {/* Optional Quick Prompts Bar */}
            {showQuickPrompts && (
              <div className="px-4 py-2 border-t border-border/60 bg-card/90 flex items-center gap-1.5 overflow-x-auto">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => {
                      setMessageInput(prompt);
                      setShowQuickPrompts(false);
                    }}
                    className="px-2.5 py-1 rounded-full bg-muted hover:bg-primary/10 hover:text-primary text-[11px] text-foreground shrink-0 transition-colors cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            {/* Bottom Messenger Composer Bar */}
            <form
              onSubmit={handleSend}
              className="p-3 border-t border-border bg-card flex items-center gap-2 shrink-0"
            >
              <button
                type="button"
                onClick={() => setShowQuickPrompts((prev) => !prev)}
                title="Quick clinical prompts"
                className={cn(
                  "w-9 h-9 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer",
                  showQuickPrompts
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Sparkles className="w-4 h-4" />
              </button>

              <input
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Aa"
                className="flex-1 h-10 px-4 rounded-full bg-muted/70 border border-transparent focus:border-primary/40 focus:bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none transition-colors"
              />

              <button
                type="submit"
                disabled={!messageInput.trim() || sendMutation.isPending}
                aria-label="Send message"
                className="w-10 h-10 rounded-full bg-primary hover:bg-primary/90 text-primary-foreground flex items-center justify-center shadow-xs transition-colors cursor-pointer disabled:opacity-45 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </>
        )}
      </section>

      {/* RIGHT PANE: Messenger-Style Psychologist Info Drawer */}
      {showInfoPanel && activeDoctor && (
        <aside className="hidden xl:flex w-72 shrink-0 border-l border-border bg-card flex-col overflow-y-auto p-5 space-y-5">
          <div className="flex flex-col items-center text-center space-y-2.5 pt-1">
            <div className="relative">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-primary/12 text-primary border-2 border-primary/25 flex items-center justify-center font-bold text-xl shadow-xs">
                {activeDoctor.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={activeDoctor.image}
                    alt={activeDoctor.name}
                    className="w-full h-full object-cover object-[50%_20%]"
                  />
                ) : (
                  <span>{getInitials(activeDoctor.name)}</span>
                )}
              </div>
              {activeDoctor.isAvailableToday !== false && (
                <span className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-emerald-500 border-2 border-card" />
              )}
            </div>

            <div className="space-y-0.5">
              <h3 className="text-sm font-bold text-foreground">{activeDoctor.name}</h3>
              <p className="text-xs text-primary font-medium">
                {activeDoctor.specialization || "Clinical Psychologist"}
              </p>
              <p className="text-[11px] text-muted-foreground">
                {activeDoctor.isAvailableToday !== false ? "Available today" : "Currently off duty"}
              </p>
            </div>

            {/* Circular Quick Action Row */}
            <div className="flex items-center justify-center gap-4 pt-1">
              {onBookDoctor && (
                <button
                  type="button"
                  onClick={() => onBookDoctor(activeDoctor.userId)}
                  className="flex flex-col items-center gap-1 group cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-full bg-muted group-hover:bg-primary/15 group-hover:text-primary flex items-center justify-center text-foreground transition-colors">
                    <Calendar className="w-4 h-4" />
                  </span>
                  <span className="text-[10px] font-medium text-muted-foreground">Book</span>
                </button>
              )}
              <Link
                href={`/patient/messages?doctorId=${activeDoctor.userId}`}
                className="flex flex-col items-center gap-1 group"
              >
                <span className="w-9 h-9 rounded-full bg-muted group-hover:bg-primary/15 group-hover:text-primary flex items-center justify-center text-foreground transition-colors">
                  <ExternalLink className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-medium text-muted-foreground">Full Inbox</span>
              </Link>
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-border/60 text-xs">
            <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              Clinician Schedule
            </p>
            <div className="p-3 rounded-xl bg-muted/40 border border-border/70 space-y-2">
              <div className="flex items-center gap-2 text-foreground">
                <Clock className="w-3.5 h-3.5 text-primary shrink-0" />
                <span>
                  {activeDoctor.dutyStartTime || "09:00"} – {activeDoctor.dutyEndTime || "18:00"}
                </span>
              </div>
              {activeDoctor.offDay && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Calendar className="w-3.5 h-3.5 shrink-0" />
                  <span>Weekly Off: {activeDoctor.offDay}</span>
                </div>
              )}
              {activeDoctor.hospitalAffiliation && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{activeDoctor.hospitalAffiliation}</span>
                </div>
              )}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-primary/8 border border-primary/20 space-y-1 text-[11px]">
            <p className="font-semibold text-foreground flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-primary" />
              Private &amp; Confidential
            </p>
            <p className="text-muted-foreground leading-relaxed">
              Messages are strictly between you and your verified psychologist. For urgent emergencies, please use Crisis Support.
            </p>
          </div>
        </aside>
      )}
    </div>
  );
}
