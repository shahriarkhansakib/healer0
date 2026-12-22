"use client";

import { useEffect, useRef, useState } from "react";
import {
  Room,
  RoomEvent,
  Track,
  type RemoteTrack,
  type RemoteTrackPublication,
} from "livekit-client";
import { Mic, MicOff, PhoneOff, Volume2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { toast } from "sonner";

interface StrangerAudioCallBarProps {
  sessionId: string;
  partnerAlias: string;
  startedAt: string | null;
  onEndCall: () => void;
  isEnding: boolean;
}

interface AudioTokenResponse {
  url: string;
  token: string;
  roomName: string;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function StrangerAudioCallBar({
  sessionId,
  partnerAlias,
  startedAt,
  onEndCall,
  isEnding,
}: StrangerAudioCallBarProps) {
  const [status, setStatus] = useState<"connecting" | "connected" | "error">("connecting");
  const [isMuted, setIsMuted] = useState(false);
  const [partnerSpeaking, setPartnerSpeaking] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  const roomRef = useRef<Room | null>(null);
  const audioContainerRef = useRef<HTMLDivElement>(null);

  // Elapsed timer
  useEffect(() => {
    const startMs = startedAt ? new Date(startedAt).getTime() : Date.now();
    const update = () => {
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [startedAt]);

  // Connect to LiveKit audio room
  useEffect(() => {
    let cancelled = false;
    const room = new Room({
      adaptiveStream: true,
      dynacast: true,
    });
    roomRef.current = room;

    const attachAudioTrack = (track: RemoteTrack) => {
      if (track.kind !== Track.Kind.Audio || !audioContainerRef.current) return;
      const el = track.attach();
      el.autoplay = true;
      audioContainerRef.current.appendChild(el);
    };

    const detachAudioTrack = (track: RemoteTrack) => {
      if (track.kind !== Track.Kind.Audio) return;
      track.detach().forEach((el) => el.remove());
    };

    room.on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub: RemoteTrackPublication) => {
      attachAudioTrack(track);
    });

    room.on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack) => {
      detachAudioTrack(track);
    });

    room.on(RoomEvent.ActiveSpeakersChanged, (speakers) => {
      const remoteSpeaking = speakers.some(
        (p) => p.identity !== room.localParticipant.identity,
      );
      setPartnerSpeaking(remoteSpeaking);
    });

    room.on(RoomEvent.Disconnected, () => {
      if (!cancelled) {
        setStatus("error");
      }
    });

    async function connect() {
      try {
        const creds = await apiFetch<AudioTokenResponse>("/community/stranger/session/audio/token", {
          method: "POST",
        });
        if (cancelled) return;

        await room.connect(creds.url, creds.token);
        if (cancelled) {
          await room.disconnect();
          return;
        }

        await room.localParticipant.setMicrophoneEnabled(true);
        if (!cancelled) {
          setStatus("connected");
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          const msg = err instanceof Error ? err.message : "Could not connect to audio call.";
          toast.error(msg);
        }
      }
    }

    void connect();

    return () => {
      cancelled = true;
      roomRef.current = null;
      void room.disconnect();
      if (audioContainerRef.current) {
        audioContainerRef.current.innerHTML = "";
      }
    };
  }, [sessionId]);

  const toggleMute = async () => {
    const room = roomRef.current;
    if (!room) return;
    const nextMuted = !isMuted;
    try {
      await room.localParticipant.setMicrophoneEnabled(!nextMuted);
      setIsMuted(nextMuted);
    } catch {
      toast.error("Unable to update microphone state.");
    }
  };

  return (
    <div className="min-h-12 px-3 sm:px-4 py-2 border-b bg-emerald-500/10 border-emerald-500/20 flex flex-wrap items-center justify-between gap-2 shrink-0">
      <div ref={audioContainerRef} className="hidden" aria-hidden="true" />

      <div className="flex items-center gap-2 min-w-0 flex-1">
        {status === "connecting" ? (
          <Loader2 className="w-4 h-4 text-emerald-600 animate-spin shrink-0" />
        ) : (
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              partnerSpeaking
                ? "bg-emerald-500 ring-4 ring-emerald-500/25 animate-pulse"
                : status === "connected"
                ? "bg-emerald-500"
                : "bg-amber-500"
            }`}
          />
        )}
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-200 min-w-0">
          <Volume2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {status === "connecting"
              ? `Connecting with ${partnerAlias}...`
              : status === "connected"
              ? `Voice · ${partnerAlias}`
              : "Audio connection lost"}
          </span>
          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-emerald-500/15 shrink-0">
            {formatDuration(elapsedSeconds)}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <Button
          type="button"
          size="sm"
          variant={isMuted ? "destructive" : "outline"}
          onClick={toggleMute}
          disabled={status !== "connected"}
          aria-label={isMuted ? "Unmute microphone" : "Mute microphone"}
          className="h-8 px-2.5 text-xs rounded-lg gap-1.5"
        >
          {isMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isMuted ? "Unmute" : "Mute"}</span>
        </Button>

        <Button
          type="button"
          size="sm"
          variant="destructive"
          onClick={onEndCall}
          disabled={isEnding}
          aria-label="End audio call"
          className="h-8 px-2.5 text-xs rounded-lg gap-1.5"
        >
          <PhoneOff className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">End Call</span>
        </Button>
      </div>
    </div>
  );
}
