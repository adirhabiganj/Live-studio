import type { AudioChannelState } from '../types/studio';

interface ChannelNodes {
  sourceNode: AudioNode;
  delayNode: DelayNode;
  eqLow: BiquadFilterNode;
  eqMid: BiquadFilterNode;
  eqHigh: BiquadFilterNode;
  compressor: DynamicsCompressorNode;
  gateGain: GainNode;
  faderGain: GainNode;
  broadcastSend: GainNode;
  monitorSend: GainNode;
  analyser: AnalyserNode;
  buffer: Float32Array<ArrayBuffer>;
  state: AudioChannelState;
}

/**
 * BroadcastAudioEngine
 * Real Web Audio API DSP mixer with:
 * - Independent broadcast bus (sent to Program MediaRecorder & RTMP stream)
 * - Independent monitor bus (sent to operator headphones/speakers)
 * - Per-channel Lip-Sync Delay, 3-Band EQ, Compressor, Noise Gate, and Real RMS VU metering
 * - Strictly enforces that remote device mics never enter broadcastBus unless broadcastEnabled is true.
 * - Private Intercom is never connected to broadcastBus.
 */
class BroadcastAudioEngine {
  private ctx: AudioContext | null = null;
  private broadcastMasterGain: GainNode | null = null;
  private broadcastDest: MediaStreamAudioDestinationNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterBuffer: Float32Array<ArrayBuffer> = new Float32Array(new ArrayBuffer(256 * 4));
  private monitorMasterGain: GainNode | null = null;
  private channels = new Map<string, ChannelNodes>();
  private masterVolume = 1.0;
  private masterMuted = false;

  ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.broadcastMasterGain = this.ctx.createGain();
      this.broadcastMasterGain.gain.value = this.masterMuted ? 0 : this.masterVolume;

      this.broadcastDest = this.ctx.createMediaStreamDestination();
      this.masterAnalyser = this.ctx.createAnalyser();
      this.masterAnalyser.fftSize = 256;
      this.masterBuffer = new Float32Array(new ArrayBuffer(this.masterAnalyser.fftSize * 4));

      this.broadcastMasterGain.connect(this.masterAnalyser);
      this.masterAnalyser.connect(this.broadcastDest);

      this.monitorMasterGain = this.ctx.createGain();
      this.monitorMasterGain.gain.value = 0.85;
      this.monitorMasterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  getBroadcastAudioStream(): MediaStream {
    this.ensureContext();
    return this.broadcastDest!.stream;
  }

  attachStreamChannel(channelId: string, stream: MediaStream, state: AudioChannelState): void {
    if (stream.getAudioTracks().length === 0) return;
    const ctx = this.ensureContext();
    this.detachChannel(channelId);
    const sourceNode = ctx.createMediaStreamSource(stream);
    this.wireChannel(channelId, sourceNode, state);
  }

  attachMediaElementChannel(
    channelId: string,
    el: HTMLMediaElement,
    state: AudioChannelState,
  ): void {
    const ctx = this.ensureContext();
    this.detachChannel(channelId);
    try {
      const sourceNode = ctx.createMediaElementSource(el);
      this.wireChannel(channelId, sourceNode, state);
    } catch {
      // Element already wired to an AudioContext
    }
  }

  private wireChannel(channelId: string, sourceNode: AudioNode, state: AudioChannelState): void {
    const ctx = this.ensureContext();

    const delayNode = ctx.createDelay(1.0);
    const eqLow = ctx.createBiquadFilter();
    eqLow.type = 'lowshelf';
    eqLow.frequency.value = 120;

    const eqMid = ctx.createBiquadFilter();
    eqMid.type = 'peaking';
    eqMid.frequency.value = 1000;
    eqMid.Q.value = 1.0;

    const eqHigh = ctx.createBiquadFilter();
    eqHigh.type = 'highshelf';
    eqHigh.frequency.value = 8000;

    const compressor = ctx.createDynamicsCompressor();
    compressor.attack.value = 0.005;
    compressor.release.value = 0.2;

    const gateGain = ctx.createGain();
    gateGain.gain.value = 1;

    const faderGain = ctx.createGain();
    const broadcastSend = ctx.createGain();
    const monitorSend = ctx.createGain();

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    const buffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));

    sourceNode.connect(delayNode);
    delayNode.connect(eqLow);
    eqLow.connect(eqMid);
    eqMid.connect(eqHigh);
    eqHigh.connect(compressor);
    compressor.connect(gateGain);
    gateGain.connect(faderGain);
    faderGain.connect(analyser);

    analyser.connect(broadcastSend);
    broadcastSend.connect(this.broadcastMasterGain!);

    analyser.connect(monitorSend);
    monitorSend.connect(this.monitorMasterGain!);

    const nodes: ChannelNodes = {
      sourceNode,
      delayNode,
      eqLow,
      eqMid,
      eqHigh,
      compressor,
      gateGain,
      faderGain,
      broadcastSend,
      monitorSend,
      analyser,
      buffer,
      state,
    };

    this.channels.set(channelId, nodes);
    this.updateChannel(channelId, state);
  }

  updateChannel(channelId: string, state: AudioChannelState): void {
    const nodes = this.channels.get(channelId);
    if (!nodes || !this.ctx) return;
    nodes.state = state;
    const now = this.ctx.currentTime;

    nodes.delayNode.delayTime.setTargetAtTime(Math.min(Math.max(state.delayMs, 0), 500) / 1000, now, 0.02);
    nodes.eqLow.gain.setTargetAtTime(state.eqLow, now, 0.02);
    nodes.eqMid.gain.setTargetAtTime(state.eqMid, now, 0.02);
    nodes.eqHigh.gain.setTargetAtTime(state.eqHigh, now, 0.02);

    // Toggle compressor effectively by adjusting ratio/threshold
    if (state.compressor) {
      nodes.compressor.threshold.setTargetAtTime(-24, now, 0.02);
      nodes.compressor.ratio.setTargetAtTime(6, now, 0.02);
    } else {
      nodes.compressor.threshold.setTargetAtTime(0, now, 0.02);
      nodes.compressor.ratio.setTargetAtTime(1, now, 0.02);
    }

    nodes.faderGain.gain.setTargetAtTime(state.muted ? 0 : state.volume, now, 0.015);
    // Remote devices never enter broadcast bus unless broadcastEnabled is explicitly true
    nodes.broadcastSend.gain.setTargetAtTime(state.broadcastEnabled ? 1 : 0, now, 0.015);
    nodes.monitorSend.gain.setTargetAtTime(state.monitoring ? 1 : 0, now, 0.015);
  }

  setMaster(volume: number, muted: boolean): void {
    this.masterVolume = volume;
    this.masterMuted = muted;
    if (this.broadcastMasterGain && this.ctx) {
      this.broadcastMasterGain.gain.setTargetAtTime(
        muted ? 0 : volume,
        this.ctx.currentTime,
        0.015,
      );
    }
  }

  detachChannel(channelId: string): void {
    const nodes = this.channels.get(channelId);
    if (!nodes) return;
    try {
      nodes.sourceNode.disconnect();
      nodes.broadcastSend.disconnect();
      nodes.monitorSend.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    this.channels.delete(channelId);
  }

  /**
   * Computes real-time RMS audio levels (0..1 normalized) for every active channel & master,
   * and applies soft noise gating when enabled.
   */
  readLevels(): { channels: Record<string, number>; master: number } {
    const result: Record<string, number> = {};
    for (const [id, nodes] of this.channels.entries()) {
      nodes.analyser.getFloatTimeDomainData(nodes.buffer);
      let sumSq = 0;
      for (let i = 0; i < nodes.buffer.length; i++) {
        sumSq += nodes.buffer[i] * nodes.buffer[i];
      }
      const rms = Math.sqrt(sumSq / nodes.buffer.length);
      const db = rms > 0.00001 ? 20 * Math.log10(rms) : -100;

      // Apply real Noise Gate attenuation if signal falls below threshold
      if (this.ctx && nodes.state.noiseGateDb > -75) {
        const gateOpen = db >= nodes.state.noiseGateDb ? 1 : 0.02;
        nodes.gateGain.gain.setTargetAtTime(gateOpen, this.ctx.currentTime, 0.03);
      } else if (this.ctx) {
        nodes.gateGain.gain.setTargetAtTime(1, this.ctx.currentTime, 0.03);
      }

      // Normalize -60dB..0dB to 0..1
      const norm = Math.min(1, Math.max(0, (db + 60) / 60));
      result[id] = nodes.state.muted ? 0 : norm;
    }

    let masterNorm = 0;
    if (this.masterAnalyser && !this.masterMuted) {
      this.masterAnalyser.getFloatTimeDomainData(this.masterBuffer);
      let sumSq = 0;
      for (let i = 0; i < this.masterBuffer.length; i++) {
        sumSq += this.masterBuffer[i] * this.masterBuffer[i];
      }
      const rms = Math.sqrt(sumSq / this.masterBuffer.length);
      const db = rms > 0.00001 ? 20 * Math.log10(rms) : -100;
      masterNorm = Math.min(1, Math.max(0, (db + 60) / 60));
    }

    return { channels: result, master: masterNorm };
  }
}

export const audioEngine = new BroadcastAudioEngine();
