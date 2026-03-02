/**
 * Supabase Realtime manager for signaling and translation channels.
 */

import { supabase } from "./supabase";
import { RealtimeChannel } from "@supabase/supabase-js";

export type SignalMessage = {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
};

export type TranslationResult = {
  type: "translation";
  from: string;
  original_text: string;
  translated_text: string;
  source_lang: string;
  target_lang: string;
  is_interim: boolean;
};

export class SupabaseRealtimeManager {
  private channel: RealtimeChannel | null = null;
  private roomId: string;
  private userId: string;
  private onSignalMessage: (msg: SignalMessage) => void;
  private onTranslationMessage: (msg: TranslationResult) => void;

  constructor(
    roomId: string,
    userId: string,
    onSignalMessage: (msg: SignalMessage) => void,
    onTranslationMessage: (msg: TranslationResult) => void
  ) {
    this.roomId = roomId;
    this.userId = userId;
    this.onSignalMessage = onSignalMessage;
    this.onTranslationMessage = onTranslationMessage;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      try {
        console.log(`[Supabase Realtime] Connecting to room:${this.roomId}`);
        
        // Create a single channel for the room
        this.channel = supabase.channel(`room:${this.roomId}`);

        // Listen for WebRTC Signaling messages
        this.channel.on(
          "broadcast",
          { event: "signal" },
          (payload) => {
            // Ignore our own messages (Supabase might loop them back depending on config, but just to be safe)
            if (payload.payload.from === this.userId) return;
            this.onSignalMessage(payload.payload as SignalMessage);
          }
        );

        // Listen for Translation messages
        this.channel.on(
          "broadcast",
          { event: "translation" },
          (payload) => {
            if (payload.payload.from === this.userId) return;
            this.onTranslationMessage(payload.payload as TranslationResult);
          }
        );

        // Subscribe to the channel
        this.channel.subscribe((status) => {
          if (status === "SUBSCRIBED") {
            console.log(`[Supabase Realtime] Subscribed to room:${this.roomId}`);
            
            // Announce we joined (replaces the WebSocket connection implicit join)
            this.sendSignal({ type: "user_joined", user_id: this.userId });
            
            resolve();
          } else if (status === "CLOSED") {
            console.log(`[Supabase Realtime] Closed connection to room:${this.roomId}`);
          } else if (status === "CHANNEL_ERROR") {
            console.error(`[Supabase Realtime] Error connecting to room:${this.roomId}`);
            reject(new Error("Supabase Realtime channel error"));
          }
        });
      } catch (err) {
        reject(new Error(`Failed to initialize Supabase Realtime: ${err}`));
      }
    });
  }

  // --- Signaling ---

  sendSignal(msg: Omit<SignalMessage, 'from'>) {
    if (this.channel) {
      this.channel.send({
        type: "broadcast",
        event: "signal",
        payload: { ...msg, from: this.userId },
      });
    }
  }

  // --- Translation ---

  /** Send a translation result to other peers */
  sendTranslation(result: Omit<TranslationResult, 'from'>) {
    if (this.channel) {
      this.channel.send({
        type: "broadcast",
        event: "translation",
        payload: { ...result, from: this.userId },
      });
    }
  }

  close() {
    if (this.channel) {
      this.sendSignal({ type: "user_left", user_id: this.userId });
      supabase.removeChannel(this.channel);
      this.channel = null;
    }
  }
}
