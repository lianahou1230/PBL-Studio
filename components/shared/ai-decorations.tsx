"use client"

import { cn } from "@/lib/utils"
import { Sparkles } from "lucide-react"

/** Reusable decorative border elements for AI-powered panels */
export function AiCornerDecorations({ className }: { className?: string }) {
  return (
    <>
      {/* Top-left glow dot */}
      <div className={cn("absolute -top-1 -left-1 w-4 h-4 rounded-full bg-violet-400/40 blur-sm animate-pulse", className)} />
      {/* Top-right sparkle */}
      <div className={cn("absolute -top-2 -right-2 text-violet-400/60 animate-bounce", className)} style={{ animationDuration: "3s" }}>
        <Sparkles className="size-3.5" />
      </div>
      {/* Bottom-left sparkle */}
      <div className={cn("absolute -bottom-2 -left-2 text-indigo-400/60 animate-bounce", className)} style={{ animationDuration: "3.5s", animationDelay: "0.5s" }}>
        <Sparkles className="size-3" />
      </div>
      {/* Bottom-right glow dot */}
      <div className={cn("absolute -bottom-1 -right-1 w-3 h-3 rounded-full bg-indigo-400/40 blur-sm animate-pulse", className)} style={{ animationDelay: "1s" }} />
    </>
  )
}

/** Top shimmer bar — animated gradient line at top of card */
export function AiShimmerBar({ className }: { className?: string }) {
  return (
    <div className={cn("absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-transparent via-violet-400/50 to-transparent animate-shimmer", className)}
      style={{
        backgroundSize: "200% 100%",
        animation: "shimmer 2.5s ease-in-out infinite",
      }}
    />
  )
}

/** Full card wrapper with all AI decorations */
export function AiCardWrapper({
  children,
  className,
  noShimmer,
}: {
  children: React.ReactNode
  className?: string
  noShimmer?: boolean
}) {
  return (
    <div className={cn("relative", className)}>
      <AiCornerDecorations />
      {!noShimmer && <AiShimmerBar />}
      {children}
    </div>
  )
}

/** Small pulsing "AI" status dot */
export function AiStatusDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative flex h-2 w-2", className)}>
      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-violet-400 opacity-75" />
      <span className="relative inline-flex rounded-full h-2 w-2 bg-violet-500" />
    </span>
  )
}
