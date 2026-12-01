export interface Metric {
  value: number | null;
  unit: string;
  collectedAt: string | null;
  source: string;
  sensorId: string | null;
  status: string;
  reason: string | null;
}
export interface Sample { at: string; value: number }
export interface Volume { name: string; label: string; used: Metric; free: Metric; read: Metric; write: Metric }
export interface Telemetry {
  collectedAt: string;
  cpu: string | null;
  gpu: string | null;
  metrics: Record<string, Metric>;
  volumes: Volume[];
  history: Record<string, Sample[]>;
}
export interface Game {
  status: 'live' | 'inactive' | 'unavailable';
  reason: string | null;
  process: string | null;
  fps: number | null;
  average: number | null;
  low1: number | null;
  low01: number | null;
  frameTime: number | null;
  history: Sample[] | null;
  collectedAt: string | null;
}
export interface Display { id: string; name: string; hdrSupported: boolean | null; hdrEnabled: boolean | null }
export interface Desktop {
  buttonProtocol?: number;
  macro?: { id: string; button: string; profile: string | null; status: string; step: number; total: number; reason: string | null; updatedAt: string } | null;
  sessionId?: number;
  remoteSession?: boolean;
  reason?: string;
  status: string;
  collectedAt: string | null;
  track: string | null;
  artist: string | null;
  app: string | null;
  playback: string | null;
  volume: number | null;
  muted: boolean | null;
  displays: Display[] | null;
  canPrevious: boolean;
  canToggle: boolean;
  canNext: boolean;
}
export interface SystemButton { id: string; label: string; icon: string; kind: string; builtin: string | null; quick?: boolean; color?: string | null }
export interface ButtonProfile { id: string; name: string; buttons: SystemButton[] }
export interface Snapshot { sentAt: string; telemetry: Telemetry; game: Game; desktop: Desktop; buttons?: SystemButton[]; profiles?: ButtonProfile[]; defaultProfile?: string; buttonsError?: string | null }
export interface Session { paired: boolean; control: boolean; csrf: string | null }
export interface ActionReply { status: 'success' | 'failure' | 'unknown'; reason: string | null; state: Desktop | null }
