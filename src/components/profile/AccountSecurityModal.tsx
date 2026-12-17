import React, { useState } from 'react';
import { X, Shield, AlertTriangle, Trash2, Clock } from 'lucide-react';
import { UserProfile } from '../../types';
import { sounds } from '../../utils/soundEffects';

interface AccountSecurityModalProps {
  profile: UserProfile;
  onDeleteAccount: () => Promise<{ success: boolean; error?: string }>;
  onClose: () => void;
}

export const AccountSecurityModal: React.FC<AccountSecurityModalProps> = ({
  onDeleteAccount,
  onClose,
}) => {
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleConfirmDelete = async () => {
    if (deleteConfirmationText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Please type "DELETE" exactly to confirm account removal.');
      sounds.playWrong();
      return;
    }
    if (deleting) return;

    sounds.playTap();
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await onDeleteAccount();
      if (!result.success) {
        setDeleteError(result.error || 'Account deletion failed. Please try again.');
        sounds.playWrong();
        return;
      }
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
      <div
        className="w-full max-w-md bg-teal-50 dark:bg-[#1B3242] rounded-3xl border-2 border-ink/60 dark:border-white/50 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        role="dialog"
        aria-labelledby="security-title"
      >
        {/* Header */}
        <div className="p-4 border-b-2 border-ink/40 dark:border-white/30 flex items-center justify-between bg-teal-100/80 dark:bg-teal-950/50">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-600 dark:text-teal-400 flex items-center justify-center font-bold">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="security-title"
                className="font-display font-black text-sm text-stone-900 dark:text-white"
              >
                Account & Security
              </h2>
              <p className="text-[10px] text-stone-500 dark:text-stone-400">
                Credentials, session tokens & data safeguards
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              sounds.playTap();
              onClose();
            }}
            className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950/60 text-stone-500 hover:text-stone-900 dark:hover:text-on-brand flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* 30-day restriction notice */}
          <div className="p-3.5 bg-amber-100 dark:bg-amber-950/50 rounded-2xl border-2 border-amber-500/60 dark:border-amber-400/50 space-y-1.5">
            <div className="flex items-center gap-1.5 text-amber-900 dark:text-amber-200 font-black text-xs">
              <Clock className="w-4 h-4 shrink-0 text-amber-700 dark:text-amber-300" />
              <span>30-Day Account Lockout</span>
            </div>
            <p className="text-[11px] text-amber-950 dark:text-amber-100 leading-snug font-semibold">
              If you delete your account, your email will be <strong>locked for 30 days</strong>.
              You cannot log in or create a new account until the 30 days are over.
            </p>
          </div>

          {/* Danger Zone: Account Deletion */}
          <div className="pt-2 border-t-2 border-ink/30 dark:border-white/25 space-y-2">
            {!showDeleteConfirm ? (
              <button
                type="button"
                onClick={() => {
                  sounds.playTap();
                  setShowDeleteConfirm(true);
                }}
                className="w-full py-3 px-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer border-2 border-rose-800/60 shadow-md active:scale-[0.98]"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Account &amp; Erase Telemetry</span>
              </button>
            ) : (
              <div className="p-3.5 bg-rose-100 dark:bg-rose-950/50 border-2 border-rose-500/70 dark:border-rose-400/50 rounded-2xl space-y-2.5 animate-in fade-in duration-150">
                <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200 font-black text-xs">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>Permanent Account Deletion Warning</span>
                </div>
                <p className="text-[11px] text-rose-950 dark:text-rose-100 leading-snug font-semibold">
                  This will permanently delete your account, learner profile, Whisper recordings,
                  streak history, and badges. Your email will be locked for <strong>30 days</strong>{' '}
                  — you cannot log in or create a new account until then. Type{' '}
                  <strong>DELETE</strong> below to confirm.
                </p>

                {deleteError && (
                  <p className="text-[10px] text-rose-600 dark:text-rose-400 font-bold">
                    {deleteError}
                  </p>
                )}

                <input
                  type="text"
                  value={deleteConfirmationText}
                  onChange={(e) => {
                    setDeleteConfirmationText(e.target.value);
                    if (deleteError) setDeleteError(null);
                  }}
                  placeholder="Type DELETE to confirm"
                  className="w-full bg-white dark:bg-teal-950/60 border-2 border-rose-500/70 dark:border-rose-400/50 rounded-xl px-3 py-2 text-xs font-mono font-bold text-stone-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                />

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      sounds.playTap();
                      setShowDeleteConfirm(false);
                      setDeleteConfirmationText('');
                    }}
                    className="px-3 py-1.5 text-xs text-stone-700 dark:text-stone-300 font-bold cursor-pointer border-2 border-ink/30 dark:border-white/30 rounded-xl hover:bg-white/60 dark:hover:bg-white/10 active:scale-[0.97] transition-all"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmDelete}
                    disabled={deleting}
                    className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white text-xs font-black shadow-md border-2 border-rose-800/60 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    {deleting ? 'Deleting…' : 'Erase My Data'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t-2 border-ink/30 dark:border-white/25 flex items-center justify-end bg-teal-100/80 dark:bg-teal-950/50">
          <button
            onClick={() => {
              sounds.playTap();
              onClose();
            }}
            className="px-5 py-2 rounded-xl text-xs font-black bg-teal-600 hover:bg-teal-500 text-on-brand shadow-md border-2 border-teal-800/60 active:scale-[0.98] transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
