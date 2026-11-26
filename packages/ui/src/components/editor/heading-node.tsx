"use client";

import * as React from "react";

import { cva, type VariantProps } from "class-variance-authority";
import type { PlateElementProps } from "platejs/react";
import { PlateElement } from "platejs/react";

const headingVariants = cva(
  "relative mb-0.5 py-0.5 first:mt-0 data-[nav-target=true]:rounded-md data-[nav-target=true]:bg-(--color-highlight)",
  {
    variants: {
      variant: {
        h1: "mt-2 text-xl font-bold font-heading",
        h2: "mt-1.5 text-lg font-heading font-semibold tracking-tight",
        h3: "mt-1 text-base font-heading font-semibold tracking-tight",
        h4: "mt-1 text-sm font-heading font-semibold tracking-tight",
        h5: "mt-1 text-sm font-semibold tracking-tight",
        h6: "mt-1 text-sm font-semibold tracking-tight",
      },
    },
  }
);

export function HeadingElement({
  variant = "h1",
  ...props
}: PlateElementProps & VariantProps<typeof headingVariants>) {
  return (
    <PlateElement
      as={variant!}
      className={headingVariants({ variant })}
      {...props}
    >
      {props.children}
    </PlateElement>
  );
}

export function H1Element(props: PlateElementProps) {
  return <HeadingElement variant="h1" {...props} />;
}

export function H2Element(props: PlateElementProps) {
  return <HeadingElement variant="h2" {...props} />;
}

export function H3Element(props: PlateElementProps) {
  return <HeadingElement variant="h3" {...props} />;
}

export function H4Element(props: PlateElementProps) {
  return <HeadingElement variant="h4" {...props} />;
}

export function H5Element(props: PlateElementProps) {
  return <HeadingElement variant="h5" {...props} />;
}

export function H6Element(props: PlateElementProps) {
  return <HeadingElement variant="h6" {...props} />;
}
