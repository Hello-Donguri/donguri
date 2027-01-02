// Small, everyday things that have just happened to Charles, for him to
// open a chat with — the way a friend texts "I just burnt my toast 😅 Do
// you cook much?" rather than a cold quiz question. One is picked per chat
// from the day's topic (matched loosely by keywords in the word category's
// name), falling back to everyday ones. Written in English as prompt
// material only: Charles retells the situation in the language being learnt,
// at the learner's level.

type SituationGroup = { keywords: string[]; situations: string[] };

const GROUPS: SituationGroup[] = [
  {
    keywords: ["food", "drink", "meal", "cook"],
    situations: [
      "you just tried to cook noodles for dinner and they came out far too salty",
      "you found a new café near your pond and had a really good cake there",
      "you just had a huge breakfast and now you feel very full",
      "you went to the market this morning and bought lots of fruit",
      "you're making soup for lunch and it smells great",
    ],
  },
  {
    keywords: ["people", "family", "relationship", "personal information"],
    situations: [
      "your cousin is coming to stay with you this weekend",
      "you just had a long phone call with your grandma",
      "you helped a friend move house today and you're tired",
      "it's your little brother's birthday soon and you need a present for him",
    ],
  },
  {
    keywords: ["home", "object", "everyday life"],
    situations: [
      "you spent the morning tidying your room and found lots of old things",
      "you just bought a new lamp and you love it",
      "your neighbours were very noisy last night",
      "your fridge stopped working this morning",
    ],
  },
  {
    keywords: ["weather", "nature", "environment", "plant", "garden"],
    situations: [
      "it's been raining all day where you are",
      "you went for a walk in the park and the flowers were lovely",
      "it's really hot today and you've been in the pond all afternoon",
      "you planted some tomatoes in your garden this morning",
    ],
  },
  {
    keywords: ["animal", "bird"],
    situations: [
      "you saw a really cute dog in the park this morning",
      "the frogs by your pond were singing all night and you couldn't sleep",
      "a bird built a nest right outside your window",
    ],
  },
  {
    keywords: ["travel", "transport", "place", "building", "geography", "location", "direction", "position", "movement"],
    situations: [
      "your bus was really late this morning",
      "you're planning a short trip to the seaside next month",
      "you found a nice little shop in town today",
      "you got a bit lost walking to a friend's house today",
    ],
  },
  {
    keywords: ["work", "business", "money", "profession"],
    situations: [
      "you had a really busy day at work",
      "you had a very long meeting this morning",
      "you're thinking about saving money for a new bike",
      "your friend just started a new job and is very happy",
    ],
  },
  {
    keywords: ["school", "learning", "communication", "language", "thinking"],
    situations: [
      "you've started learning to play the guitar and it's hard",
      "you just finished reading a really good book",
      "you had a class this morning and the teacher was really funny",
    ],
  },
  {
    keywords: ["hobb", "music", "sport", "exercise", "leisure", "culture", "society"],
    situations: [
      "you went swimming this morning",
      "you've been listening to the same new song all day",
      "you watched a really good film last night",
      "you played football in the park with friends today",
    ],
  },
  {
    keywords: ["technology", "media"],
    situations: [
      "your phone battery died in the middle of the day",
      "you just watched a really funny video online",
      "you bought a new game and played it all evening",
    ],
  },
  {
    keywords: ["cloth", "personal item"],
    situations: [
      "you just bought some new shoes",
      "you lost your favourite scarf today",
      "you're trying to choose what to wear to a party tonight",
    ],
  },
  {
    keywords: ["body", "health", "care", "senses"],
    situations: [
      "you went for a run yesterday and your legs hurt today",
      "you had a cold this week but you're feeling better now",
      "you slept really well last night for once",
    ],
  },
  {
    keywords: ["feeling", "personality", "state", "emotion"],
    situations: [
      "you're in a great mood today because the sun is out",
      "you're a bit tired today after a busy week",
      "you're excited because a friend is visiting tomorrow",
    ],
  },
];

const EVERYDAY: string[] = [
  "you just had a really nice lunch",
  "you're looking forward to the weekend",
  "you went for a walk this morning",
  "you had a busy day and you're relaxing now",
  "you just made a cup of tea and you're having a rest",
];

// The situations that fit the day's topic, or everyday ones.
export function situationsFor(topic: string | null): string[] {
  const name = topic?.toLowerCase() ?? "";
  const matched = name
    ? GROUPS.filter((group) => group.keywords.some((keyword) => name.includes(keyword))).flatMap((group) => group.situations)
    : [];
  return matched.length > 0 ? matched : EVERYDAY;
}
