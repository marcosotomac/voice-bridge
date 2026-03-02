# VoiceBridge

VoiceBridge es una plataforma de videollamadas de baja latencia diseñada para romper barreras idiomáticas mediante traducción de voz a voz en tiempo real. Utiliza WebRTC para la transmisión multimedia peer-to-peer y Supabase para el manejo de estado en tiempo real y autenticación.

## Arquitectura

- **Frontend:** Next.js (App Router), React, Tailwind CSS, Shadcn UI
- **Infraestructura:** Supabase (Auth, Realtime Broadcast)
- **Comunicaciones:** WebRTC (Peer-to-Peer)
- **Traducción:** Web Speech API (STT/TTS nativo del navegador) + Google Translate API

## Requisitos Previos

- Node.js 18 o superior
- Cuenta y proyecto configurado en Supabase

## Configuración Ambiental

Crea un archivo `.env.local` en el directorio `frontend/` y añade tus credenciales de Supabase:

```env
NEXT_PUBLIC_SUPABASE_URL=tu_url_de_supabase
NEXT_PUBLIC_SUPABASE_ANON_KEY=tu_anon_key_de_supabase
```

## Instalación y Ejecución

1. Navega al directorio del cliente:
   ```bash
   cd frontend
   ```

2. Instala las dependencias:
   ```bash
   npm install
   ```

3. Inicia el servidor de desarrollo:
   ```bash
   npm run dev
   ```

La aplicación estará disponible en `http://localhost:3000`.

## Funcionalidades Principales

- **Acceso de Invitados:** Permite unirse a salas existentes mediante un enlace sin necesidad de registro.
- **Autenticación Segura:** Gestión de sesiones de usuario persistentes mediante Supabase SSR.
- **Traducción Simultánea:** Reconocimiento de voz y síntesis integrados directamente en el flujo de la videollamada.
- **Compartir Pantalla:** Soporte nativo y responsivo para compartir pantalla durante las sesiones.

## Licencia

Distribuido bajo la Licencia MIT.
