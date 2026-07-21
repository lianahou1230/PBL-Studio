"use client"

import { LogOut } from "lucide-react"
import { toast } from "sonner"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"

interface HeaderProps {
  onLogout?: () => void
  user?: { name: string; email: string } | null
}

export function Header({ onLogout, user }: HeaderProps) {
  const handleLogout = () => {
    toast.success("Signed out")
    // Brief delay so the user can see the toast
    setTimeout(() => {
      onLogout?.()
    }, 500)
  }
  const displayName = user?.name?.trim() || "there"
  const avatarLetter = displayName.slice(0, 1)
  const avatarSeed = encodeURIComponent(user?.email || displayName)

  return (
    <header className="sticky top-0 z-50 w-full bg-card shadow-sm border-b border-border">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Logo */}
        <div className="flex items-center gap-2">
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold text-sm">
            P
          </div>
          <span className="text-lg font-semibold text-foreground">PBL</span>
        </div>

        {/* User Info */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <Avatar className="size-9">
              <AvatarImage
                src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${avatarSeed}`}
                alt=""
              />
              <AvatarFallback className="bg-primary/10 text-primary text-sm font-medium">{avatarLetter}</AvatarFallback>
            </Avatar>
            <span className="hidden text-sm font-medium text-foreground sm:inline-block">{displayName}</span>
          </div>
          <Button 
            variant="ghost" 
            size="sm" 
            className="text-muted-foreground hover:text-destructive gap-1.5"
            onClick={handleLogout}
            suppressHydrationWarning
          >
            <LogOut className="size-4" />
            <span className="hidden sm:inline-block" suppressHydrationWarning>Sign out</span>
          </Button>
        </div>
      </div>
    </header>
  )
}
