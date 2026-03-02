"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/utils/supabase/client";

export function CallAccessGate({
  roomId,
  children,
}: {
  roomId: string;
  children: (userId: string, isGuest: boolean) => React.ReactNode;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [accessState, setAccessState] = useState<
    "checking" | "authenticated" | "guest_prompt" | "guest_joined"
  >("checking");
  const [userId, setUserId] = useState<string>("");

  useEffect(() => {
    const checkUser = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        setUserId(user.id);
        setAccessState("authenticated");
      } else {
        setAccessState("guest_prompt");
      }
      setLoading(false);
    };

    checkUser();
  }, []);

  const handleJoinAsGuest = () => {
    // Generate a temporary guest ID
    const guestId = `guest-${Math.random().toString(36).slice(2, 10)}`;
    setUserId(guestId);
    setAccessState("guest_joined");
  };

  const handleLogin = () => {
    // Redirect to login, but we could also pass a ?next parameter if we wanted
    router.push("/login");
  };

  if (loading || accessState === "checking") {
    return (
      <div className="h-screen w-screen bg-background flex items-center justify-center">
        <div className="flex items-center gap-2 text-muted-foreground">
          <div className="w-4 h-4 rounded-full bg-foreground pulse-dot" />
          <span className="text-sm font-medium">Verificando acceso...</span>
        </div>
      </div>
    );
  }

  if (accessState === "authenticated" || accessState === "guest_joined") {
    return <>{children(userId, accessState === "guest_joined")}</>;
  }

  // Show the Guest Prompt
  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-[400px] flex flex-col gap-6 text-center">
        <div className="flex flex-col items-center gap-2">
          <div className="h-8 w-8 rounded-full bg-foreground" />
          <h1 className="text-2xl font-semibold tracking-[-0.01em]">VoiceBridge</h1>
          <p className="text-muted-foreground mt-2">
            Estás a punto de unirte a la sala <span className="font-mono text-foreground font-medium">{roomId}</span>
          </p>
        </div>

        <div className="space-y-4 rounded-xl border bg-card text-card-foreground shadow-sm p-6 text-left">
          <div className="space-y-2">
            <h3 className="font-medium">¿Cómo deseas continuar?</h3>
            <p className="text-sm text-muted-foreground">
              Puedes iniciar sesión para usar tu cuenta, o unirte rápidamente como invitado.
            </p>
          </div>

          <div className="pt-4 flex flex-col gap-3">
            <Button onClick={handleLogin} className="w-full h-11">
              Iniciar Sesión o Registrarse
            </Button>
            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-2 text-muted-foreground">o</span>
              </div>
            </div>
            <Button
              onClick={handleJoinAsGuest}
              variant="outline"
              className="w-full h-11"
            >
              Unirse como Invitado
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
