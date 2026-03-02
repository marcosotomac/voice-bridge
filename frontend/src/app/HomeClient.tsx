"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LANGUAGES, LanguageCode } from "@/lib/constants";
import { Video, LogIn, Settings } from "lucide-react";

export function HomeClient({ isAuthenticated }: { isAuthenticated: boolean }) {
  const router = useRouter();
  const [nativeLang, setNativeLang] = useState<LanguageCode>("es");
  const [listenLang, setListenLang] = useState<LanguageCode>("en");
  const [joinRoomId, setJoinRoomId] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const handleCreateRoom = () => {
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    
    setIsCreating(true);
    const roomId = Math.random().toString(36).substring(2, 8).toLowerCase();
    
    router.push(
      `/call/${roomId}?native=${nativeLang}&listen=${listenLang}`
    );
  };

  const handleJoinRoom = () => {
    if (joinRoomId.trim()) {
      router.push(
        `/call/${joinRoomId.trim()}?native=${nativeLang}&listen=${listenLang}`
      );
    }
  };

  return (
    <Card className="w-full shadow-lg border-border">
      <CardHeader className="pb-4">
        <CardTitle className="text-xl flex items-center gap-2">
          <Settings className="w-5 h-5 text-muted-foreground" />
          Nueva Llamada
        </CardTitle>
        <CardDescription>
          Configura tus preferencias de idioma antes de unirte.
        </CardDescription>
      </CardHeader>

      <CardContent className="flex flex-col gap-6">
        
        {/* Settings Area */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase text-muted-foreground">
              Yo Hablo
            </Label>
            <Select
              value={nativeLang}
              onValueChange={(v) => setNativeLang(v as LanguageCode)}
            >
              <SelectTrigger className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(LANGUAGES).map(([code, { name, flag }]) => (
                  <SelectItem key={code} value={code}>
                    <span className="flex items-center gap-2">
                      <span>{flag}</span>
                      <span>{name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label className="text-xs font-semibold uppercase text-muted-foreground">
              Quiero Escuchar
            </Label>
            <Select
              value={listenLang}
              onValueChange={(v) => setListenLang(v as LanguageCode)}
            >
              <SelectTrigger className="h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(LANGUAGES).map(([code, { name, flag }]) => (
                  <SelectItem key={code} value={code}>
                    <span className="flex items-center gap-2">
                      <span>{flag}</span>
                      <span>{name}</span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Action: Create */}
        <div className="space-y-3 pt-2">
          <Button
            size="lg"
            className="w-full h-12 font-medium"
            onClick={handleCreateRoom}
            disabled={isCreating}
          >
            <Video className="w-4 h-4 mr-2" />
            {isCreating ? "Creando sala..." : "Crear Sala"}
          </Button>
          {!isAuthenticated && (
            <p className="text-center text-xs text-muted-foreground flex items-center justify-center gap-1.5">
              <LogIn className="w-3.5 h-3.5" />
              Debes iniciar sesión para crear
            </p>
          )}
        </div>

        <div className="relative py-2">
          <div className="absolute inset-0 flex items-center">
            <span className="w-full border-t border-border" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-card px-3 text-muted-foreground font-medium">
              o únete con código
            </span>
          </div>
        </div>

        {/* Action: Join */}
        <div className="flex gap-3">
          <Input
            placeholder="Ej. xy12rt"
            className="h-11 flex-1 font-mono text-sm"
            value={joinRoomId}
            onChange={(e) => setJoinRoomId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleJoinRoom()}
          />
          <Button
            variant="secondary"
            className="h-11 px-6 font-medium"
            onClick={handleJoinRoom}
            disabled={!joinRoomId.trim()}
          >
            Unirse
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
