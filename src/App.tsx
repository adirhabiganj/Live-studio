import React from 'react';
import {
  Film,
  History,
  Layers,
  LayoutDashboard,
  Monitor,
  Radio,
  Settings,
  Sliders,
  Smartphone,
  Type,
  Video,
} from 'lucide-react';
import { AudioMixerView } from './components/AudioMixerView';
import { BroadcastView } from './components/BroadcastView';
import { DashboardView } from './components/DashboardView';
import { GraphicsView } from './components/GraphicsView';
import { HistoryView } from './components/HistoryView';
import { MobileCameraApp } from './components/MobileCameraApp';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RecordingsView } from './components/RecordingsView';
import { RemoteDevicesView } from './components/RemoteDevicesView';
import { SceneEditorView } from './components/SceneEditorView';
import { SettingsView } from './components/SettingsView';
import { SourcesView } from './components/SourcesView';
import { StudioView } from './components/StudioView';
import { StudioProvider, useStudio } from './context/StudioContext';
import type { NavSection } from './types/studio';

const NAV_ITEMS: Array<{ id: NavSection; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'studio', icon: Monitor },
  { id: 'scenes', icon: Layers },
  { id: 'sources', icon: Video },
  { id: 'remote-devices', icon: Smartphone },
  { id: 'audio', icon: Sliders },
  { id: 'graphics', icon: Type },
  { id: 'broadcast', icon: Radio },
  { id: 'recordings', icon: Film },
  { id: 'history', icon: History },
  { id: 'settings', icon: Settings },
];

const StudioShell: React.FC = () => {
  const {
    activeNav,
    setActiveNav,
    t,
    settings,
    updateSettings,
    pendingRequests,
    isStreaming,
    recordingState,
    toastMessage,
  } = useStudio();

  const renderPage = () => {
    switch (activeNav) {
      case 'dashboard':
        return <DashboardView />;
      case 'studio':
        return <StudioView />;
      case 'scenes':
        return <SceneEditorView />;
      case 'sources':
        return <SourcesView />;
      case 'remote-devices':
        return <RemoteDevicesView />;
      case 'audio':
        return <AudioMixerView />;
      case 'graphics':
        return <GraphicsView />;
      case 'broadcast':
        return <BroadcastView />;
      case 'recordings':
        return <RecordingsView />;
      case 'history':
        return <HistoryView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <StudioView />;
    }
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#0B0E14] text-[#F1F5F9]">
      {/* Main 11-Section Broadcast Sidebar */}
      <aside className="w-[216px] shrink-0 border-r border-white/[0.08] bg-[#0D1119] flex flex-col">
        <div className="h-12 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <span className="font-display font-bold text-sm tracking-tight text-white truncate">
            {t.appName}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto py-2 px-2 space-y-0.5">
          {NAV_ITEMS.map(({ id, icon: Icon }) => {
            const active = activeNav === id;
            const hasPending = id === 'remote-devices' && pendingRequests.length > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveNav(id)}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1A2334] text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#3B82F6]' : 'text-slate-400'}`}
                  />
                  <span className="truncate">{t.nav[id]}</span>
                </span>
                {hasPending && (
                  <span className="text-[11px] font-mono font-bold text-amber-400">
                    {pendingRequests.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Language Switcher, Install Button & Honest Tally */}
        <div className="p-3 border-t border-white/[0.08] space-y-2 shrink-0 text-xs">
          <PWAInstallButton />
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>{isStreaming ? 'ON AIR' : 'Standby'}</span>
            <span>{recordingState === 'recording' ? 'REC' : 'Idle'}</span>
          </div>
          <div className="grid grid-cols-2 gap-1 p-0.5 bg-[#0B0E14] rounded border border-white/[0.08]">
            <button
              type="button"
              onClick={() => updateSettings({ language: 'en' })}
              className={`py-1 rounded text-[11px] font-medium ${
                settings.language === 'en' ? 'bg-[#232D42] text-white' : 'text-slate-400'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => updateSettings({ language: 'bn' })}
              className={`py-1 rounded text-[11px] font-medium ${
                settings.language === 'bn' ? 'bg-[#232D42] text-white' : 'text-slate-400'
              }`}
            >
              বাংলা
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col relative overflow-hidden">
        {renderPage()}

        {/* Non-intrusive Toast Notification */}
        {toastMessage && (
          <div
            role="status"
            className={`fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded border text-xs font-medium shadow-xl max-w-md ${
              toastMessage.tone === 'error'
                ? 'bg-[#2A1218] border-rose-500/40 text-rose-200'
                : toastMessage.tone === 'success'
                  ? 'bg-[#0F241D] border-emerald-500/40 text-emerald-200'
                  : 'bg-[#151D2B] border-white/15 text-slate-100'
            }`}
          >
            {toastMessage.text}
          </div>
        )}
      </main>
    </div>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen bg-[#0B0E14] text-[#F1F5F9] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-lg border border-white/10 bg-[#111622] p-6 space-y-4">
            <h1 className="text-base font-semibold text-white">Windows Live Studio</h1>
            <p className="text-xs text-slate-300 leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded bg-[#3B82F6] hover:bg-[#2563EB] text-white text-xs font-medium"
            >
              Reload Studio
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const pathname = window.location.pathname.toLowerCase();
  const modeParam = new URLSearchParams(window.location.search).get('mode')?.toLowerCase();

  // Standalone Android Companion Camera App route (path or bundled ?mode=mobile)
  if (pathname === '/mobile' || pathname.startsWith('/mobile/') || modeParam === 'mobile') {
    return (
      <AppErrorBoundary>
        <MobileCameraApp role="mobile" />
      </AppErrorBoundary>
    );
  }

  // Standalone Remote Guest Interview route (path or bundled ?mode=guest)
  if (pathname === '/guest' || pathname.startsWith('/guest/') || modeParam === 'guest') {
    return (
      <AppErrorBoundary>
        <MobileCameraApp role="guest" />
      </AppErrorBoundary>
    );
  }

  // Primary Windows Live Studio Production Desktop Interface
  return (
    <AppErrorBoundary>
      <StudioProvider>
        <StudioShell />
      </StudioProvider>
    </AppErrorBoundary>
  );
}
