"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  TooltipProvider,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { LANGUAGES, LanguageCode } from "@/lib/constants";
import {
  SupabaseRealtimeManager,
  TranslationResult,
} from "@/lib/websocket";
import { WebRTCManager } from "@/lib/webrtc";
import { SpeechRecognizer, speakText } from "@/lib/speech";
import { supabase } from "@/lib/supabase";
import { createClient } from "@/utils/supabase/client";
import { CallAccessGate } from "./CallAccessGate";

type ConnectionStatus = "connecting" | "connected" | "disconnected" | "failed";
type Subtitle = {
  id: number;
  original: string;
  translated: string;
  sourceLang: string;
  targetLang: string;
  timestamp: number;
};

export default function CallPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const roomId = params.roomId as string;

  const [nativeLang] = useState<LanguageCode>(
    (searchParams.get("native") as LanguageCode) || "es"
  );
  const [listenLang, setListenLang] = useState<LanguageCode>(
    (searchParams.get("listen") as LanguageCode) || "en"
  );

  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("connecting");
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [isTranslating, setIsTranslating] = useState(true);
  const [subtitles, setSubtitles] = useState<Subtitle[]>([]);
  const [showRoomCode, setShowRoomCode] = useState(true);
  const [peerConnected, setPeerConnected] = useState(false);
  const [transcriptHistory, setTranscriptHistory] = useState<Subtitle[]>([]);
  const [liveTranscript, setLiveTranscript] = useState("");

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const realtimeRef = useRef<SupabaseRealtimeManager | null>(null);
  const webrtcRef = useRef<WebRTCManager | null>(null);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);
  const userIdRef = useRef<string>("");
  const userEmailRef = useRef<string>("");
  const subtitleIdRef = useRef(0);
  const isTranslatingRef = useRef(true);
  const nativeLangRef = useRef(nativeLang);
  const listenLangRef = useRef(listenLang);
  const interimDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep refs in sync
  useEffect(() => {
    isTranslatingRef.current = isTranslating;
  }, [isTranslating]);

  useEffect(() => {
    nativeLangRef.current = nativeLang;
  }, [nativeLang]);

  useEffect(() => {
    listenLangRef.current = listenLang;
  }, [listenLang]);

  const addSubtitle = useCallback((result: TranslationResult) => {
    if (result.is_interim) {
      // Interim: replace previous interim subtitle from same sender (update in-place)
      setSubtitles((prev) => {
        const existingIdx = prev.findIndex(
          (s) => s.sourceLang === "interim-" + result.from
        );
        const interimSub: Subtitle = {
          id: existingIdx >= 0 ? prev[existingIdx].id : subtitleIdRef.current++,
          original: result.original_text,
          translated: result.translated_text,
          sourceLang: "interim-" + result.from, // tag to identify interim from this sender
          targetLang: result.target_lang,
          timestamp: Date.now(),
        };
        if (existingIdx >= 0) {
          const updated = [...prev];
          updated[existingIdx] = interimSub;
          return updated;
        }
        return [...prev, interimSub].slice(-3);
      });
      // Don't speak interim results — too noisy
      return;
    }

    // Final: replace interim subtitle from this sender and show final
    const newSub: Subtitle = {
      id: subtitleIdRef.current++,
      original: result.original_text,
      translated: result.translated_text,
      sourceLang: result.source_lang,
      targetLang: result.target_lang,
      timestamp: Date.now(),
    };

    setSubtitles((prev) => {
      // Remove interim subtitle from this sender
      const filtered = prev.filter(
        (s) => s.sourceLang !== "interim-" + result.from
      );
      return [...filtered, newSub].slice(-3);
    });
    setTranscriptHistory((prev) => [...prev, newSub].slice(-50));

    // Speak the final translated text
    speakText(result.translated_text, result.target_lang).catch(console.error);

    setTimeout(() => {
      setSubtitles((prev) => prev.filter((s) => s.id !== newSub.id));
    }, 6000);
  }, []);

  useEffect(() => {
    // Only initialize WebRTC if we have a resolved user ID from the gate
    if (!userIdRef.current) return;

    const init = async () => {
      try {
        const userId = userIdRef.current;

        // 1. Get media stream
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            });
            toast.info("Cámara no disponible. Solo audio.");
          } catch (audioError) {
            throw new Error(`Cannot access microphone: ${audioError}`);
          }
        }

        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }
        cameraStreamRef.current = stream;

        // 2. Setup Supabase Realtime
        const realtime = new SupabaseRealtimeManager(
          roomId,
          userId,
          // onSignalMessage
          async (msg) => {
            switch (msg.type) {
              case "user_joined":
                setPeerConnected(true);
                toast.success("Un participante se ha unido");
                if (webrtcRef.current) {
                  await webrtcRef.current.createOffer(msg.user_id);
                }
                break;
              case "user_left":
                setPeerConnected(false);
                setConnectionStatus("disconnected");
                toast.info("El participante se ha desconectado");
                break;
              case "offer":
                if (webrtcRef.current) {
                  await webrtcRef.current.handleOffer(msg.sdp, msg.sdpType, msg.from);
                }
                break;
              case "answer":
                if (webrtcRef.current) {
                  await webrtcRef.current.handleAnswer(msg.sdp, msg.sdpType);
                }
                break;
              case "ice_candidate":
                if (webrtcRef.current && msg.candidate) {
                  await webrtcRef.current.handleIceCandidate(msg.candidate);
                }
                break;
            }
          },
          // onTranslationMessage
          (result) => {
            addSubtitle(result);
          }
        );

        await realtime.connect();
        realtimeRef.current = realtime;

        // 3. WebRTC
        const webrtcManager = new WebRTCManager(
          realtime,
          (remoteStream) => {
            if (remoteVideoRef.current) {
              remoteVideoRef.current.srcObject = remoteStream;
            }
            setPeerConnected(true);
            setConnectionStatus("connected");
          },
          (state) => {
            if (state === "connected") {
              setConnectionStatus("connected");
              setPeerConnected(true);
            } else if (state === "disconnected" || state === "failed") {
              setConnectionStatus(state as ConnectionStatus);
            }
          }
        );

        await webrtcManager.initialize(stream);
        webrtcRef.current = webrtcManager;

        // 5. Speech Recognition (browser-native)
        const recognizer = new SpeechRecognizer(nativeLang, async (text, isFinal) => {
          if (!isTranslatingRef.current) return;

          const translateAndBroadcast = async (textToTranslate: string, final: boolean) => {
            if (!realtimeRef.current) return;
            try {
              const { data, error } = await supabase.functions.invoke("translate", {
                body: {
                  text: textToTranslate,
                  source_lang: nativeLangRef.current,
                  target_lang: listenLangRef.current,
                }
              });

              if (error) throw error;

              const result: Omit<TranslationResult, "from"> = {
                type: "translation",
                original_text: data.original_text,
                translated_text: data.translated_text,
                source_lang: data.source_lang,
                target_lang: data.target_lang,
                is_interim: !final,
              };

              // Broadcast to others
              realtimeRef.current.sendTranslation(result);

              // We also want to show our own subtitles? The original code didn't do this,
              // or maybe we just let the viewer see it. The original code added it to the local state 
              // only if it came from the WS. Actually, the WS echoed it back. 
              // To simulate the echo, we call addSubtitle directly for ourselves.
              addSubtitle({ ...result, from: userId });
              
            } catch (err) {
              console.error("Translation function error:", err);
            }
          };

          if (isFinal && realtimeRef.current) {
            // Cancel any pending interim debounce
            if (interimDebounceRef.current) {
              clearTimeout(interimDebounceRef.current);
              interimDebounceRef.current = null;
            }
            
            // Send final text for translation
            await translateAndBroadcast(text, true);
            setLiveTranscript("");
            
          } else if (realtimeRef.current) {
            // Show interim text locally
            setLiveTranscript(text);
            
            // Debounce for interims
            if (interimDebounceRef.current) {
              clearTimeout(interimDebounceRef.current);
            }
            interimDebounceRef.current = setTimeout(() => {
              translateAndBroadcast(text, false);
            }, 300);
          }
        });

        recognizer.start();
        recognizerRef.current = recognizer;

        // 6. Join room handled by realtime.connect() directly above

        setConnectionStatus("connected");
        console.log("[Init] Ready");
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        console.error("[Init] Error:", msg);
        toast.error(`Error: ${msg}`);
        setConnectionStatus("failed");
      }
    };

    init();

    return () => {
      recognizerRef.current?.stop();
      webrtcRef.current?.close();
      if (realtimeRef.current) {
        realtimeRef.current.close();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, userIdRef.current]);

  const handleListenLangChange = (lang: LanguageCode) => {
    setListenLang(lang);
    // We will update the other peer with the new listen_lang if needed by broadcast, 
    // but the backend translation proxy will handle this per user.
    realtimeRef.current?.sendSignal({ type: "update_language", listen_lang: lang });
    toast.info(`Escuchando en ${LANGUAGES[lang].name}`);
  };

  const toggleMute = () => {
    const newMuted = !isMuted;
    setIsMuted(newMuted);
    webrtcRef.current?.toggleAudio(!newMuted);
    if (newMuted) {
      recognizerRef.current?.stop();
    } else {
      recognizerRef.current?.start();
    }
  };

  const toggleVideo = () => {
    const newOff = !isVideoOff;
    setIsVideoOff(newOff);
    webrtcRef.current?.toggleVideo(!newOff);
  };

  const toggleScreenShare = async () => {
    if (isScreenSharing) {
      // Stop screen sharing
      const screenStream = screenStreamRef.current;
      if (screenStream) {
        screenStream.getTracks().forEach(t => t.stop());
      }
      
      const cameraStream = cameraStreamRef.current;
      if (cameraStream && webrtcRef.current) {
        const videoTrack = cameraStream.getVideoTracks()[0];
        if (videoTrack) {
          await webrtcRef.current.replaceVideoTrack(videoTrack);
        }
        // When stopping screen share, the layout reverts and localVideoRef becomes the camera element again
        setTimeout(() => {
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = cameraStream;
          }
        }, 50);
      }
      
      setIsScreenSharing(false);
      screenStreamRef.current = null;
    } else {
      // Start screen sharing
      try {
        const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
        screenStreamRef.current = stream;
        
        const screenTrack = stream.getVideoTracks()[0];
        
        // Handle native "Stop sharing" button clicked in browser UI
        screenTrack.onended = () => {
          toggleScreenShare(); // revert to camera
        };
        
        if (webrtcRef.current) {
          await webrtcRef.current.replaceVideoTrack(screenTrack);
        }
        setIsScreenSharing(true);
        
        // Wait for React to render the new full-screen video element
        setTimeout(() => {
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = stream;
          }
        }, 50);
      } catch (err) {
        console.error("Failed to share screen:", err);
      }
    }
  };

  const handleHangUp = () => {
    recognizerRef.current?.stop();
    webrtcRef.current?.close();
    realtimeRef.current?.close();
    router.push("/");
  };

  const copyRoomCode = () => {
    navigator.clipboard.writeText(roomId);
    toast.success("Código copiado");
  };

  return (
    <CallAccessGate roomId={roomId}>
      {(resolvedUserId, isGuest) => {
        // As soon as the gate resolves and renders this child, update the ref so the useEffect triggers
        if (userIdRef.current !== resolvedUserId) {
          userIdRef.current = resolvedUserId;
        }

        return (
          <main className="h-screen w-screen bg-background flex flex-col overflow-hidden">
            {/* Top Bar */}
            <header className="flex items-center justify-between px-4 h-12 border-b shrink-0">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-5 rounded-full bg-foreground" />
                  <span className="text-sm font-medium">VoiceBridge</span>
                </div>

                <Separator orientation="vertical" className="h-4" />

                <button
                  onClick={copyRoomCode}
                  className="flex items-center gap-1.5 hover:bg-secondary px-2 py-1 rounded-md transition-colors"
                >
                  <span className="font-mono text-xs text-muted-foreground">{roomId}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                </button>

                <div className="flex items-center gap-1.5">
                  <div className={`w-1.5 h-1.5 rounded-full ${
                    connectionStatus === "connected" ? "bg-foreground" :
                    connectionStatus === "connecting" ? "bg-muted-foreground pulse-dot" :
                    "bg-destructive"
                  }`} />
                  <span className="text-[11px] text-muted-foreground mr-4">
                    {connectionStatus === "connected"
                      ? peerConnected ? "Conectado" : "Esperando..."
                      : connectionStatus === "connecting" ? "Conectando"
                      : "Desconectado"}
                  </span>

                  {/* Auth Actions based on Guest status */}
                  {isGuest ? (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="h-8 text-[11px] font-medium hover:bg-secondary"
                      onClick={() => router.push("/login")}
                    >
                      Iniciar Sesión
                    </Button>
                  ) : (
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="h-8 text-[11px] font-medium text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={async () => {
                        const browserSupabase = createClient();
                        await browserSupabase.auth.signOut();
                        router.push("/login");
                      }}
                    >
                      Salir
                    </Button>
                  )}
                </div>
              </div>
            </header>

            {/* Video Area */}
            <div className="flex-1 relative overflow-hidden bg-border p-px flex flex-col md:flex-row min-h-0">
              
              {/* Main Screen Share Area (if any) */}
              {isScreenSharing && (
                <div className="flex-1 relative bg-black overflow-hidden m-px rounded-xl transition-all duration-500 ease-in-out">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted // Always muted local screen share
                    className="w-full h-full object-contain"
                  />
                  <Badge variant="outline" className="absolute bottom-3 left-3 bg-background/80 text-[10px] backdrop-blur-sm">
                    Tu Pantalla
                  </Badge>
                </div>
              )}

              {/* Cameras Sidebar (or Grid if no screen share) */}
              <div 
                className={`relative gap-2 p-2 flex ${
                  isScreenSharing 
                    ? "flex-row md:flex-col w-full md:w-[280px] h-32 md:h-full shrink-0 transition-all duration-500 ease-in-out" 
                    : "flex-1 grid grid-cols-1 md:grid-cols-2"
                }`}
              >
                {/* Local Camera (Hidden if sharing screen, otherwise shown) */}
                <div className={`relative bg-secondary/30 rounded-xl overflow-hidden shadow-sm transition-all duration-500 ${isScreenSharing ? "hidden" : "h-full"}`}>
                  <video
                    ref={isScreenSharing ? undefined : localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover scale-x-[-1]"
                  />
                  {!isScreenSharing && (
                    <Badge variant="outline" className="absolute bottom-3 left-3 bg-background/80 text-[10px] backdrop-blur-sm">
                      Tú
                    </Badge>
                  )}
                  {isVideoOff && !isScreenSharing && (
                    <div className="absolute inset-0 flex items-center justify-center bg-background/80 backdrop-blur-sm">
                      <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground">
                          <path d="m2 2 20 20" />
                          <path d="m14 14 3 3v-3l4 4v-11l-4 4V8a2 2 0 0 0-2-2H7l7 7Z" />
                          <path d="m2 8v11a2 2 0 0 0 2 2h14" />
                        </svg>
                      </div>
                    </div>
                  )}
                </div>

                {/* Remote Peer */}
                <div className="relative bg-secondary/30 rounded-xl overflow-hidden shadow-sm transition-all duration-500 h-full flex items-center justify-center">
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {!peerConnected && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-background/50 backdrop-blur-sm">
                      <div className="h-12 w-12 rounded-full border border-dashed border-primary/50 flex items-center justify-center mb-3 animate-spin-slow">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-primary">
                          <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4M4.93 19.07l2.83-2.83M16.24 7.76l2.83-2.83" />
                        </svg>
                      </div>
                      <p className="text-xs font-medium text-muted-foreground">Esperando al otro participante...</p>
                    </div>
                  )}
                  {peerConnected && (
                    <Badge variant="outline" className="absolute bottom-3 right-3 bg-background/80 text-[10px] backdrop-blur-sm border-primary/20 text-primary">
                      {isTranslating ? "Traduciendo" : "Directo"}
                    </Badge>
                  )}
                  
                  {/* Remote Subtitles overlay */}
                  <div className="absolute bottom-10 left-0 w-full p-4 flex flex-col gap-2 pointer-events-none">
                    {subtitles.map(sub => (
                      <div key={sub.id} className="w-full flex justify-center animate-in slide-in-from-bottom-2 fade-in">
                        <span className="bg-black/70 backdrop-blur-md text-white px-3 py-1.5 rounded-lg text-sm max-w-[80%] text-center shadow-lg border border-white/10">
                          {sub.translated}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

              {/* Action Bar */}
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-2 rounded-2xl bg-background/80 backdrop-blur-xl border border-border shadow-2xl z-50 transition-all duration-300">
                <TooltipProvider delayDuration={300}>
                  
                  <div className="flex items-center gap-2 pr-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant={isMuted ? "destructive" : "secondary"}
                          size="icon"
                          className="rounded-full h-10 w-10 transition-colors"
                          onClick={toggleMute}
                        >
                          {isMuted ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <line x1="2" y1="2" x2="22" y2="22"></line>
                              <path d="M18.89 13.23A7.12 7.12 0 0 0 19 12v-2"></path>
                              <path d="M5 10v2a7 7 0 0 0 12 5"></path>
                              <path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"></path>
                              <path d="M9 9v3a3 3 0 0 0 5.12 2.12"></path>
                              <line x1="12" y1="19" x2="12" y2="22"></line>
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"></path>
                              <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
                              <line x1="12" y1="19" x2="12" y2="22"></line>
                            </svg>
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs">{isMuted ? 'Activar micrófono' : 'Silenciar'}</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant={isVideoOff ? "destructive" : "secondary"}
                          size="icon"
                          className="rounded-full h-10 w-10 transition-colors"
                          onClick={toggleVideo}
                        >
                          {isVideoOff ? (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="m2 2 20 20" />
                              <path d="m14 14 3 3v-3l4 4v-11l-4 4V8a2 2 0 0 0-2-2H7l7 7Z" />
                              <path d="m2 8v11a2 2 0 0 0 2 2h14" />
                            </svg>
                          ) : (
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.934a.5.5 0 0 0-.777-.416L16 11" />
                              <rect x="2" y="6" width="14" height="12" rx="2" ry="2" />
                            </svg>
                          )}
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs">{isVideoOff ? 'Activar cámara' : 'Apagar cámara'}</TooltipContent>
                    </Tooltip>

                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant={isScreenSharing ? "default" : "secondary"}
                          size="icon"
                          className="rounded-full h-10 w-10 transition-all font-semibold"
                          onClick={toggleScreenShare}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
                            <line x1="8" y1="21" x2="16" y2="21" />
                            <line x1="12" y1="17" x2="12" y2="21" />
                          </svg>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs">{isScreenSharing ? 'Dejar de compartir' : 'Compartir pantalla'}</TooltipContent>
                    </Tooltip>
                  </div>

                  <Separator orientation="vertical" className="h-6" />

                  <div className="flex items-center gap-2 pl-2 pr-3">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="flex items-center gap-2 bg-secondary/50 p-1.5 rounded-xl border">
                          <div className="flex flex-col items-center">
                            <Label htmlFor="translation-toggle" className="text-[9px] text-muted-foreground font-semibold uppercase tracking-wider mb-1 cursor-pointer">
                              IA Trad.
                            </Label>
                            <Switch
                              id="translation-toggle"
                              checked={isTranslating}
                              onCheckedChange={setIsTranslating}
                              className="scale-90"
                            />
                          </div>
                        </div>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-[10px] max-w-[150px] text-center leading-tight">
                        Activa/desactiva la traducción simultánea de voz con IA
                      </TooltipContent>
                    </Tooltip>
                  </div>

                  <Separator orientation="vertical" className="h-6" />

                  <div className="pl-2">
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Button
                          variant="destructive"
                          size="icon"
                          className="rounded-full h-10 w-10 px-0 shadow-md shadow-destructive/20"
                          onClick={handleHangUp}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7 2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.42 19.42 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91" />
                            <line x1="23" y1="1" x2="1" y2="23" />
                          </svg>
                        </Button>
                      </TooltipTrigger>
                      <TooltipContent side="top" className="text-xs font-semibold">Cerrar Llamada</TooltipContent>
                    </Tooltip>
                  </div>
                  
                </TooltipProvider>
              </div>

            </div>

            {/* Room Code Dialog */}
      <Dialog open={showRoomCode} onOpenChange={setShowRoomCode}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Sala creada</DialogTitle>
            <DialogDescription>
              Comparte este código para que alguien se una
            </DialogDescription>
          </DialogHeader>

          <div className="mt-2">
            <button
              onClick={copyRoomCode}
              className="w-full border rounded-lg px-4 py-4 text-center hover:bg-secondary transition-colors group"
            >
              <span className="font-mono text-2xl font-semibold tracking-[0.3em]">
                {roomId}
              </span>
              <p className="text-[11px] text-muted-foreground mt-2 group-hover:text-foreground transition-colors">
                Click para copiar
              </p>
            </button>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 rounded-md bg-secondary">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Hablas en</p>
              <p className="font-medium">{LANGUAGES[nativeLang].flag} {LANGUAGES[nativeLang].name}</p>
            </div>
            <div className="p-3 rounded-md bg-secondary">
              <p className="text-[10px] text-muted-foreground uppercase tracking-wider mb-1">Escuchas en</p>
              <p className="font-medium">{LANGUAGES[listenLang].flag} {LANGUAGES[listenLang].name}</p>
            </div>
          </div>

          <Button onClick={() => setShowRoomCode(false)} className="w-full mt-1">
            Entendido
          </Button>
        </DialogContent>
      </Dialog>
    </main>
        );
      }}
    </CallAccessGate>
  );
}
