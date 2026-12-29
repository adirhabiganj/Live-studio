import React, { useState } from 'react';
import { History, Search, Trash2 } from 'lucide-react';
import { useStudio } from '../context/StudioContext';

function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [h, m, s].map((n) => String(n).padStart(2, '0')).join(':');
}

export const HistoryView: React.FC = () => {
  const { history, deleteHistoryEntry } = useStudio();
  const [query, setQuery] = useState('');

  const filtered = history.filter((item) => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      item.title.toLowerCase().includes(q) ||
      item.platforms.some((p) => p.toLowerCase().includes(q)) ||
      (item.recordingFile || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col h-full min-h-0 overflow-y-auto bg-[#0B0E14] p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <div>
          <h1 className="text-lg font-semibold text-white">Broadcast &amp; Recording History</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Persistent session logs saved on the studio server after each broadcast or local
            recording
          </p>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title or platform..."
            className="pl-8 pr-3 py-1.5 text-xs bg-[#111622] border border-white/10 rounded text-white outline-none focus:border-[#3B82F6] w-60"
          />
        </div>
      </div>

      <div className="bg-[#111622] border border-white/[0.08] rounded overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-400 space-y-2">
            <History className="w-6 h-6 mx-auto text-slate-600" />
            <p>
              No completed broadcasts or recordings logged yet. Sessions are recorded automatically
              when you stop a stream or local recording.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0F141F] text-slate-400 border-b border-white/[0.06]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Broadcast Title</th>
                  <th className="py-2.5 px-3 font-medium">Platform</th>
                  <th className="py-2.5 px-3 font-medium">Start Time</th>
                  <th className="py-2.5 px-3 font-medium">End Time</th>
                  <th className="py-2.5 px-3 font-medium text-right">Duration</th>
                  <th className="py-2.5 px-3 font-medium">Status</th>
                  <th className="py-2.5 px-3 font-medium">Recording</th>
                  <th className="py-2.5 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-4 font-medium text-white">{item.title}</td>
                    <td className="py-2.5 px-3 text-slate-300">{item.platforms.join(', ')}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                      {new Date(item.startedAt).toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-400">
                      {new Date(item.endedAt).toLocaleTimeString()}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-200">
                      {formatDuration(item.durationSec)}
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={
                          item.status === 'completed' || item.status === 'recording_only'
                            ? 'text-emerald-400'
                            : item.status === 'partial_failure'
                              ? 'text-amber-300'
                              : 'text-rose-400'
                        }
                      >
                        {item.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-400">
                      {item.recordingFile || '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => deleteHistoryEntry(item.id)}
                        className="p-1 text-slate-400 hover:text-rose-400"
                        title="Delete record"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
