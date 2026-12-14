import React, { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
import { UserProfile } from '../../types';
import { TOOLKIT_MODULES } from '../../data/toolkitModulesData';
import { getToolkitProgress } from '../../utils/toolkitProgress';
import { sounds } from '../../utils/soundEffects';

interface LearningToolsHubProps {
  profile?: UserProfile;
  onOpenTool: (toolId: string) => void;
}

export const LearningToolsHub: React.FC<LearningToolsHubProps> = ({ profile, onOpenTool }) => {
  const toolkitProgress = useMemo(
    () => getToolkitProgress(profile?.completedLessons || []),
    [profile?.completedLessons]
  );

  return (
    <div className="space-y-2 animate-in fade-in duration-300">
      {TOOLKIT_MODULES.map((tool) => {
        const progress = toolkitProgress[tool.id] || 0;
        const started = progress > 0;
        return (
          <button
            key={tool.id}
            type="button"
            onClick={() => {
              sounds.playTap();
              onOpenTool(tool.id);
            }}
            className="w-full flex items-center gap-3 px-4 min-[360px]:px-5 py-3 bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 hover:from-teal-100/80 dark:hover:from-teal-950/50 rounded-2xl border border-teal-200/70 dark:border-teal-500/20 text-left transition-all active:scale-[0.98] cursor-pointer group"
          >
            <span className="w-11 h-11 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-500/20 flex items-center justify-center text-xl shrink-0 group-hover:scale-105 transition-transform">
              {tool.icon}
            </span>

            <span className="flex-1 min-w-0">
              <span className="flex items-center gap-2">
                <span className="font-display font-bold text-sm text-ink leading-tight">
                  {tool.title}
                </span>
                {started && (
                  <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-100 dark:bg-teal-500/15 border border-teal-200/60 dark:border-teal-400/30 rounded-full px-1.5 py-0.5 shrink-0">
                    {progress}%
                  </span>
                )}
              </span>
              <span className="block text-xs text-muted mt-0.5 truncate">{tool.purpose}</span>
            </span>

            <ChevronRight className="w-4 h-4 text-stone-400 dark:text-stone-500 group-hover:text-teal-600 dark:group-hover:text-teal-400 group-hover:translate-x-0.5 transition-all shrink-0" />
          </button>
        );
      })}
    </div>
  );
};
