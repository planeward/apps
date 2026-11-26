"use client";

import * as React from "react";

import { cn } from "@repo/ui/lib/utils";

function Label({
  className,
  required,
  optional,
  children,
  ...props
}: React.ComponentProps<"label"> & {
  required?: boolean;
  optional?: boolean;
}) {
  return (
    <label
      data-slot="label"
      data-required={required ? true : undefined}
      data-optional={optional ? true : undefined}
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        required && "after:text-destructive after:ml-0.5 after:content-['*']",
        className
      )}
      {...props}
    >
      {children}
      {optional ? (
        <span className="text-muted-foreground font-normal"> (optional)</span>
      ) : null}
    </label>
  );
}

export { Label };
