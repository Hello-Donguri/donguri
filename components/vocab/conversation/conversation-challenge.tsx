"use client";

import {
  type CSSProperties,
  FormEvent,
  ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Check, ChevronDown, Flag, Languages, LifeBuoy, MessageCircle, Send, Sparkles, Trash2, X } from "lucide-react";
import {
  deleteSavedSentence,
  finishConversation,
  forgetLearnerFact,
  getConversationHelp,
  sendConversationMessage,
  startConversation,
} from "@/lib/actions/conversation";
import {
  HELP_STEPS,
  CONVERSATION_LENGTH,
  MIN_TURNS_TO_FINISH,
  targetStatuses,
  type ConversationHelp,
  type ConversationPlan,
  type ConversationTurn,
  type ConversationView,
  type LearnerFactView,
  type SavedSentenceView,
} from "@/lib/conversation-types";
import { Button } from "@/components/ui/button";
import { BilingualText } from "@/components/vocab/bilingual-text";
import { GlossedJyutping, GlossedText } from "@/components/vocab/glossed-text";
import { JyutpingInput } from "@/components/vocab/jyutping";
import { useLocale, useTranslations } from "@/components/i18n/locale-provider";
import { useStudyTime } from "@/lib/study-time";
import { cn } from "@/lib/utils";
import {
  CharlesAvatar,
  SaveSentenceButton,
  TargetLessonButton,
  useReasonLabel,
  useScoreLabels,
} from "@/components/vocab/conversation/conversation-parts";
import { ConversationReportCard } from "@/components/vocab/conversation/conversation-report";
import { StreakCelebration } from "@/components/vocab/streak-celebration";
import { Text } from "@/components/ui/text";
import { setAudioSession } from "@/lib/audio-session";
import { soundEffectsOn } from "@/lib/sound-preference";
import { HUES, hueVars } from "@/components/ui/hue";

// A sticker card's rim and hard shadow, in its hue (set with hueVars).
const STICKER_CARD = "rounded-4xl border-2 border-(--sticker-line) bg-raised shadow-[3px_4px_0_0_var(--sticker-line)]";

// The daily challenge's conversation (version 2, on trial): one longer
// chat a day with Charles around a topic and a few learnt words to work in
// when they fit. Each message gets a light check (tap for the detail), help
// comes a step at a time, and the learner wraps up when they're ready —
// then gets a report card. The server keeps the chat, so leaving and coming
// back picks it up where it was.

const QUACK_LEAD_MS = 500;
// After Charles's goodbye, long enough to read it before the report opens.
const GOODBYE_READ_MS = 3500;

export function ConversationChallenge({
  courseSlug,
  heading,
  initial,
  preview,
  facts: initialFacts,
  saved: initialSaved,
  unlimited,
}: {
  courseSlug: string;
  heading: ReactNode;
  initial: ConversationView | null;
  preview: ConversationPlan | null;
  facts: LearnerFactView[];
  saved: SavedSentenceView[];
  // Admins: no daily limit, so they can start another once one's done.
  unlimited: boolean;
}) {
  const t = useTranslations();
  const [conversation, setConversation] = useState(initial);
  const [facts, setFacts] = useState(initialFacts);
  const [saved, setSaved] = useState(initialSaved);
  const [error, setError] = useState<string | null>(null);
  const [starting, startStarting] = useTransition();

  useStudyTime("challenge", courseSlug);

  function start(again = false) {
    setError(null);
    startStarting(async () => {
      const result = await startConversation(courseSlug, again).catch(() => null);
      if (!result?.ok) {
        setError(t("conversation.start_failed", "Couldn't start the chat. Please try again."));
        return;
      }
      setConversation(result.conversation);
    });
  }

  const memory = (
    <MemoryCard
      courseSlug={courseSlug}
      facts={facts}
      onForget={(id) => setFacts((current) => (id ? current.filter((fact) => fact.id !== id) : []))}
    />
  );
  const savedCard = (
    <SavedSentencesCard
      courseSlug={courseSlug}
      saved={saved}
      onDelete={(id) => setSaved((current) => current.filter((sentence) => sentence.id !== id))}
    />
  );
  const addSaved = (sentence: SavedSentenceView) =>
    setSaved((current) => (current.some((s) => s.id === sentence.id) ? current : [sentence, ...current]));

  if (!conversation) {
    const plan = preview;
    return (
      <div className="flex flex-col gap-6">
        {heading}
        {plan ? (
          // The start card as a modal over a still picture of the chat it
          // opens — so it's clear what's about to happen.
          <div className="grid">
            <ChatBackdrop courseSlug={courseSlug} plan={plan} />
            <div
              role="dialog"
              aria-labelledby="conversation-start-title"
              className="z-10 flex items-start justify-center rounded-4xl bg-sumi/25 p-3 [grid-area:1/1] sm:p-8 lg:items-center dark:bg-black/50"
            >
              <StartCard
                courseSlug={courseSlug}
                plan={plan}
                factCount={facts.length}
                starting={starting}
                onStart={() => start()}
              />
            </div>
          </div>
        ) : (
          <div
            style={hueVars(HUES.tangerine)}
            className={cn(STICKER_CARD, "flex flex-col items-center gap-4 px-6 py-16 text-center")}
          >
            <Text variant="small" className="max-w-sm">
              {t("daily_challenge.nothing_learnt", "Learn some words first to unlock the daily challenge.")}
            </Text>
            <Button href={`/dashboard/courses/${courseSlug}/learn`}>
              {t("daily_challenge.start_learning", "Start learning")}
            </Button>
          </div>
        )}
        {error && <Text variant="small" tone="danger" role="alert">{error}</Text>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {heading}
      {/* The streak going up today, if the chat was the first thing done. */}
      {conversation.status === "finished" && conversation.report && <StreakCelebration courseSlug={courseSlug} />}
      {conversation.status === "finished" && conversation.report && (
        <ConversationReportCard
          courseSlug={courseSlug}
          plan={conversation.plan}
          report={conversation.report}
          onSaved={addSaved}
          again={
            unlimited ? (
              <Button variant="outline" size="sm" onClick={() => start(true)} disabled={starting}>
                {starting
                  ? t("conversation.starting", "Starting…")
                  : t("conversation.start_another", "Start another conversation (admin)")}
              </Button>
            ) : null
          }
        />
      )}
      <ConversationChat
        key={conversation.id}
        courseSlug={courseSlug}
        conversation={conversation}
        onChange={setConversation}
        onSaved={addSaved}
        aside={
          <>
            {memory}
            {savedCard}
          </>
        }
      />
      {error && <Text variant="small" tone="danger" role="alert">{error}</Text>}
    </div>
  );
}

// ---------------------------------------------------------------------------

function StartCard({
  courseSlug,
  plan,
  factCount,
  starting,
  onStart,
}: {
  courseSlug: string;
  plan: ConversationPlan;
  factCount: number;
  starting: boolean;
  onStart: () => void;
}) {
  const t = useTranslations();
  const reasonLabel = useReasonLabel();
  const scoreLabel = useScoreLabels();

  return (
    <section
      style={hueVars(HUES.tangerine)}
      className={cn(
        STICKER_CARD,
        "flex w-full max-w-3xl flex-col gap-6 p-5 shadow-[4px_6px_0_0_var(--sticker-line)] sm:p-8",
      )}
    >
      {/* Charles in a tilted sticker frame, today's topic as a chip. */}
      <div className="flex flex-col items-start gap-4 sm:flex-row">
        <span className="shrink-0 -rotate-3 rounded-full border-2 border-(--sticker-ink) bg-(--sticker-wash) p-1 shadow-[2px_3px_0_0_var(--sticker-ink)]">
          <CharlesAvatar className="h-16 w-16 shadow-none ring-0 sm:h-20 sm:w-20" />
        </span>
        <div className="flex min-w-0 flex-col items-start gap-2">
          <span
            style={hueVars(HUES.raspberry)}
            className="sticker -rotate-2 rounded-full px-3.5 py-0.5 font-nunito text-xs font-black tracking-[0.12em] uppercase"
          >
            {plan.topic
              ? t("conversation.topic", "Today's topic: {{topic}}", { topic: plan.topic })
              : t("conversation.topic_mixed", "Today: a bit of everything")}
          </span>
          <Text variant="h1" as="h2" id="conversation-start-title" className="font-nunito font-black">
            {t("conversation.start_title", "Charles wants to catch up")}
          </Text>
          <Text variant="body" tone="muted">
            {t(
              "conversation.start_body",
              "A quick five-message chat, like texting a friend. Try to use these words when they fit — they don't all have to come up.",
            )}
          </Text>
        </div>
      </div>

      <HowItWorks />

      <div>
        <Text variant="title" as="h3" className="font-nunito font-black">
          {t("conversation.words_today", "Words to try using")}
        </Text>
        {/* Each word a card in its own hue: vocab blue, grammar lavender,
            as on their lessons. */}
        <ul className="mt-3 grid gap-3 sm:grid-cols-2">
          {plan.targets.map((target, index) => (
            <li
              key={target.wordId}
              style={hueVars(target.kind === "grammar" ? HUES.lavender : HUES.oceanBlue)}
              className={cn(
                "flex items-center gap-3 rounded-3xl border-2 border-(--sticker-line) bg-(--sticker-wash) px-4 py-3 shadow-[2px_3px_0_0_var(--sticker-line)]",
                index % 2 === 0 ? "sm:-rotate-[0.6deg]" : "sm:rotate-[0.6deg]",
              )}
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-nunito text-lg font-black text-sumi">
                  {target.term}
                  {target.romanization && (
                    <span className="ml-1.5 text-xs font-normal text-sumi-soft">{target.romanization}</span>
                  )}
                </span>
                <span className="truncate text-sm text-sumi-soft">{target.translation}</span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {target.kind === "grammar" && (
                    <span className="sticker rounded-full px-2.5 py-px font-nunito text-[10px] font-black tracking-[0.12em] uppercase">
                      {t("conversation.grammar", "Grammar")}
                    </span>
                  )}
                  <span className="rounded-full border-2 border-(--sticker-line) bg-raised px-2.5 py-px font-nunito text-[10px] font-extrabold tracking-[0.12em] text-(--sticker-ink) uppercase dark:text-(--sticker)">
                    {reasonLabel(target.reason)}
                  </span>
                </span>
              </span>
              <TargetLessonButton courseSlug={courseSlug} target={target} />
            </li>
          ))}
        </ul>
      </div>

      {(plan.focus || factCount > 0) && (
        <ul className="flex flex-col gap-2 text-sm font-semibold text-sumi">
          {plan.focus && (
            <li className="flex items-center gap-2.5">
              <span
                style={hueVars(HUES.goldenOchre)}
                className="sticker flex h-7 w-7 shrink-0 -rotate-6 items-center justify-center rounded-lg"
              >
                <Sparkles aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              </span>
              {t("conversation.focus_today", "Today's focus: {{focus}}", { focus: scoreLabel(plan.focus).toLowerCase() })}
            </li>
          )}
          {factCount > 0 && (
            <li className="flex items-center gap-2.5">
              <span
                style={hueVars(HUES.oceanBlue)}
                className="sticker flex h-7 w-7 shrink-0 rotate-6 items-center justify-center rounded-lg"
              >
                <MessageCircle aria-hidden className="h-4 w-4" strokeWidth={2.5} />
              </span>
              {t("conversation.remembers_count", "Charles remembers {{n}} things from your earlier chats", { n: factCount })}
            </li>
          )}
        </ul>
      )}

      <div>
        <Button size="lg" onClick={onStart} disabled={starting}>
          {starting ? t("conversation.starting", "Starting…") : t("conversation.start", "Start chatting")}
        </Button>
      </div>
    </section>
  );
}

// What a chat with Charles is like, in four steps, on the start card.
function HowItWorks() {
  const t = useTranslations();
  const steps = [
    {
      hue: HUES.tangerine,
      Icon: MessageCircle,
      title: t("conversation.how_chat_title", "Charles texts first"),
      body: t(
        "conversation.how_chat_body",
        "Reply in your own words, like texting a friend. Short answers are fine — it's a conversation, not a test.",
      ),
    },
    {
      hue: HUES.jadeGreen,
      Icon: Check,
      title: t("conversation.how_check_title", "A quick check on each message"),
      body: t(
        "conversation.how_check_body",
        "See what worked, and a more natural way to say it. Save any sentence you like for later.",
      ),
    },
    {
      hue: HUES.goldenOchre,
      Icon: LifeBuoy,
      title: t("conversation.how_help_title", "Stuck? Ask for help"),
      body: t(
        "conversation.how_help_body",
        "Help comes a step at a time — an idea, the start of a sentence, then replies to pick from.",
      ),
    },
    {
      hue: HUES.lavender,
      Icon: Sparkles,
      title: t("conversation.how_report_title", "Your report card"),
      body: t(
        "conversation.how_report_body",
        "After {{max}} messages (or wrap up any time after {{min}}), see how you did and what to work on.",
        { max: CONVERSATION_LENGTH, min: MIN_TURNS_TO_FINISH },
      ),
    },
  ];

  return (
    <div>
      <Text variant="title" as="h3" className="font-nunito font-black">
        {t("conversation.how_title", "How it works")}
      </Text>
      <ol className="mt-3 grid gap-3 sm:grid-cols-2">
        {steps.map(({ hue, Icon, title, body }, index) => (
          <li key={title} style={hueVars(hue)} className="flex items-start gap-3 rounded-3xl bg-(--sticker-wash) p-3.5">
            <span
              className={cn(
                "sticker flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                index % 2 === 0 ? "-rotate-6" : "rotate-6",
              )}
            >
              <Icon aria-hidden className="h-4.5 w-4.5" strokeWidth={2.5} />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-nunito text-sm font-black text-sumi">
                <span className="text-(--sticker-ink) dark:text-(--sticker)">{index + 1}.</span> {title}
              </span>
              <span className="text-sm leading-snug text-sumi-soft">{body}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// A still, unusable picture of the chat — its window, with Charles's first
// message on its way, and today's words beside it — for the start card to
// sit over. Hidden from screen readers and out of the tab order.
function ChatBackdrop({ courseSlug, plan }: { courseSlug: string; plan: ConversationPlan }) {
  const t = useTranslations();
  return (
    <div
      aria-hidden
      inert
      className="pointer-events-none grid gap-6 select-none [grid-area:1/1] lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]"
    >
      {/* At least the chat's usual height, and as tall as the card over it. */}
      <section
        style={hueVars(HUES.tangerine)}
        className="flex min-h-144 flex-col overflow-hidden rounded-4xl border-2 border-(--sticker-line) bg-raised shadow-[3px_4px_0_0_var(--sticker-line)] lg:min-h-168"
      >
        <header className="flex items-center gap-3 border-b-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-4 py-3">
          <CharlesAvatar className="h-11 w-11" />
          <div className="flex min-w-0 flex-1 flex-col">
            <Text variant="body" translate="no" className="font-nunito font-black leading-tight">
              Charles Duck
            </Text>
            <Text variant="caption">{plan.topic ?? t("daily_challenge.online", "Online now")}</Text>
          </div>
        </header>
        <div className="flex flex-1 flex-col gap-3 bg-washi-soft px-4 py-4">
          <div className="flex items-end gap-2">
            <CharlesAvatar />
            <span className="flex items-center gap-1 rounded-[1.25rem] rounded-bl-md bg-washi px-4 py-3.5 ring-1 ring-card-border">
              {[0, 1, 2].map((dot) => (
                <span key={dot} className="h-2 w-2 rounded-full bg-sumi-soft/60" />
              ))}
            </span>
          </div>
        </div>
        <div className="flex items-end gap-2 border-t border-card-border bg-washi px-3 py-3">
          <span className="flex h-11 min-w-0 flex-1 items-center rounded-full border border-card-border bg-washi-soft px-4 text-sumi-soft/70">
            {t("chat.type_a_message", "Type a message")}
          </span>
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-soft text-sumi-soft">
            <Send className="h-5 w-5" />
          </span>
        </div>
      </section>
      <aside className="hidden flex-col gap-6 self-start lg:flex">
        <TargetsCard courseSlug={courseSlug} plan={plan} statuses={targetStatuses(plan, [])} />
      </aside>
    </div>
  );
}

// ---------------------------------------------------------------------------

function ConversationChat({
  courseSlug,
  conversation,
  onChange,
  onSaved,
  aside,
}: {
  courseSlug: string;
  conversation: ConversationView;
  onChange: (conversation: ConversationView) => void;
  onSaved: (sentence: SavedSentenceView) => void;
  aside: ReactNode;
}) {
  const t = useTranslations();
  const locale = useLocale();
  const { plan } = conversation;
  const [turns, setTurns] = useState<ConversationTurn[]>(conversation.turns);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [translated, setTranslated] = useState<Set<number>>(() => new Set());
  const [help, setHelp] = useState<ConversationHelp | null>(null);
  const [helpError, setHelpError] = useState(false);
  const [replying, startReply] = useTransition();
  const [finishing, startFinish] = useTransition();
  const [helping, startHelp] = useTransition();
  const scrollRef = useRef<HTMLDivElement>(null);
  // Wide screens show Charles's feedback in a rail outside the chat, each
  // bubble kept level with its message as the chat scrolls (see
  // FeedbackRail). These are the messages' rows and the rail's bubbles.
  const rowRefs = useRef(new Map<number, HTMLElement>());
  const railRefs = useRef(new Map<number, HTMLElement>());
  const [rail, setRail] = useState<RailLayout>({ top: 0, height: 0, scrollTop: 0, anchors: {}, heights: {} });
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const quackRef = useRef<HTMLAudioElement | null>(null);

  const finished = conversation.status === "finished";
  const statuses = targetStatuses(plan, turns);
  const userTurns = turns.filter((turn) => turn.role === "user" && turn.check).length;
  const canFinish = !finished && userTurns >= MIN_TURNS_TO_FINISH;
  // All five messages sent: Charles has said goodbye, and the report is next.
  const reachedEnd = userTurns >= CONVERSATION_LENGTH;
  const busy = replying || finishing;

  useEffect(() => {
    // Over the learner's own music, not instead of it.
    setAudioSession("ambient");
    const audio = new Audio("/audio/quack.mp3");
    audio.preload = "auto";
    audio.volume = 0.6;
    quackRef.current = audio;
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [turns.length, replying]);

  // Reads where everything is: the chat's scroll position and visible
  // area, each checked message's row and each rail bubble's height.
  const measureRail = useCallback(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    const anchors: Record<number, number> = {};
    rowRefs.current.forEach((element, index) => {
      anchors[index] = element.offsetTop;
    });
    const heights: Record<number, number> = {};
    railRefs.current.forEach((element, index) => {
      heights[index] = element.offsetHeight;
    });
    setRail({ top: scroller.offsetTop, height: scroller.clientHeight, scrollTop: scroller.scrollTop, anchors, heights });
  }, []);

  useEffect(() => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measureRail);
    };
    const observer = new ResizeObserver(schedule);
    observer.observe(scroller);
    for (const child of Array.from(scroller.children)) observer.observe(child);
    railRefs.current.forEach((element) => observer.observe(element));
    scroller.addEventListener("scroll", schedule, { passive: true });
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scroller.removeEventListener("scroll", schedule);
    };
  }, [measureRail, turns, translated]);

  const timeFormat = new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit" });

  function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || busy || finished) return;
    const helpSteps = help?.step ?? 0;
    const pending: ConversationTurn = { role: "user", text: message, at: new Date().toISOString(), help: helpSteps };
    setTurns((current) => [...current, pending]);
    setDraft("");
    setError(null);
    setHelp(null);

    startReply(async () => {
      const result = await sendConversationMessage(courseSlug, message, helpSteps).catch(() => null);
      if (!result?.ok) {
        setTurns((current) => current.filter((turn) => turn !== pending));
        setDraft(message);
        setError(
          result?.reason === "too_long"
            ? t("conversation.too_long", "That's the end of today's chat — see how you did.")
            : (result?.error ?? t("daily_challenge.error", "Something went wrong. Please try again.")),
        );
        return;
      }
      if (soundEffectsOn()) {
        setAudioSession("ambient");
        quackRef.current?.play().catch(() => {});
      }
      await new Promise((resolve) => setTimeout(resolve, QUACK_LEAD_MS));
      setTurns((current) => [...current.filter((turn) => turn !== pending), ...result.turns]);
      // The last message: let them read Charles's goodbye, then the report.
      if (userTurns + 1 >= CONVERSATION_LENGTH) {
        setTimeout(finish, GOODBYE_READ_MS);
        return;
      }
      inputRef.current?.focus({ preventScroll: true });
    });
  }

  function askHelp() {
    const step = Math.min((help?.step ?? 0) + 1, HELP_STEPS);
    setHelpError(false);
    startHelp(async () => {
      const result = await getConversationHelp(courseSlug, step, draft).catch(() => null);
      if (!result?.ok) {
        setHelpError(true);
        return;
      }
      setHelp(result.help);
    });
  }

  function finish() {
    setError(null);
    startFinish(async () => {
      const result = await finishConversation(courseSlug).catch(() => null);
      if (!result?.ok) {
        setError(
          result?.reason === "too_short"
            ? t("conversation.too_short", "Chat a little more first — send at least {{n}} messages.", { n: MIN_TURNS_TO_FINISH })
            : (result?.error ?? t("conversation.finish_failed", "Couldn't wrap up just now. Please try again.")),
        );
        return;
      }
      setTurns(result.conversation.turns);
      onChange(result.conversation);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start xl:grid-cols-[26rem_minmax(0,1fr)_18rem]">
      <section
        style={hueVars(HUES.tangerine)}
        className="relative flex h-144 flex-col overflow-hidden rounded-4xl border-2 border-(--sticker-line) bg-raised shadow-[3px_4px_0_0_var(--sticker-line)] lg:h-168"
      >
        <header className="flex items-center gap-3 border-b-2 border-dashed border-(--sticker-line) bg-(--sticker-wash) px-4 py-3">
          <CharlesAvatar className="h-11 w-11" />
          <div className="flex min-w-0 flex-1 flex-col">
            <Text variant="body" translate="no" className="font-nunito font-black leading-tight">
              Charles Duck
            </Text>
            <Text variant="caption" className={cn(replying ? "text-ai" : "text-sumi-soft")}>
              {replying ? t("daily_challenge.typing", "Typing…") : plan.topic ?? t("daily_challenge.online", "Online now")}
            </Text>
          </div>
          {!finished && (
            <span
              className="flex items-center gap-1"
              title={t("conversation.message_progress", "Message {{n}} of {{max}}", {
                n: Math.min(userTurns + 1, CONVERSATION_LENGTH),
                max: CONVERSATION_LENGTH,
              })}
            >
              <span className="sr-only">
                {t("conversation.message_progress", "Message {{n}} of {{max}}", {
                  n: Math.min(userTurns + 1, CONVERSATION_LENGTH),
                  max: CONVERSATION_LENGTH,
                })}
              </span>
              {Array.from({ length: CONVERSATION_LENGTH }, (_, i) => (
                <span
                  key={i}
                  aria-hidden
                  className={cn(
                    "h-2 w-2 rounded-full transition-colors",
                    i < userTurns ? "bg-matcha" : i === userTurns && !reachedEnd ? "bg-matcha/30 ring-2 ring-matcha/50" : "bg-neutral-soft",
                  )}
                />
              ))}
            </span>
          )}
          {!finished && !reachedEnd && (
            <Button
              size="sm"
              onClick={finish}
              disabled={!canFinish || busy}
              title={canFinish ? undefined : t("conversation.wrap_up_hint", "Send a couple of messages first")}
            >
              <Flag aria-hidden className="h-4 w-4" />
              {finishing ? t("conversation.wrapping_up", "Wrapping up…") : t("conversation.wrap_up", "Wrap up")}
            </Button>
          )}
        </header>

        <MotionConfig reducedMotion="user">
          <div ref={scrollRef} className="relative flex flex-1 flex-col gap-3 overflow-y-auto bg-washi-soft px-3 py-4 sm:px-4" aria-live="polite">
            {turns.map((turn, index) => {
              const isUser = turn.role === "user";
              const showTranslation = translated.has(index);
              return (
                <motion.div
                  key={`${turn.at}-${index}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  ref={(element: HTMLDivElement | null) => {
                    if (element && isUser && turn.check) rowRefs.current.set(index, element);
                    else rowRefs.current.delete(index);
                  }}
                  // Charles's feedback sits under the message, or in the
                  // rail outside the chat on wide screens.
                  className="flex flex-col gap-2"
                >
                  <div className={cn("flex items-end gap-2", isUser && "justify-end")}>
                  {!isUser && <CharlesAvatar />}
                  <div className={cn("flex max-w-[80%] flex-col gap-1", isUser ? "items-end" : "items-start")}>
                    <Text variant="micro"
                      className={cn("rounded-[1.25rem] px-4 py-2.5 text-[0.95rem] leading-snug shadow-sm", isUser
                          ? "rounded-br-md whitespace-pre-line bg-ai text-washi"
                          : "rounded-bl-md bg-washi text-sumi ring-1 ring-card-border")}
                    >
                      {isUser ? turn.text : <GlossedText text={turn.text} glosses={turn.glosses} />}
                      {!isUser && turn.romanization && (
                        <span className="mt-1 block text-xs">
                          <GlossedJyutping romanization={turn.romanization} glosses={turn.glosses} />
                        </span>
                      )}
                      {showTranslation && turn.translation && (
                        <span className="mt-1.5 block border-t border-card-border pt-1.5 text-sm text-sumi-soft">
                          {turn.translation}
                        </span>
                      )}
                    </Text>
                    <div className={cn("flex items-center gap-2 px-1.5 text-[11px] text-sumi-soft", isUser && "flex-row-reverse")}>
                      <time dateTime={turn.at}>{timeFormat.format(new Date(turn.at))}</time>
                      {!isUser && turn.translation && (
                        <button
                          type="button"
                          onClick={() =>
                            setTranslated((current) => {
                              const next = new Set(current);
                              if (next.has(index)) next.delete(index);
                              else next.add(index);
                              return next;
                            })
                          }
                          aria-pressed={showTranslation}
                          className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-semibold text-ai-dark transition hover:bg-ai-soft"
                        >
                          <Languages aria-hidden className="h-3 w-3" />
                          {showTranslation
                            ? t("daily_challenge.hide_translation", "Hide translation")
                            : t("daily_challenge.show_translation", "Translate")}
                        </button>
                      )}
                      {isUser && (turn.help ?? 0) > 0 && (
                        <span>{t("conversation.with_help", "with help")}</span>
                      )}
                    </div>
                  </div>
                  </div>
                  {isUser && turn.check && (
                    <FeedbackBubble
                      className="xl:hidden"
                      placement="below"
                      courseSlug={courseSlug}
                      turn={turn}
                      onSaved={onSaved}
                      targetLanguage={plan.targetLanguage}
                    />
                  )}
                </motion.div>
              );
            })}

            <AnimatePresence>
              {finishing && reachedEnd && (
                <motion.p
                  key="report"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mx-auto mt-2 rounded-full bg-washi px-4 py-1.5 text-xs font-medium text-sumi-soft shadow-sm"
                >
                  {t("conversation.writing_report", "Charles is writing up how you did…")}
                </motion.p>
              )}
              {(replying || (finishing && !reachedEnd)) && (
                <motion.div
                  key="typing"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex items-end gap-2"
                >
                  <CharlesAvatar />
                  <Text variant="body" tone="inherit"
                    className="flex items-center gap-1 rounded-[1.25rem] rounded-bl-md bg-washi px-4 py-3.5 shadow-sm ring-1 ring-card-border"
                    aria-label={t("daily_challenge.typing", "Typing…")}
                  >
                    {[0, 150, 300].map((delay) => (
                      <span
                        key={delay}
                        className="h-2 w-2 animate-bounce rounded-full bg-sumi-soft/60"
                        style={{ animationDelay: `${delay}ms` }}
                      />
                    ))}
                  </Text>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </MotionConfig>

        {error && (
          <Text variant="small" tone="danger" role="alert" className="border-t border-shu/20 bg-shu/10 px-4 py-2">
            {error}
          </Text>
        )}

        {!finished && reachedEnd && (
          <div className="flex justify-center border-t border-card-border bg-washi px-3 py-3">
            <Button onClick={finish} disabled={finishing}>
              {finishing ? t("conversation.wrapping_up", "Wrapping up…") : t("conversation.see_report", "See how you did")}
            </Button>
          </div>
        )}
        {!finished && !reachedEnd && (
          <form onSubmit={send} className="flex items-end gap-2 border-t border-card-border bg-washi px-3 py-3">
            <label htmlFor="conversation-message" className="sr-only">
              {t("chat.your_message", "Your message")}
            </label>
            {plan.targetLanguage === "yue" ? (
              <div className="min-w-0 flex-1">
                <JyutpingInput
                  inputRef={(element) => {
                    inputRef.current = element;
                  }}
                  id="conversation-message"
                  name="message"
                  value={draft}
                  maxLength={500}
                  onChange={setDraft}
                  autoFocus={false}
                  showHint={false}
                  placement="above"
                  placeholder={t("daily_challenge.reply_cantonese_placeholder", "Reply in Chinese characters or Jyutping")}
                  disabled={busy}
                  className="h-11 w-full rounded-full border border-card-border bg-washi-soft px-4 text-sumi outline-none transition placeholder:text-sumi-soft/70 focus:border-ai/50 focus:bg-washi focus:ring-4 focus:ring-ai/10 disabled:opacity-60"
                />
              </div>
            ) : (
              <textarea
                ref={(element) => {
                  inputRef.current = element;
                }}
                id="conversation-message"
                name="message"
                rows={1}
                value={draft}
                maxLength={500}
                autoComplete="off"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                    event.preventDefault();
                    event.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder={t("chat.type_a_message", "Type a message")}
                disabled={busy}
                className="field-sizing-content max-h-32 min-h-11 min-w-0 flex-1 resize-none rounded-[1.375rem] border border-card-border bg-washi-soft px-4 py-2.5 leading-normal text-sumi outline-none transition placeholder:text-sumi-soft/70 focus:border-ai/50 focus:bg-washi focus:ring-4 focus:ring-ai/10 disabled:opacity-60"
              />
            )}
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-ai text-washi shadow-sm transition hover:bg-ai-dark active:scale-95 disabled:cursor-not-allowed disabled:bg-neutral-soft disabled:text-sumi-soft disabled:shadow-none"
            >
              <Send aria-hidden className="h-5 w-5" />
              <span className="sr-only">{t("chat.send", "Send")}</span>
            </button>
          </form>
        )}
      </section>

      <FeedbackRail
        layout={rail}
        onWheel={(deltaY) => scrollRef.current?.scrollBy({ top: deltaY })}
      >
        {turns.map((turn, index) =>
          turn.role === "user" && turn.check ? (
            <FeedbackBubble
              key={`${turn.at}-${index}`}
              ref={(element: HTMLElement | null) => {
                if (element) railRefs.current.set(index, element);
                else railRefs.current.delete(index);
              }}
              placement="beside"
              courseSlug={courseSlug}
              turn={turn}
              onSaved={onSaved}
              targetLanguage={plan.targetLanguage}
              style={railPosition(rail, index)}
            />
          ) : null,
        )}
      </FeedbackRail>

      <aside className="flex flex-col gap-6">
        <TargetsCard courseSlug={courseSlug} plan={plan} statuses={statuses} />
        {!finished && !reachedEnd && (
          <HelpCard
            help={help}
            helping={helping}
            failed={helpError}
            disabled={busy}
            onAsk={askHelp}
            onUse={(value) => {
              setDraft(value);
              inputRef.current?.focus({ preventScroll: true });
            }}
          />
        )}
        {aside}
      </aside>
    </div>
  );
}

// Charles's check on one of the learner's messages, always open: a speech
// bubble beside the message (under it when the chat is narrow) with the
// verdict, his note and a more natural version.
function FeedbackBubble({
  ref,
  placement,
  className,
  style,
  courseSlug,
  turn,
  onSaved,
  targetLanguage,
}: {
  ref?: Ref<HTMLElement>;
  // "below" the message inside the chat, or "beside" it in the rail.
  placement: "below" | "beside";
  className?: string;
  style?: CSSProperties;
  courseSlug: string;
  turn: ConversationTurn;
  onSaved: (sentence: SavedSentenceView) => void;
  targetLanguage: string;
}) {
  const t = useTranslations();
  const check = turn.check!;
  const label =
    check.verdict === "great"
      ? t("conversation.verdict_great", "Nice!")
      : check.verdict === "good"
        ? t("conversation.verdict_good", "Good")
        : t("conversation.verdict_fix", "Could be better");
  // The bubble and its tail share a border colour.
  const tone =
    check.verdict === "great" ? "border-matcha/40" : check.verdict === "good" ? "border-card-border" : "border-kin/60";

  return (
    <motion.aside
      ref={ref}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.25, ease: "easeOut", delay: 0.1 }}
      aria-label={t("conversation.feedback", "Feedback")}
      style={style}
      className={cn(
        "rounded-2xl border bg-washi p-3 text-left text-sm shadow-sm",
        placement === "below" ? "relative ml-auto w-full max-w-80" : "absolute inset-x-0 ml-2",
        tone,
        className,
      )}
    >
      {/* The tail: up towards the message when under it, left towards the
          chat when beside it. */}
      <span
        aria-hidden
        className={cn(
          "absolute h-3 w-3 rotate-45 bg-washi",
          placement === "below" ? "-top-1.5 right-6 border-l border-t" : "top-4 -left-1.5 border-b border-l",
          tone,
        )}
      />
      <Text variant="caption"
        className={cn("flex items-center gap-1.5 font-semibold", check.verdict === "great" ? "text-matcha-dark" : check.verdict === "good" ? "text-sumi" : "text-acorn")}
      >
        {check.verdict === "great" ? <Check aria-hidden className="h-3.5 w-3.5" /> : <Sparkles aria-hidden className="h-3.5 w-3.5" />}
        {label}
        {check.uses.length > 0 && (
          <span className="ml-auto rounded-full bg-matcha px-1.5 text-[10px] font-semibold text-washi">
            {check.uses.length === 1
              ? t("conversation.word_used", "+1 word")
              : t("conversation.words_used", "+{{n}} words", { n: check.uses.length })}
          </span>
        )}
      </Text>
      {check.note && <BilingualText en={check.note} ja={check.noteJa} className="mt-1.5 text-sumi" />}
      {check.better && (
        <div className="mt-2 rounded-xl bg-matcha-soft px-3 py-2">
          <Text variant="eyebrow" tone="success" className="text-[11px]">
            {t("conversation.more_natural", "More natural")}
          </Text>
          <Text variant="body" lang={targetLanguage} className="font-medium">
            {check.better}
          </Text>
          {check.betterRomanization && <Text variant="caption">{check.betterRomanization}</Text>}
          {check.betterTranslation && <Text variant="caption">{check.betterTranslation}</Text>}
          <SaveSentenceButton
            className="mt-1 -ml-2"
            courseSlug={courseSlug}
            sentence={{
              text: check.better,
              romanization: check.betterRomanization,
              translation: check.betterTranslation,
              note: check.note,
            }}
            onSaved={onSaved}
          />
        </div>
      )}
      {check.verdict === "great" && (
        <SaveSentenceButton
          className="mt-1 -ml-2"
          courseSlug={courseSlug}
          sentence={{ text: turn.text, romanization: null, translation: null, note: null }}
          onSaved={onSaved}
        />
      )}
    </motion.aside>
  );
}

type RailLayout = {
  // The chat's scrolling area: where it starts below the chat's header,
  // its visible height and how far it's scrolled.
  top: number;
  height: number;
  scrollTop: number;
  // Each checked message's row, from the top of the chat's content.
  anchors: Record<number, number>;
  // Each rail bubble's height.
  heights: Record<number, number>;
};

const RAIL_GAP = 12;

// Where a rail bubble goes: level with its message, moved with the chat's
// scroll. Worked out from the lowest message in view upwards, so the latest
// feedback in view sits right beside its message and an older bubble that
// would overlap the one below it is pushed up instead. Only whole bubbles
// show: one whose message is below the chat's visible area, or that would
// be cut off at the top (it may rise as far as the top of the chat, beside
// its header), stays hidden until scrolling brings it back.
function railPosition(layout: RailLayout, index: number): CSSProperties {
  const indexes = Object.keys(layout.anchors)
    .map(Number)
    .sort((a, b) => b - a);
  let limit = Infinity;
  for (const current of indexes) {
    const belowView = layout.anchors[current] - layout.scrollTop > layout.height;
    const top = belowView
      ? layout.anchors[current]
      : Math.min(layout.anchors[current], limit - RAIL_GAP - (layout.heights[current] ?? 0));
    if (current === index) {
      const shown = top - layout.scrollTop;
      const hidden = belowView || shown < -layout.top;
      return hidden ? { top: shown, visibility: "hidden" } : { top: shown };
    }
    if (!belowView) limit = top;
  }
  // Not measured yet: out of sight until it is.
  return { visibility: "hidden" };
}

// Wide screens: a column beside the chat, the height of its scrolling
// area, showing Charles's feedback level with each message. Scrolling the
// wheel over it scrolls the chat (and not the page — hence a non-passive
// listener rather than onWheel).
function FeedbackRail({
  layout,
  onWheel,
  children,
}: {
  layout: RailLayout;
  onWheel: (deltaY: number) => void;
  children: ReactNode;
}) {
  const railRef = useRef<HTMLDivElement>(null);
  const onWheelRef = useRef(onWheel);
  useEffect(() => {
    onWheelRef.current = onWheel;
  });
  useEffect(() => {
    const element = railRef.current;
    if (!element) return;
    const handle = (event: WheelEvent) => {
      event.preventDefault();
      onWheelRef.current(event.deltaY);
    };
    element.addEventListener("wheel", handle, { passive: false });
    return () => element.removeEventListener("wheel", handle);
  }, []);

  return (
    <div
      ref={railRef}
      // Bubbles that don't fit are hidden whole (see railPosition), so
      // nothing's clipped; a tall bubble beside the latest message may run
      // on below the chat.
      className="relative hidden xl:block"
      style={{ marginTop: layout.top, height: layout.height }}
    >
      {children}
    </div>
  );
}

function TargetsCard({
  courseSlug,
  plan,
  statuses,
}: {
  courseSlug: string;
  plan: ConversationPlan;
  statuses: ReturnType<typeof targetStatuses>;
}) {
  const t = useTranslations();
  const used = statuses.filter((status) => status.used).length;

  return (
    <section style={hueVars(HUES.jadeGreen)} className={cn(STICKER_CARD, "p-5")}>
      <div className="flex items-center justify-between gap-3">
        <Text variant="h3" as="h2" className="font-nunito font-black">{t("conversation.todays_words", "Today's words")}</Text>
        <span className="sticker -rotate-2 rounded-full px-2.5 py-0.5 font-nunito text-xs font-black tabular-nums">
          {t("conversation.used_count", "{{used}} of {{total}} used", { used, total: plan.targets.length })}
        </span>
      </div>
      <Text variant="small" className="mt-1">
        {t("conversation.targets_hint", "Use them when they fit. They don't all have to come up.")}
      </Text>
      <ul className="mt-3 flex flex-col gap-2">
        {plan.targets.map((target, index) => {
          const status = statuses[index];
          return (
            <li
              key={target.wordId}
              className={cn(
                "flex items-center gap-3 rounded-2xl border px-3 py-2 transition-colors",
                status.used ? "border-2 border-(--sticker-line) bg-(--sticker-wash)" : "border-2 border-dashed border-card-border bg-raised",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  status.used ? "sticker" : "border-2 border-card-border",
                )}
                aria-hidden
              >
                {status.used && <Check className="h-3.5 w-3.5" />}
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold text-sumi">
                  {target.term}
                  {target.romanization && <span className="ml-1.5 text-xs font-normal text-sumi-soft">{target.romanization}</span>}
                </span>
                <span className="truncate text-xs text-sumi-soft">
                  {status.used && status.correct === false
                    ? t("conversation.used_check_note", "Used — check the note on that message")
                    : target.translation}
                </span>
              </span>
              <TargetLessonButton courseSlug={courseSlug} target={target} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// Help a step at a time: an idea, the start of a sentence, a few replies
// to pick from, then a whole example. Picking one puts it in the message
// box to change or send.
function HelpCard({
  help,
  helping,
  failed,
  disabled,
  onAsk,
  onUse,
}: {
  help: ConversationHelp | null;
  helping: boolean;
  failed: boolean;
  disabled: boolean;
  onAsk: () => void;
  onUse: (text: string) => void;
}) {
  const t = useTranslations();
  const step = help?.step ?? 0;
  const atTop = step >= HELP_STEPS;

  return (
    <section
      style={hueVars(HUES.goldenOchre)}
      className="rounded-4xl border-2 border-(--sticker-line) bg-(--sticker-wash) p-5 shadow-[3px_4px_0_0_var(--sticker-line)]"
    >
      <div className="flex items-center gap-3">
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
          <LifeBuoy aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <Text variant="title" as="h2" className="flex-1 font-nunito font-black">{t("conversation.stuck", "Stuck?")}</Text>
        <span className="flex gap-1" aria-label={t("conversation.help_step", "Help step {{n}} of {{max}}", { n: step, max: HELP_STEPS })}>
          {Array.from({ length: HELP_STEPS }, (_, i) => (
            <span key={i} className={cn("h-1.5 w-4 rounded-full", i < step ? "bg-(--sticker)" : "bg-sumi/10")} />
          ))}
        </span>
      </div>

      {help && (
        <div className="mt-3 flex flex-col gap-2">
          {help.text && <Text variant="small" tone="default">{help.text}</Text>}
          {help.options.map((option) => (
            <button
              key={option.text}
              type="button"
              onClick={() => onUse(option.text)}
              className="rounded-2xl border-2 border-(--sticker-line) bg-raised px-3 py-2 text-left transition hover:-translate-y-0.5 hover:border-(--sticker-line-strong)"
            >
              <span className="block font-medium text-sumi">{option.text}</span>
              {option.romanization && <span className="block text-xs text-sumi-soft">{option.romanization}</span>}
              {option.translation && <span className="block text-xs text-sumi-soft">{option.translation}</span>}
            </button>
          ))}
        </div>
      )}
      {failed && <Text variant="small" tone="danger" className="mt-2">{t("conversation.help_failed", "Couldn't get help just now.")}</Text>}

      {!atTop && (
        <button
          type="button"
          onClick={onAsk}
          disabled={helping || disabled}
          className="sticker mt-3 rounded-full px-4 py-2 font-nunito text-sm font-extrabold transition hover:-translate-y-0.5 disabled:opacity-60"
        >
          {helping
            ? t("conversation.help_loading", "Thinking…")
            : step === 0
              ? t("conversation.help_first", "Give me an idea")
              : step === 1
                ? t("conversation.help_starter", "Help me start")
                : step === 2
                  ? t("conversation.help_choices", "Show me some replies")
                  : t("conversation.help_example", "Show me an example")}
        </button>
      )}
      <Text variant="caption" className="mt-2">
        {t("conversation.help_note", "Each step of help takes a little off your XP.")}
      </Text>
    </section>
  );
}

function MemoryCard({
  courseSlug,
  facts,
  onForget,
}: {
  courseSlug: string;
  facts: LearnerFactView[];
  onForget: (id: string | null) => void;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  if (facts.length === 0) return null;

  const forget = (id: string | null) =>
    startTransition(async () => {
      const result = await forgetLearnerFact(courseSlug, id).catch(() => null);
      if (result?.ok) onForget(id);
    });

  return (
    <details style={hueVars(HUES.oceanBlue)} className={cn(STICKER_CARD, "group")}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="sticker flex h-8 w-8 shrink-0 -rotate-6 items-center justify-center rounded-lg">
          <MessageCircle aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <span className="flex-1 font-nunito text-sm font-extrabold text-sumi">
          {t("conversation.remembers", "What Charles remembers")} · {facts.length}
        </span>
        <ChevronDown aria-hidden className="h-4 w-4 text-sumi-soft transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t-2 border-dashed border-(--sticker-line) px-5 pb-5 pt-3">
        <Text variant="caption">
          {t("conversation.remembers_hint", "Small things from your chats, so he can ask how they went. Remove anything you'd rather he forgot.")}
        </Text>
        <ul className="mt-2 flex flex-col gap-1">
          {facts.map((fact) => (
            <li key={fact.id} className="flex items-center gap-2 text-sm text-sumi">
              <span className="flex-1">{fact.fact}</span>
              <button
                type="button"
                onClick={() => forget(fact.id)}
                disabled={pending}
                className="rounded-full p-1 text-sumi-soft transition hover:bg-sumi/5 hover:text-shu"
              >
                <X aria-hidden className="h-3.5 w-3.5" />
                <span className="sr-only">{t("conversation.forget", "Forget this")}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => forget(null)}
          disabled={pending}
          className="mt-3 text-xs font-semibold text-shu hover:underline"
        >
          {t("conversation.forget_all", "Forget everything")}
        </button>
      </div>
    </details>
  );
}

function SavedSentencesCard({
  courseSlug,
  saved,
  onDelete,
}: {
  courseSlug: string;
  saved: SavedSentenceView[];
  onDelete: (id: string) => void;
}) {
  const t = useTranslations();
  const [pending, startTransition] = useTransition();
  if (saved.length === 0) return null;

  return (
    <details style={hueVars(HUES.raspberry)} className={cn(STICKER_CARD, "group")}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 [&::-webkit-details-marker]:hidden">
        <span className="sticker flex h-8 w-8 shrink-0 rotate-6 items-center justify-center rounded-lg">
          <Sparkles aria-hidden className="h-4 w-4" strokeWidth={2.5} />
        </span>
        <span className="flex-1 font-nunito text-sm font-extrabold text-sumi">
          {t("conversation.saved_sentences", "Saved sentences")} · {saved.length}
        </span>
        <ChevronDown aria-hidden className="h-4 w-4 text-sumi-soft transition-transform group-open:rotate-180" />
      </summary>
      <ul className="flex flex-col divide-y-2 divide-dashed divide-(--sticker-line) border-t-2 border-dashed border-(--sticker-line) px-5">
        {saved.map((sentence) => (
          <li key={sentence.id} className="flex items-start gap-2 py-3">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-medium text-sumi">{sentence.text}</span>
              {sentence.romanization && <span className="text-xs text-sumi-soft">{sentence.romanization}</span>}
              {sentence.translation && <span className="text-xs text-sumi-soft">{sentence.translation}</span>}
            </span>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                startTransition(async () => {
                  await deleteSavedSentence(courseSlug, sentence.id).catch(() => null);
                  onDelete(sentence.id);
                })
              }
              className="rounded-full p-1 text-sumi-soft transition hover:bg-sumi/5 hover:text-shu"
            >
              <Trash2 aria-hidden className="h-3.5 w-3.5" />
              <span className="sr-only">{t("conversation.remove_saved", "Remove")}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}
