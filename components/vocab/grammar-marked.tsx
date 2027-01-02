import { grammarSegments } from "@/lib/grammar-marks";

// A grammar example's marked parts, drawn like the pattern chart's boxes:
// what the pattern says ("I am", 私) in a solid green box, the word it
// wraps around ("hungry") in a dashed one. See grammarSegments. On the
// learn card's examples, and the quiz and review's fill-in-the-blank card.
export const GrammarMarked = ({ text, highlight }: { text: string; highlight: string | null }) =>
  grammarSegments(text, highlight).map((segment, index) =>
    segment.kind === "key" ? (
      <strong
        key={index}
        className="rounded-md border-[1.5px] border-matcha/80 bg-matcha-soft px-1.5 font-bold text-sumi box-decoration-clone dark:border-matcha/40 dark:bg-matcha-soft/60"
      >
        {segment.text}
      </strong>
    ) : segment.kind === "slot" ? (
      <span
        key={index}
        className="rounded-md border-[1.5px] border-dashed border-sumi/30 bg-washi/60 px-1.5 box-decoration-clone dark:bg-transparent"
      >
        {segment.text}
      </span>
    ) : (
      segment.text
    ),
  );

