import type { TFunction } from "@/lib/i18n/translate";
import { LearnStory } from "@/components/landing/story/learn-story";
import { QuizStory } from "@/components/landing/story/quiz-story";
import { ReviewStory } from "@/components/landing/story/review-story";
import { ChatStory } from "@/components/landing/story/chat-story";

// The landing page's four steps — learn, quiz, review, daily chat — each a
// scroll-driven scene (see ScrollStory). Translated here on the server and
// handed down as plain strings, since the scenes run in the browser.
export function Story({ t }: { t: TFunction }) {
  return (
    <>
      <LearnStory
        copy={{
          step: 1,
          eyebrow: t("home.story.learn_eyebrow", "Learn"),
          heading: t("home.story.learn_heading", "Three new words at a time."),
          body: t(
            "home.story.learn_body",
            "Each with a picture, audio and real examples, explained in Japanese.",
          ),
        }}
        labels={{
          vocabulary: t("home.mock.vocabulary", "Vocabulary"),
          listen: t("home.mock.listen", "Listen"),
          example: t("home.mock.example", "Example"),
          gotIt: t("home.story.got_it", "Got it"),
        }}
      />

      <QuizStory
        copy={{
          step: 2,
          eyebrow: t("home.story.quiz_eyebrow", "Quiz"),
          heading: t("home.story.quiz_heading", "Test yourself straight away."),
          body: t(
            "home.story.quiz_body",
            "Pick it, then type it. Get it right and the XP rolls in.",
          ),
        }}
        labels={{
          quiz: t("home.story.quiz_eyebrow", "Quiz"),
          typeYourAnswer: t(
            "test_session.type_answer_placeholder",
            "Type your answer",
          ),
          check: t("test_session.check", "Check"),
          whatDoesThisMean: t(
            "home.story.what_does_this_mean",
            "What does this mean?",
          ),
          fillBlank: t("home.mock.fill_blank", "Fill in the blank"),
          greatJob: t("home.mock.great_job", "Great job! You got it."),
        }}
      />

      <ReviewStory
        copy={{
          step: 3,
          eyebrow: t("home.story.review_eyebrow", "Review"),
          heading: t(
            "home.story.review_heading",
            "Review at just the right moment.",
          ),
          body: t(
            "home.story.review_body",
            "A few quick questions a day bring back the words you've learnt, just before you'd forget them. Every right answer helps a word grow, from seed to Master Oak.",
          ),
        }}
        labels={{
          review: t("review_session.review", "Review"),
          progress: t(
            "review_session.word_progress",
            "Word {{current}} of {{total}}",
            {
              total: 3,
            },
          ),
          question: t(
            "test_session.find_the_right_word",
            "Can you find the right word?",
          ),
          great: t("test_session.great_job", "Great job! You got it."),
          backIn: t("home.story.review_back_in", "Back in {{wait}}"),
          complete: t("home.story.review_complete", "Review complete!"),
          completeBody: t(
            "home.story.review_complete_body",
            "Three words a little stronger. They'll be back when it's time.",
          ),
          // The real stages and waits — STAGES in lib/srs.ts.
          cards: [
            {
              from: {
                name: t("home.review.stage_basic", "Seed 1"),
                level: "seed",
              },
              to: { name: t("home.review.stage_1", "Seed 2"), level: "seed" },
              wait: t("home.review.wait_4h", "4 hours"),
            },
            {
              from: { name: t("home.review.stage_2", "Seed 3"), level: "seed" },
              to: {
                name: t("home.review.stage_3", "Sapling 1"),
                level: "sapling",
              },
              wait: t("home.review.wait_3d", "3 days"),
            },
            {
              from: {
                name: t("home.review.stage_4", "Sapling 2"),
                level: "sapling",
              },
              to: { name: t("home.review.stage_5", "Oak Tree"), level: "oak" },
              wait: t("home.review.wait_2w", "2 weeks"),
            },
          ],
        }}
      />

      <ChatStory
        copy={{
          step: 4,
          eyebrow: t("home.story.chat_eyebrow", "Daily chat"),
          heading: t("home.story.chat_heading", "Meet Charles Duck."),
          body: t(
            "home.story.chat_body",
            "Your friendly chat buddy. He chats about everyday things and helps you use your new words for real.",
          ),
        }}
        labels={{
          hello: t("home.story.charles_hello", "Hi! I'm Charles 👋"),
          topic: t("conversation.topic", "Today's topic: {{topic}}", {
            topic: t("home.story.chat_topic", "Weekends"),
          }),
          wrapUp: t("conversation.wrap_up", "Wrap up"),
          wordsToTry: t("conversation.words_today", "Words to try using"),
          great: t("conversation.verdict_great", "Nice!"),
          fix: t("conversation.verdict_fix", "Could be better"),
          wordUsed: t("conversation.word_used", "+1 word"),
          wordsUsed: t("conversation.words_used", "+{{n}} words", { n: 2 }),
          moreNatural: t("conversation.more_natural", "More natural"),
          reportLabel: t("conversation.report_label", "Today's chat"),
          reportTitle: t("conversation.report_title", "Nice chatting!"),
          scores: [
            { label: t("conversation.score_grammar", "Grammar"), score: 8.5 },
            {
              label: t("conversation.score_naturalness", "Sounding natural"),
              score: 8,
            },
            {
              label: t("conversation.score_relevance", "Answering Charles"),
              score: 9.5,
            },
            {
              label: t("conversation.score_complexity", "Saying more"),
              score: 7.5,
            },
          ],
        }}
      />
    </>
  );
}
