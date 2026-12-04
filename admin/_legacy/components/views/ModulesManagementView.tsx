import React, { useState } from 'react';
import { Layers, Plus, BookOpen, Edit, CheckCircle, Sparkles, Eye } from 'lucide-react';
import { INITIAL_MODULES } from '@/src/data/curriculumData';
import { Module } from '@/src/types';
import {
  ContentPreviewModal,
  PublicationBadge,
  PublicationSelect,
  PublicationStatus,
} from '../ContentWorkflow';

export function ModulesManagementView() {
  const [modules, setModules] = useState<Module[]>(INITIAL_MODULES);
  const [statuses, setStatuses] = useState<Record<string, PublicationStatus>>({});
  const [previewModule, setPreviewModule] = useState<Module | null>(null);

  const statusOf = (id: string): PublicationStatus => statuses[id] ?? 'published';
  const setStatus = (id: string, next: PublicationStatus) =>
    setStatuses((current) => ({ ...current, [id]: next }));

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#11222D] p-5 rounded-2xl border border-stone-200 dark:border-white/10 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 dark:text-white flex items-center gap-2">
            <Layers className="w-5 h-5 text-teal-600" />
            Instructional Modules Manager (/admin/modules)
          </h2>
          <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
            Organize thematic progression tracks from basic daily greetings to complex market negotiations.
          </p>
        </div>

        <button
          onClick={() => alert('New Module Dialog')}
          className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5 shadow-sm transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Create New Module</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {modules.map((m, idx) => (
          <div
            key={m.id}
            className="bg-white dark:bg-[#11222D] rounded-2xl p-5 border border-stone-200 dark:border-white/10 shadow-sm space-y-4 hover:border-teal-500/50 transition-all"
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-500/10 text-teal-600 flex items-center justify-center font-bold text-sm">
                  #{idx + 1}
                </div>
                <div>
                  <h3 className="font-bold text-stone-900 dark:text-white text-sm">{m.title}</h3>
                  <span className="text-xs font-medium text-teal-600 block">{m.titleBisaya}</span>
                </div>
              </div>

              <PublicationBadge status={statusOf(m.id)} />
            </div>

            <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
              {m.description}
            </p>

            <div className="pt-3 border-t border-stone-100 dark:border-white/5 flex items-center justify-between gap-2 flex-wrap">
              <span className="font-semibold text-stone-500">
                📚 {m.lessons.length} Core Lessons Assigned
              </span>
              <div className="flex items-center gap-2">
                <PublicationSelect status={statusOf(m.id)} onChange={(next) => setStatus(m.id, next)} />
                <button
                  type="button"
                  onClick={() => setPreviewModule(m)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-600 dark:text-stone-300 transition-colors"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Preview
                </button>
                <button
                  onClick={() => alert(`Editing module: ${m.title}`)}
                  className="px-3 py-1 rounded-lg bg-stone-100 dark:bg-stone-800 hover:bg-stone-200 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-200 font-semibold transition-colors"
                >
                  Configure
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {previewModule && (
        <ContentPreviewModal
          title={previewModule.title}
          subtitle={previewModule.titleBisaya}
          status={statusOf(previewModule.id)}
          onClose={() => setPreviewModule(null)}
        >
          <p>{previewModule.description}</p>
          <div className="rounded-xl bg-stone-50 dark:bg-stone-800/60 p-3 space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
              Lessons learners will see ({previewModule.lessons.length})
            </span>
            {previewModule.lessons.map((lesson) => (
              <p key={lesson.id} className="text-[11px] font-semibold text-stone-700 dark:text-stone-200">
                • {lesson.title} <span className="text-stone-400 font-normal">({lesson.titleBisaya})</span>
              </p>
            ))}
          </div>
        </ContentPreviewModal>
      )}
    </div>
  );
}
