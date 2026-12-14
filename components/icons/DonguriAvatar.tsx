import DonguriMascot from "@/components/icons/DonguriMascot";
import type { Outfit } from "@/lib/levels";

type DonguriAvatarProps = {
  // What this Donguri is wearing — empty (or absent) for the plain mascot.
  outfit?: Outfit | null;
  className?: string;
};

// A learner's Donguri: the animated mascot with their clothing layered on
// (see DonguriMascot and lib/avatar.ts).
export function DonguriAvatar({ outfit, className }: DonguriAvatarProps) {
  return <DonguriMascot outfit={outfit ?? []} className={className} />;
}
