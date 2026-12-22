// Works out where each avatar item's picture is actually drawn (its
// `contentBox` — see lib/avatar-content-box.ts and section 87 of
// supabase/schema.sql) for items uploaded before that was measured.
// New and replaced pictures are measured when they're uploaded, so this is
// only needed once, or with --all to measure every item again.
//
// Dry run by default, prints what it found:
//   npx tsx --env-file=.env scripts/measure-avatar-items.ts
// Then save it:
//   npx tsx --env-file=.env scripts/measure-avatar-items.ts --apply

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { measureAvatarContentBox } from "../lib/avatar-content-box";

const apply = process.argv.includes("--apply");
const all = process.argv.includes("--all");
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const host = process.env.BUNNY_PULL_ZONE_HOST;

const main = async () => {
  if (!host) throw new Error("BUNNY_PULL_ZONE_HOST isn't set.");
  const items = await prisma.avatarItem.findMany({
    where: all ? {} : { contentBox: { isEmpty: true } },
    orderBy: [{ slot: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slot: true, imageKey: true },
  });

  let measured = 0;
  for (const item of items) {
    const response = await fetch(`https://${host}/${item.imageKey}`);
    if (!response.ok) {
      console.log(`✗ ${item.slot} / ${item.name}: couldn't download (${response.status})`);
      continue;
    }
    const box = await measureAvatarContentBox(Buffer.from(await response.arrayBuffer()));
    if (box.length !== 4) {
      console.log(`✗ ${item.slot} / ${item.name}: couldn't measure`);
      continue;
    }
    console.log(`${apply ? "✓" : "·"} ${item.slot} / ${item.name}: [${box.join(", ")}]`);
    if (apply) await prisma.avatarItem.update({ where: { id: item.id }, data: { contentBox: box } });
    measured++;
  }
  console.log(`\n${measured} of ${items.length} measured${apply ? " and saved" : " (dry run — add --apply to save)"}.`);
};

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
