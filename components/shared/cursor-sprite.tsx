"use client"

import { useEffect, useRef, useState } from "react"

interface CursorSpriteProps {
  containerRef: React.RefObject<HTMLDivElement | null>
  active?: boolean
}

export function CursorSprite({ containerRef, active = true }: CursorSpriteProps) {
  const spriteRef = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [curious, setCurious] = useState(false)

  useEffect(() => {
    if (!active || !containerRef.current || !spriteRef.current) return

    const el = containerRef.current
    const sprite = spriteRef.current

    const onMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect()
      sprite.style.left = (e.clientX - rect.left) + "px"
      sprite.style.top = (e.clientY - rect.top) + "px"
      el.style.cursor = "none"

      // Check if hovering over an interactive element
      const target = document.elementFromPoint(e.clientX, e.clientY)
      const interactive = target && (
        target.tagName === "BUTTON" ||
        target.tagName === "A" ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.closest("button, a, [role='button']") !== null ||
        (target instanceof HTMLElement && getComputedStyle(target).cursor === "pointer")
      )
      setCurious(!!interactive)
      if (!visible) setVisible(true)
    }

    const onLeave = () => { setVisible(false); el.style.cursor = "" }
    const onEnter = () => { setVisible(true); el.style.cursor = "none" }

    el.addEventListener("mousemove", onMove, { passive: true })
    el.addEventListener("mouseleave", onLeave)
    el.addEventListener("mouseenter", onEnter)

    return () => {
      el.removeEventListener("mousemove", onMove)
      el.removeEventListener("mouseleave", onLeave)
      el.removeEventListener("mouseenter", onEnter)
    }
  }, [active, containerRef])

  return (
    <div
      ref={spriteRef}
      className="pointer-events-none absolute z-[100] select-none"
      style={{
        transition: "none",
        left: -100,
        top: -100,
        opacity: active && visible ? 1 : 0,
      }}
    >
      <div className="absolute -inset-1.5 rounded-full bg-gradient-to-br from-violet-300/20 to-indigo-300/20 blur-sm animate-pulse"
        style={{ animationDuration: curious ? "0.8s" : "1.8s" }} />
      {/* Breathing wrapper */}
      <div style={{ animation: `cat-breathe ${curious ? "0.8s" : "2s"} ease-in-out infinite` }}>
        <div className="relative text-2xl leading-none select-none"
          style={{
            filter: "drop-shadow(0 1px 3px rgba(139,92,246,0.35))",
            animation: `cat-wiggle ${curious ? "0.25s" : "0.5s"} ease-in-out infinite`,
          }}>
          {curious ? "😺" : "🐱"}
        </div>
      </div>
      {/* Floating question mark when curious */}
      {curious && (
        <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-xs animate-bounce"
          style={{ animationDuration: "0.6s" }}>
          ❓
        </div>
      )}
      <style>{`
        @keyframes cat-wiggle {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-4deg); }
          75% { transform: rotate(4deg); }
        }
        @keyframes cat-breathe {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(0.88); }
        }
      `}</style>
    </div>
  )
}
