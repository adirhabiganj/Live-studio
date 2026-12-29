export type NavSection =
  | 'dashboard'
  | 'studio'
  | 'scenes'
  | 'sources'
  | 'remote-devices'
  | 'audio'
  | 'graphics'
  | 'broadcast'
  | 'recordings'
  | 'history'
  | 'settings';

export type Language = 'en' | 'bn';

export type VideoSourceKind =
  | 'android_front'
  | 'android_back'
  | 'android_screen'
  | 'webcam'
  | 'usb_camera'
  | 'capture_card'
  | 'display_capture'
  | 'window_capture'
  | 'video_file'
  | 'image_file'
  | 'browser_source'
  | 'rtmp_source'
  | 'srt_source'
  | 'webrtc_source'
  | 'remote_guest';

export type AudioSourceKind =
  | 'android_mic'
  | 'computer_mic'
  | 'usb_mic'
  | 'audio_interface'
  | 'audio_file'
  | 'system_audio'
  | 'network_audio';

export type SourceKind = VideoSourceKind | AudioSourceKind;

export type SourceCategory =
  | 'cameras'
  | 'mobile'
  | 'studio_cameras'
  | 'screen_capture'
  | 'video_files'
  | 'network_sources'
  | 'audio_sources'
  | 'graphics';

export interface MediaSourceItem {
  id: string;
  name: string;
  kind: SourceKind;
  isAudioOnly: boolean;
  group: string;
  favorite: boolean;
  enabled: boolean;
  locked: boolean;
  visible: boolean;
  status: 'connected' | 'connecting' | 'disconnected' | 'error';
  errorMessage?: string;
  deviceId?: string; // Physical mediaDeviceId or remote paired deviceId
  remoteDeviceId?: string;
  url?: string; // Video/image blob URL, browser URL, or RTMP/SRT URL
  loop?: boolean;
  resolution?: string;
  fps?: number;
  aspectRatio?: '16:9' | '4:3' | '9:16' | '1:1';
  createdAt: number;
}

export interface SceneItemTransform {
  id: string;
  sourceId?: string;
  graphicId?: string;
  name: string;
  x: number; // 0..100 % of canvas width
  y: number; // 0..100 % of canvas height
  width: number; // 0..100 %
  height: number; // 0..100 %
  rotation: number; // degrees
  cropTop: number; // 0..45 %
  cropRight: number;
  cropBottom: number;
  cropLeft: number;
  opacity: number; // 0..1
  visible: boolean;
  locked: boolean;
  zIndex: number;
}

export type TransitionType = 'cut' | 'fade' | 'dissolve' | 'stinger';

export interface Scene {
  id: string;
  name: string;
  backgroundColor: string;
  transitionType: TransitionType;
  transitionDurationMs: number;
  items: SceneItemTransform[];
}

export type GraphicKind =
  | 'channel_logo'
  | 'watermark'
  | 'lower_third'
  | 'presenter_name'
  | 'breaking_news'
  | 'news_ticker'
  | 'date_time'
  | 'location'
  | 'sponsor_banner'
  | 'custom_text'
  | 'image_overlay'
  | 'video_overlay';

export interface GraphicOverlay {
  id: string;
  name: string;
  kind: GraphicKind;
  visible: boolean;
  title: string;
  subtitle?: string;
  tickerText?: string;
  imageUrl?: string;
  accentColor: string;
  bgColor: string;
  textColor: string;
  x: number; // %
  y: number; // %
  width: number; // %
  height: number; // %
  fontSize: number;
  opacity: number;
  animation: 'none' | 'fade' | 'slide';
  isTemplate?: boolean;
}

export interface AudioChannelState {
  id: string;
  sourceId: string;
  name: string;
  isRemote: boolean;
  volume: number; // 0..1.5 (1.0 = 0dB)
  muted: boolean;
  broadcastEnabled: boolean; // Remote mics default false!
  monitoring: boolean;
  noiseSuppression: boolean;
  noiseGateDb: number; // -80..-10
  compressor: boolean;
  eqLow: number; // -12..12 dB
  eqMid: number;
  eqHigh: number;
  delayMs: number; // 0..500 ms lip-sync
}

export type MultiviewMode = 'adaptive' | 'manual';

export type MultiviewPreset =
  | '2cam'
  | '4cam'
  | '6cam'
  | '8cam'
  | '12cam'
  | '16cam'
  | 'presenter_focus'
  | 'news_production'
  | 'interview'
  | 'custom';

export interface MultiviewTileLayout {
  sourceId: string;
  colSpan: number;
  rowSpan: number;
  order: number;
  pinned: boolean;
  hidden: boolean;
  aspectRatio: '16:9' | '4:3' | '9:16';
}

export interface SavedMultiviewLayout {
  id: string;
  name: string;
  preset: MultiviewPreset;
  tiles: MultiviewTileLayout[];
}

export interface RemoteDeviceTelemetry {
  cameraFacing?: 'user' | 'environment' | 'screen';
  resolution?: string;
  fps?: number;
  batteryLevel?: number; // 0..100
  batteryCharging?: boolean;
  torchOn?: boolean;
  torchSupported?: boolean;
  micMuted?: boolean;
  screenSharing?: boolean;
  connectionType?: string;
  rttMs?: number;
  bitrateKbps?: number;
  updatedAt?: number;
}

export interface RemoteDevice {
  id: string;
  name: string;
  role: 'mobile' | 'guest';
  approved: boolean;
  revoked: boolean;
  online: boolean;
  createdAt: number;
  lastSeenAt: number;
  permissions: {
    video: boolean;
    audio: boolean;
    screenShare: boolean;
    remoteControl: boolean;
    intercom: boolean;
  };
  telemetry: RemoteDeviceTelemetry | null;
  rtcState?: RTCPeerConnectionState;
}

export interface PairingInviteRecord {
  id: string;
  code: string;
  token: string;
  role: 'mobile' | 'guest';
  label: string;
  createdAt: number;
  expiresAt: number;
  maxUses: number;
  uses: number;
}

export interface BroadcastPlatformConfig {
  id: 'youtube' | 'facebook';
  enabled: boolean;
  oauthConnected: boolean;
  accountName?: string;
  selectedDestinationId?: string;
  destinations: Array<{ id: string; name: string; type: string }>;
  title: string;
  description: string;
  thumbnailDataUrl?: string;
  rtmpUrl: string;
  streamKey: string;
  status: 'idle' | 'connecting' | 'live' | 'reconnecting' | 'error' | 'stopped';
  error?: string;
  bytesSent: number;
  startedAt?: number;
}

export interface LocalRecording {
  id: string;
  filename: string;
  blobUrl: string;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  createdAt: number;
  resolution: string;
  fps: number;
}

export interface BroadcastHistoryEntry {
  id: string;
  title: string;
  platforms: string[];
  startedAt: number;
  endedAt: number;
  durationSec: number;
  status: 'completed' | 'partial_failure' | 'failed' | 'recording_only';
  recordingFile?: string;
  recordingSizeBytes?: number;
  notes?: string;
}

export interface StudioSettings {
  language: Language;
  projectName: string;
  outputResolution: '720p' | '1080p' | '1440p' | '4k';
  outputFps: 24 | 25 | 30 | 50 | 60;
  videoBitrateKbps: number;
  audioBitrateKbps: number;
  encoderPreference: 'auto' | 'nvenc' | 'qsv' | 'amf' | 'software';
  recordingFormat: 'video/webm;codecs=vp9,opus' | 'video/webm;codecs=vp8,opus' | 'video/mp4';
  recordingQuality: 'high' | 'medium' | 'broadcast';
  recordingFolderLabel: string;
  separateAudioTracks: boolean;
  quickTakeEnabled: boolean;
  confirmBeforeStopStream: boolean;
  shortcuts: {
    take: string;
    cut: string;
    toggleRecord: string;
    toggleStream: string;
    toggleMultiview: string;
    muteMaster: string;
  };
}

export interface ServerHealthInfo {
  ok: boolean;
  appUrl: string;
  ffmpegAvailable: boolean;
  youtubeOAuthConfigured: boolean;
  facebookOAuthConfigured: boolean;
  turnConfigured: boolean;
}
