/**
 * WebRTC peer connection manager.
 * Handles SDP negotiation and ICE candidates for P2P video/audio.
 */

import { SupabaseRealtimeManager } from "./websocket";

const ICE_SERVERS: RTCConfiguration = {
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
  ],
};

export class WebRTCManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private realtime: SupabaseRealtimeManager;
  private onRemoteStream: (stream: MediaStream) => void;
  private onConnectionStateChange: (state: RTCPeerConnectionState) => void;

  constructor(
    realtime: SupabaseRealtimeManager,
    onRemoteStream: (stream: MediaStream) => void,
    onConnectionStateChange: (state: RTCPeerConnectionState) => void
  ) {
    this.realtime = realtime;
    this.onRemoteStream = onRemoteStream;
    this.onConnectionStateChange = onConnectionStateChange;
  }

  async initialize(localStream: MediaStream): Promise<void> {
    this.localStream = localStream;
    this.pc = new RTCPeerConnection(ICE_SERVERS);

    // Add local tracks to peer connection
    localStream.getTracks().forEach((track) => {
      this.pc!.addTrack(track, localStream);
    });

    // Handle remote tracks
    this.pc.ontrack = (event) => {
      console.log("[WebRTC] Remote track received:", event.track.kind);
      if (event.streams[0]) {
        this.onRemoteStream(event.streams[0]);
      }
    };

    // Handle ICE candidates
    this.pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.realtime.sendSignal({
          type: "ice_candidate",
          candidate: event.candidate.toJSON(),
        });
      }
    };

    // Monitor connection state
    this.pc.onconnectionstatechange = () => {
      console.log("[WebRTC] Connection state:", this.pc?.connectionState);
      this.onConnectionStateChange(
        this.pc?.connectionState || "disconnected"
      );
    };
  }

  async createOffer(targetUserId?: string): Promise<void> {
    if (!this.pc) return;

    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);

    this.realtime.sendSignal({
      type: "offer",
      sdp: offer.sdp,
      sdpType: offer.type,
      target: targetUserId,
    });

    console.log("[WebRTC] Offer sent");
  }

  async handleOffer(
    sdp: string,
    sdpType: RTCSdpType,
    fromUserId: string
  ): Promise<void> {
    if (!this.pc) return;

    await this.pc.setRemoteDescription(
      new RTCSessionDescription({ type: sdpType, sdp })
    );
    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);

    this.realtime.sendSignal({
      type: "answer",
      sdp: answer.sdp,
      sdpType: answer.type,
      target: fromUserId,
    });

    console.log("[WebRTC] Answer sent to:", fromUserId);
  }

  async handleAnswer(sdp: string, sdpType: RTCSdpType): Promise<void> {
    if (!this.pc) return;
    await this.pc.setRemoteDescription(
      new RTCSessionDescription({ type: sdpType, sdp })
    );
    console.log("[WebRTC] Answer received");
  }

  async handleIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.pc) return;
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (e) {
      console.error("[WebRTC] ICE candidate error:", e);
    }
  }

  toggleVideo(enabled: boolean) {
    this.localStream?.getVideoTracks().forEach((t) => (t.enabled = enabled));
  }

  toggleAudio(enabled: boolean) {
    this.localStream?.getAudioTracks().forEach((t) => (t.enabled = enabled));
  }

  async replaceVideoTrack(newTrack: MediaStreamTrack): Promise<void> {
    if (!this.pc) return;
    
    const senders = this.pc.getSenders();
    const videoSender = senders.find(s => s.track && s.track.kind === 'video');
    
    if (videoSender) {
      await videoSender.replaceTrack(newTrack);
    }
  }

  getLocalStream(): MediaStream | null {
    return this.localStream;
  }

  close() {
    this.pc?.close();
    this.pc = null;
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
  }
}
