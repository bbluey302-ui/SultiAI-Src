import React, { useEffect, useRef, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Flag,
  Plus,
  Send,
  AlertTriangle,
  CheckCircle,
  Sparkles,
  Volume2,
  Filter,
  ShieldCheck,
  HelpCircle,
  MessageSquare,
  Loader2,
} from 'lucide-react';
import { CommunityPost, CommunityComment } from '../types';
import { playAudioUrl, speakBisaya, stopBisayaPlayback } from '../utils/audio';
import { communityAudioUrl } from '../data/communityAudio';
import { sounds } from '../utils/soundEffects';
import { UserAvatar } from './shared/UserAvatar';
import {
  LearnerContentError,
  addCommunityComment,
  createCommunityPost,
  listCommunityPosts,
  reportCommunityPost,
  toggleCommunityLike,
} from '../services/learnerContentService';

interface CommunityScreenProps {
  /** Signed-in learner's display name — new posts/comments are authored by them */
  userName?: string;
  /** Signed-in learner's avatar */
  userAvatar?: string;
}

export const CommunityScreen: React.FC<CommunityScreenProps> = ({
  userName = 'You',
  userAvatar,
}) => {
  const authorName = userName;
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedPost, setSelectedPost] = useState<CommunityPost | null>(null);
  const [newCommentText, setNewCommentText] = useState('');
  const [showNewPostModal, setShowNewPostModal] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostBisaya, setNewPostBisaya] = useState('');
  const [newPostEnglish, setNewPostEnglish] = useState('');
  const [newPostCategory, setNewPostCategory] = useState<
    'Expression' | 'Question' | 'Cultural Tip'
  >('Expression');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('All');
  const [reportedPostIds, setReportedPostIds] = useState<string[]>([]);
  const [reportModalPostId, setReportModalPostId] = useState<string | null>(null);
  const [reportSuccess, setReportSuccess] = useState(false);
  const [playingPostId, setPlayingPostId] = useState<string | null>(null);
  const playSeqRef = useRef(0);

  const loadPosts = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setPosts(await listCommunityPosts());
    } catch (error: any) {
      const message =
        error instanceof LearnerContentError && error.code === 'MIGRATION_REQUIRED'
          ? error.message
          : error?.message || 'Could not load the community feed.';
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadPosts();
    return () => stopBisayaPlayback();
  }, []);

  const replacePost = (postId: string, updater: (post: CommunityPost) => CommunityPost) => {
    setPosts((prev) => prev.map((post) => (post.id === postId ? updater(post) : post)));
    setSelectedPost((prev) => (prev && prev.id === postId ? updater(prev) : prev));
  };

  // Toggle Like — persisted, then reconciled with the server's real count.
  const handleToggleLike = async (postId: string) => {
    sounds.playTap();
    setActionError(null);
    replacePost(postId, (post) => ({
      ...post,
      likedByMe: !post.likedByMe,
      likes: Math.max(0, post.likes + (post.likedByMe ? -1 : 1)),
    }));

    try {
      const result = await toggleCommunityLike(postId);
      replacePost(postId, (post) => ({ ...post, likedByMe: result.liked, likes: result.likes }));
      if (result.liked) sounds.playCorrect();
    } catch (error: any) {
      setActionError(error?.message || 'Could not save your reaction.');
      void loadPosts();
    }
  };

  // Play/stop audio for a post. speakBisaya cancels any in-flight speech or
  // TTS audio before starting, so playback never overlaps.
  const handlePlayAudio = async (postId: string, text: string) => {
    const seq = ++playSeqRef.current;
    if (playingPostId === postId) {
      stopBisayaPlayback();
      setPlayingPostId(null);
      return;
    }
    setPlayingPostId(postId);
    sounds.playTap();
    try {
      // Curated seed posts ship pre-rendered clips so pronunciation is
      // identical on every device; other posts use live TTS.
      const clip = communityAudioUrl(text);
      if (clip) {
        await playAudioUrl(clip);
      } else {
        await speakBisaya(text, 0.9, 'cebuano');
      }
    } finally {
      // Only the latest request may clear the playing state — a cancelled
      // utterance resolving late must not wipe a newer playback's indicator.
      if (playSeqRef.current === seq) setPlayingPostId(null);
    }
  };

  // Add Comment
  const handleAddComment = async (postId: string) => {
    const text = newCommentText.trim();
    if (!text || isSubmitting) return;
    sounds.playTap();
    setIsSubmitting(true);
    setActionError(null);

    try {
      const newComment: CommunityComment = await addCommunityComment(postId, text, authorName);
      replacePost(postId, (post) => ({ ...post, comments: [...post.comments, newComment] }));
      setNewCommentText('');
    } catch (error: any) {
      setActionError(error?.message || 'Could not post your reply.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Create New Post
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostBisaya.trim() || isSubmitting) return;

    setIsSubmitting(true);
    setActionError(null);
    try {
      const newPost = await createCommunityPost({
        authorName,
        authorAvatar: userAvatar,
        category: newPostCategory,
        title: newPostTitle.trim(),
        contentBisaya: newPostBisaya.trim(),
        contentEnglish: newPostEnglish.trim() || 'Translation not provided yet.',
      });

      sounds.playFanfare();
      setPosts((prev) => [newPost, ...prev]);
      setShowNewPostModal(false);
      setNewPostTitle('');
      setNewPostBisaya('');
      setNewPostEnglish('');
    } catch (error: any) {
      setActionError(error?.message || 'Could not publish your post.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Report post
  const handleConfirmReport = async () => {
    if (!reportModalPostId || isSubmitting) return;
    sounds.playTap();
    setIsSubmitting(true);
    setActionError(null);
    try {
      await reportCommunityPost(reportModalPostId, 'Reported from the community feed');
      setReportedPostIds((prev) => [...prev, reportModalPostId]);
      setReportSuccess(true);
      setTimeout(() => {
        setReportSuccess(false);
        setReportModalPostId(null);
      }, 1500);
    } catch (error: any) {
      setActionError(error?.message || 'Could not submit the report.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter posts
  const filteredPosts = posts.filter(
    (p) => selectedCategoryFilter === 'All' || p.category === selectedCategoryFilter
  );

  return (
    <div className="space-y-4 pb-24 px-4 min-[360px]:px-5 pt-0 max-w-[480px] mx-auto">
      {/* Community Header & Action — full-bleed padded container */}
      <div className="-mx-4 min-[360px]:-mx-5 rounded-none sm:rounded-2xl border-x-0 sm:border-x-2 border-2 border-teal-300/80 dark:border-teal-500/40 bg-gradient-to-br from-teal-100/80 via-white to-cyan-100/60 dark:from-teal-950/60 dark:via-[#1B3242] dark:to-cyan-950/40 shadow-md p-4 min-[360px]:px-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display font-black text-lg sm:text-xl text-stone-900 dark:text-white">
              SultiAI Community Hub
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-300 font-medium mt-0.5">
              Learn from native speakers &amp; fellow Bisaya learners
            </p>
          </div>

          <button
            onClick={() => {
              sounds.playTap();
              setShowNewPostModal(true);
            }}
            className="shrink-0 min-h-[38px] whitespace-nowrap bg-teal-700 hover:bg-teal-600 text-on-brand px-3.5 py-1.5 rounded-full text-[11px] font-black flex items-center gap-1.5 transition-all shadow-sm cursor-pointer active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create a post</span>
          </button>
        </div>
      </div>

      {/* Server state: the feed is loaded from Supabase, never seeded locally. */}
      {actionError && (
        <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/50 text-[11px] text-rose-700 dark:text-rose-300 font-semibold">
          {actionError}
        </div>
      )}

      {isLoading && (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-stone-500 dark:text-stone-400 font-semibold">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading community discussions…
        </div>
      )}

      {!isLoading && loadError && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-xs text-amber-800 dark:text-amber-200 space-y-2">
          <div className="font-bold">The community feed could not be loaded.</div>
          <p className="text-[11px] leading-relaxed">{loadError}</p>
          <button
            onClick={() => void loadPosts()}
            className="px-3 py-2 rounded-xl bg-amber-600 text-white font-bold text-[11px]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Posts Feed */}
      <div className="space-y-3.5">
        {filteredPosts.map((post) => {
          const isReported = reportedPostIds.includes(post.id);
          const isPlayingAudio = playingPostId === post.id;

          return (
            <div
              key={post.id}
              className={`bg-gradient-to-br from-teal-100/90 via-white to-cyan-100/70 dark:from-teal-950/50 dark:via-[#1B3242] dark:to-cyan-950/40 rounded-2xl p-4 border-2 border-ink/60 dark:border-white/50 shadow-lg space-y-3 transition-opacity ${
                isReported ? 'opacity-40 pointer-events-none' : ''
              }`}
            >
              {/* Author Row */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <UserAvatar
                    src={post.authorAvatar}
                    name={post.authorName}
                    alt={`${post.authorName}'s profile photo`}
                    className="w-9 h-9 rounded-full border-2 border-teal-200/70 dark:border-teal-800 shadow-sm"
                    fallbackClassName="text-xs"
                  />
                  <div>
                    <div className="text-xs font-black text-stone-900 dark:text-white font-display">
                      {post.authorName}
                    </div>
                    <div className="text-[10px] text-teal-700 dark:text-teal-400 font-semibold flex items-center gap-1">
                      <span>{post.authorTag}</span>
                      <span>·</span>
                      <span className="text-stone-400 dark:text-stone-500 font-normal">
                        {post.timestamp}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  <span className="text-[10px] bg-teal-100 dark:bg-teal-500/20 text-teal-800 dark:text-teal-200 px-2.5 py-0.5 rounded-full font-bold border border-teal-200/80 dark:border-teal-500/30">
                    {post.category}
                  </span>
                  <button
                    onClick={() => setReportModalPostId(post.id)}
                    className="p-1.5 text-stone-400 hover:text-rose-500 rounded-lg min-h-[36px] min-w-[36px] flex items-center justify-center cursor-pointer active:scale-[0.9] transition-transform"
                    title="Report inappropriate post"
                  >
                    <Flag className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Title & Bisaya Body */}
              <div className="space-y-1.5">
                <h3 className="font-display font-black text-sm text-stone-900 dark:text-white leading-snug">
                  {post.title}
                </h3>
                <div className="text-xs text-stone-900 dark:text-stone-100 bg-white dark:bg-teal-500/15 p-3 rounded-2xl border-2 border-teal-300 dark:border-teal-400/50 leading-relaxed font-bold flex items-start justify-between gap-2">
                  <span>"{post.contentBisaya}"</span>
                  <button
                    onClick={() => handlePlayAudio(post.id, post.contentBisaya)}
                    className={`p-1.5 rounded-xl shrink-0 transition-all cursor-pointer ${
                      isPlayingAudio
                        ? 'bg-teal-500 text-on-brand animate-pulse'
                        : 'bg-teal-50 dark:bg-teal-950/80 hover:bg-teal-100 dark:hover:bg-teal-900/80 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-500/30'
                    } active:scale-[0.95]`}
                    title={isPlayingAudio ? 'Stop playback' : 'Listen to phrase'}
                    aria-label={isPlayingAudio ? 'Stop phrase playback' : 'Play phrase'}
                    aria-pressed={isPlayingAudio}
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
                <p className="text-xs text-stone-600 dark:text-stone-300 italic leading-relaxed font-medium">
                  Translation: {post.contentEnglish}
                </p>
                {post.dialectNote && (
                  <div className="text-[11px] text-teal-900 dark:text-teal-200 bg-teal-100 dark:bg-teal-500/20 p-2.5 rounded-xl border border-teal-300/80 dark:border-teal-400/50 font-medium">
                    💡 {post.dialectNote}
                  </div>
                )}
              </div>

              {/* Action Bar */}
              <div className="flex items-center justify-between pt-2 border-t-2 border-teal-300/70 dark:border-teal-400/40 text-xs text-stone-600 dark:text-stone-300">
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => handleToggleLike(post.id)}
                    className={`flex items-center gap-1.5 font-bold transition-all min-h-[36px] cursor-pointer active:scale-[0.95] ${
                      post.likedByMe
                        ? 'text-rose-500'
                        : 'hover:text-stone-800 dark:hover:text-stone-200'
                    }`}
                  >
                    <Heart
                      className={`w-4 h-4 ${post.likedByMe ? 'fill-rose-500 animate-heart' : ''}`}
                    />
                    <span className="font-mono tabular-nums">{post.likes}</span>
                  </button>

                  <button
                    onClick={() => {
                      sounds.playTap();
                      setSelectedPost(selectedPost?.id === post.id ? null : post);
                    }}
                    className="flex items-center gap-1.5 hover:text-stone-800 dark:hover:text-stone-200 font-bold transition-colors min-h-[36px] cursor-pointer active:scale-[0.95]"
                  >
                    <MessageCircle className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span className="font-mono tabular-nums">{post.comments.length} replies</span>
                  </button>
                </div>

                {isReported && (
                  <span className="text-[10px] text-rose-600 font-bold bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded-md">
                    Flagged for Review
                  </span>
                )}
              </div>

              {/* Inline Comments Section */}
              {selectedPost?.id === post.id && (
                <div className="pt-2 border-t border-teal-100 dark:border-teal-500/15 space-y-2.5 animate-in fade-in duration-200">
                  <div className="space-y-2">
                    {post.comments.length === 0 ? (
                      <p className="text-[11px] text-stone-400 dark:text-stone-500 italic">
                        No comments yet. Be the first to share an answer!
                      </p>
                    ) : (
                      post.comments.map((c) => (
                        <div
                          key={c.id}
                          className="p-3 bg-teal-50/70 dark:bg-teal-500/10 rounded-2xl space-y-1 text-xs border border-teal-100 dark:border-teal-500/20"
                        >
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="font-bold text-stone-900 dark:text-white font-display">
                              {c.authorName}
                            </span>
                            <span className="text-stone-400 dark:text-stone-500 font-mono text-[10px]">
                              {c.timestamp}
                            </span>
                          </div>
                          <p className="text-stone-700 dark:text-stone-300 text-xs font-normal leading-relaxed">
                            {c.text}
                          </p>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add Comment Input */}
                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={newCommentText}
                      onChange={(e) => setNewCommentText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleAddComment(post.id)}
                      placeholder="Add a friendly reply or clarification..."
                      className="flex-1 bg-teal-50 dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 text-xs px-3.5 py-2.5 rounded-2xl focus:outline-none focus:ring-2 focus:ring-teal-500 min-h-[42px] border border-transparent dark:border-teal-500/15"
                    />
                    <button
                      onClick={() => handleAddComment(post.id)}
                      disabled={isSubmitting || !newCommentText.trim()}
                      className="min-h-[42px] px-3.5 bg-teal-600 hover:bg-teal-500 text-on-brand rounded-2xl text-xs font-black flex items-center justify-center btn-3d-teal shadow-sm cursor-pointer disabled:opacity-50 active:scale-[0.98]"
                    >
                      {isSubmitting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {!isLoading && !loadError && filteredPosts.length === 0 && (
          <div className="py-10 text-center text-xs text-stone-500 dark:text-stone-400">
            {posts.length === 0
              ? 'No community posts yet. Start the first discussion!'
              : 'No posts match this search or category.'}
          </div>
        )}
      </div>

      {/* New Post Modal */}
      {showNewPostModal && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 rounded-3xl p-5 max-w-sm w-full space-y-4 shadow-2xl border border-teal-200/70 dark:border-teal-500/20">
            <div className="flex items-center justify-between border-b border-teal-100 dark:border-teal-500/15 pb-2">
              <h3 className="font-display font-black text-sm text-stone-900 dark:text-white">
                Share a Bisaya Learning Post
              </h3>
              <button
                onClick={() => setShowNewPostModal(false)}
                className="text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 p-1 cursor-pointer font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreatePost} className="space-y-3 text-xs">
              <div>
                <label className="block text-stone-700 dark:text-stone-300 font-bold mb-1">
                  Category
                </label>
                <select
                  value={newPostCategory}
                  onChange={(e) => setNewPostCategory(e.target.value as any)}
                  className="w-full bg-teal-50 dark:bg-teal-950/60 text-stone-900 dark:text-white p-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 text-xs font-bold focus:ring-2 focus:ring-teal-500"
                >
                  <option value="Expression">Local Expression & Slang</option>
                  <option value="Question">Question / Meaning Clarification</option>
                  <option value="Cultural Tip">Cultural Context & Etiquette</option>
                </select>
              </div>

              <div>
                <label className="block text-stone-700 dark:text-stone-300 font-bold mb-1">
                  Title
                </label>
                <input
                  type="text"
                  value={newPostTitle}
                  onChange={(e) => setNewPostTitle(e.target.value)}
                  placeholder="e.g. When do locals use 'Lugar lang'?"
                  className="w-full bg-teal-50 dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 p-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 text-xs focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-stone-700 dark:text-stone-300 font-bold mb-1">
                  Bisaya Phrase or Query
                </label>
                <textarea
                  value={newPostBisaya}
                  onChange={(e) => setNewPostBisaya(e.target.value)}
                  placeholder="Write the Bisaya phrase or question..."
                  rows={2}
                  className="w-full bg-teal-50 dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 p-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 text-xs focus:ring-2 focus:ring-teal-500"
                  required
                />
              </div>

              <div>
                <label className="block text-stone-700 dark:text-stone-300 font-bold mb-1">
                  English Translation / Explanation
                </label>
                <input
                  type="text"
                  value={newPostEnglish}
                  onChange={(e) => setNewPostEnglish(e.target.value)}
                  placeholder="e.g. Stop here, driver! Used in jeepneys."
                  className="w-full bg-teal-50 dark:bg-teal-950/60 text-stone-900 dark:text-white placeholder:text-stone-400 dark:placeholder:text-stone-500 p-2.5 rounded-xl border border-teal-200/70 dark:border-teal-500/20 text-xs focus:ring-2 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewPostModal(false)}
                  className="py-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-stone-700 dark:text-stone-300 font-bold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="py-2.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-on-brand font-black text-xs btn-3d-teal shadow-md disabled:opacity-50 active:scale-[0.98]"
                >
                  {isSubmitting ? 'Publishing…' : 'Publish Post'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Post Modal */}
      {reportModalPostId && (
        <div className="fixed inset-0 z-50 bg-stone-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-gradient-to-br from-teal-50/90 via-white to-cyan-50/60 dark:from-teal-950/30 dark:via-[#1B3242] dark:to-cyan-950/20 rounded-3xl p-5 max-w-xs w-full text-center space-y-4 shadow-2xl border border-teal-200/70 dark:border-teal-500/20">
            <div className="w-12 h-12 bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 rounded-2xl mx-auto flex items-center justify-center border border-rose-200 dark:border-rose-900/40">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <h3 className="font-display font-black text-base text-stone-900 dark:text-white">
                Report this Community Post?
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                Help keep SultiAI safe and supportive for all language learners.
              </p>
            </div>

            {reportSuccess ? (
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 rounded-xl text-xs font-bold border border-emerald-200 dark:border-emerald-800/40">
                ✓ Report submitted for review!
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => setReportModalPostId(null)}
                  className="py-2.5 px-3 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  onClick={() => void handleConfirmReport()}
                  disabled={isSubmitting}
                  className="py-2.5 px-3 bg-rose-600 hover:bg-rose-500 text-white rounded-xl text-xs font-bold btn-3d-rose disabled:opacity-50"
                >
                  {isSubmitting ? 'Sending…' : 'Confirm Report'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
