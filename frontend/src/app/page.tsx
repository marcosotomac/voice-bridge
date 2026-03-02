import { createClient } from "@/utils/supabase/server";
import { signout } from "@/app/login/actions";
import { HomeClient } from "./HomeClient";
import { Button } from "@/components/ui/button";
import { Globe2 } from "lucide-react";

export default async function Home() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground selection:bg-primary/20">
      
      {/* Clean Navigation */}
      <nav className="sticky top-0 z-50 flex items-center justify-between px-6 md:px-12 h-16 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 flex items-center justify-center rounded-lg bg-primary">
            <Globe2 className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="text-lg font-semibold tracking-tight">VoiceBridge</span>
        </div>
        
        <div className="flex items-center gap-6">
          <span className="text-sm font-medium text-muted-foreground hidden md:block">
            Traducción en tiempo real
          </span>
          {user ? (
            <div className="flex items-center gap-4">
              <span className="text-sm font-medium hidden sm:block">
                {user.email}
              </span>
              <form action={signout}>
                <Button variant="outline" size="sm" type="submit" className="text-xs">
                  Cerrar Sesión
                </Button>
              </form>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <a href="/login">
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex text-sm">
                  Iniciar Sesión
                </Button>
              </a>
              <a href="/login">
                <Button size="sm" className="text-sm">
                  Registrarse
                </Button>
              </a>
            </div>
          )}
        </div>
      </nav>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col lg:flex-row items-center justify-center gap-12 lg:gap-20 px-6 lg:px-24 py-12 lg:py-0 max-w-[1400px] w-full mx-auto">
        
        {/* Hero Text Left */}
        <div className="flex-1 w-full max-w-2xl text-center lg:text-left pt-10 lg:pt-0">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary text-secondary-foreground border border-border mb-6">
            <span className="flex h-1.5 w-1.5 rounded-full bg-primary font-bold"></span>
            <span className="text-xs font-medium uppercase tracking-wide">Plataforma de Videollamadas</span>
          </div>
          
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.15] text-foreground">
            Comunícate <br className="hidden lg:block"/>
            sin barreras de idioma
          </h1>
          
          <p className="mt-6 text-lg text-muted-foreground leading-relaxed max-w-xl mx-auto lg:mx-0">
            VoiceBridge ofrece videollamadas de baja latencia con traducción de voz a voz en tiempo real. Selecciona tu idioma, crea una sala y comparte el enlace al instante.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-3">
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground px-4 py-2 bg-secondary/50 rounded-md border border-border">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-primary" stroke="currentColor" strokeWidth="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
              Traducción Precisa
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground px-4 py-2 bg-secondary/50 rounded-md border border-border">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-primary" stroke="currentColor" strokeWidth="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
              Baja Latencia
            </div>
            <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground px-4 py-2 bg-secondary/50 rounded-md border border-border">
              <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4 text-primary" stroke="currentColor" strokeWidth="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                <polyline points="22 4 12 14.01 9 11.01"></polyline>
              </svg>
              Acceso a Invitados
            </div>
          </div>
        </div>

        {/* Interactive Form Right */}
        <div className="w-full max-w-[420px] shrink-0">
          <HomeClient isAuthenticated={!!user} />
        </div>

      </main>

      {/* Footer */}
      <footer className="mt-auto py-6 border-t border-border flex flex-col justify-center items-center bg-muted/20">
        <div className="text-sm font-medium text-foreground">
          VoiceBridge
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Diseñado para conexiones globales
        </p>
      </footer>
    </div>
  );
}
