import { useState, type CSSProperties } from "react";

import { Avatar, AvatarFallback } from "@repo/ui/components/avatar";

import { communityInitials } from "@/lib/identity";

/** Planeward's community avatar (workbench `community/avatar.tsx`). */
export function CommunityAvatar({
  name,
  src,
  size = 36,
}: {
  name: string;
  src?: string | null;
  size?: number;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const image = src?.trim() || null;
  const showImage = Boolean(image) && failedSrc !== image;

  return (
    <Avatar
      className="size-(--community-avatar-size) shrink-0 overflow-hidden"
      style={{ "--community-avatar-size": `${size}px` } as CSSProperties}
    >
      {showImage && image ? (
        <img
          src={image}
          alt=""
          width={size}
          height={size}
          className="aspect-square size-full rounded-full object-cover"
          onError={() => setFailedSrc(image)}
        />
      ) : (
        <AvatarFallback className="bg-muted text-muted-foreground text-[0.6875rem] font-bold tracking-tight">
          {communityInitials(name)}
        </AvatarFallback>
      )}
    </Avatar>
  );
}
