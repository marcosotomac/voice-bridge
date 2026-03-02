import { login, signup } from "./actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const error = params.error as string | undefined;

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-[400px] flex flex-col gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-full bg-foreground" />
            <span className="text-xl font-semibold tracking-[-0.01em]">VoiceBridge</span>
          </div>
          <p className="text-sm text-muted-foreground">
            Inicia sesión o crea una cuenta para comenzar a traducir
          </p>
        </div>

        <form className="flex flex-col gap-4">
          <div className="space-y-4 rounded-xl border bg-card text-card-foreground shadow-sm p-6">
            {error && (
              <div className="text-sm font-medium text-destructive mb-4">
                {error}
              </div>
            )}
            
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input 
                id="email" 
                name="email" 
                type="email" 
                placeholder="me@ejemplo.com"
                required 
              />
            </div>
            
            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <Input 
                id="password" 
                name="password" 
                type="password" 
                required 
              />
            </div>

            <div className="pt-2 flex flex-col gap-2">
              <Button formAction={login} className="w-full">
                Iniciar Sesión
              </Button>
              <Button formAction={signup} variant="outline" className="w-full">
                Registrarse
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
