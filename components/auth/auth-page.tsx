"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { GraduationCap, BookOpen, Mail, Lock, Eye, EyeOff, Sparkles, Users, Lightbulb, Rocket, User } from "lucide-react"
import { toast } from "sonner"
import { login, register, type LoginResponse } from "@/lib/api-client"

interface AuthPageProps {
  onLoginSuccess: (payload: { role: "student" | "teacher"; user: LoginResponse["user"] }) => void
}

export function AuthPage({ onLoginSuccess }: AuthPageProps) {
  const [role, setRole] = useState<"student" | "teacher">("student")
  const [showPassword, setShowPassword] = useState(false)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [name, setName] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (type: "login" | "register") => {
    if (!email.trim() || !password.trim()) {
      toast.error("Enter your email and password")
      return
    }
    if (type === "register" && !name.trim()) {
      toast.error("Enter the name you want teammates to see")
      return
    }

    setIsLoading(true)

    try {
      if (type === "login") {
        const { user } = await login({ email, password, role })
        toast.success("Signed in")
        onLoginSuccess({ role, user })
      } else {
        const { user } = await register({ email, password, role, name: name.trim() })
        toast.success("Account created — you're signed in")
        onLoginSuccess({ role, user })
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong. Try again.")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex" suppressHydrationWarning>
      {/* Left Brand Section */}
      <div className="hidden lg:flex lg:w-[45%] relative overflow-hidden">
        {/* Gradient Background */}
        <div className="absolute inset-0 bg-gradient-to-br from-[oklch(0.35_0.15_260)] via-[oklch(0.4_0.18_280)] to-[oklch(0.45_0.2_300)]" />
        
        {/* Abstract geometric patterns */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-10 w-64 h-64 border border-white/30 rounded-full" />
          <div className="absolute top-40 right-20 w-48 h-48 border border-white/20 rotate-45" />
          <div className="absolute bottom-32 left-20 w-32 h-32 border border-white/25 rounded-lg rotate-12" />
          <div className="absolute bottom-20 right-32 w-56 h-56 border border-white/15 rounded-full" />
          <div className="absolute top-1/2 left-1/3 w-24 h-24 border border-white/20" />
        </div>
        
        {/* Floating elements */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute top-[15%] left-[10%] w-3 h-3 bg-white/40 rounded-full animate-pulse" />
          <div className="absolute top-[25%] right-[20%] w-2 h-2 bg-white/30 rounded-full animate-pulse delay-300" />
          <div className="absolute bottom-[30%] left-[15%] w-4 h-4 bg-white/25 rounded-full animate-pulse delay-700" />
          <div className="absolute bottom-[20%] right-[25%] w-2 h-2 bg-white/35 rounded-full animate-pulse delay-500" />
        </div>
        
        {/* Content */}
        <div className="relative z-10 flex flex-col justify-center items-center w-full px-12 text-white">
          {/* Logo */}
          <div className="mb-8 flex items-center gap-3">
            <div className="p-3 bg-white/10 rounded-xl backdrop-blur-sm">
              <Sparkles className="size-8 text-white" />
            </div>
            <span className="text-2xl font-bold tracking-tight" suppressHydrationWarning>PBL</span>
          </div>
          
          {/* Main Tagline */}
          <h1 className="text-4xl font-bold text-center leading-tight mb-4" suppressHydrationWarning>
            Build projects. Learn by doing.
          </h1>
          <p className="text-lg text-white/70 text-center max-w-md mb-12" suppressHydrationWarning>
            A workspace for engineering PBL courses — team stages, instructor check-ins, and peer review
          </p>
          
          {/* Feature highlights */}
          <div className="space-y-4 w-full max-w-sm">
            <div className="flex items-center gap-4 p-4 bg-white/10 rounded-xl backdrop-blur-sm">
              <div className="p-2 bg-white/20 rounded-lg">
                <Users className="size-5 text-white" />
              </div>
              <div>
                <h3 className="font-medium" suppressHydrationWarning>Team workspace</h3>
                <p className="text-sm text-white/60" suppressHydrationWarning>Form a team and move through project stages together</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-white/10 rounded-xl backdrop-blur-sm">
              <div className="p-2 bg-white/20 rounded-lg">
                <Lightbulb className="size-5 text-white" />
              </div>
              <div>
                <h3 className="font-medium" suppressHydrationWarning>Instructor check-ins</h3>
                <p className="text-sm text-white/60" suppressHydrationWarning>Stage guides, reminders, and targeted feedback</p>
              </div>
            </div>
            <div className="flex items-center gap-4 p-4 bg-white/10 rounded-xl backdrop-blur-sm">
              <div className="p-2 bg-white/20 rounded-lg">
                <Rocket className="size-5 text-white" />
              </div>
              <div>
                <h3 className="font-medium" suppressHydrationWarning>Peer review</h3>
                <p className="text-sm text-white/60" suppressHydrationWarning>Publish deliverables and comment across teams</p>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      {/* Right Auth Form Section */}
      <div className="flex-1 flex items-center justify-center p-8 bg-background">
        <div className="w-full max-w-md">
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center justify-center gap-2 mb-8">
            <div className="p-2 bg-primary/10 rounded-lg">
              <Sparkles className="size-6 text-primary" />
            </div>
            <span className="text-xl font-bold text-foreground" suppressHydrationWarning>PBL</span>
          </div>
          
          {/* Welcome Text */}
          <div className="text-center mb-8">
            <h2 className="text-2xl font-bold text-foreground mb-2" suppressHydrationWarning>Welcome back</h2>
            <p className="text-muted-foreground" suppressHydrationWarning>Sign in to your courses and project teams</p>
          </div>
          
          {/* Auth Tabs */}
          <Tabs defaultValue="login" className="w-full">
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="login" suppressHydrationWarning>Sign in</TabsTrigger>
              <TabsTrigger value="register" suppressHydrationWarning>Sign up</TabsTrigger>
            </TabsList>
            
            {/* Role Selector */}
            <div className="mb-6">
              <p className="text-sm text-muted-foreground mb-3" suppressHydrationWarning>I am a…</p>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setRole("student")}
                  className={`relative flex items-center gap-3 p-4 rounded-xl border-2 transition-all duration-200 ${
                    role === "student"
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border hover:border-primary/50 hover:bg-muted/50"
                  }`}
                >
                  <div className={`p-2 rounded-lg ${role === "student" ? "bg-primary/10" : "bg-muted"}`}>
                    <GraduationCap className={`size-5 ${role === "student" ? "text-primary" : "text-muted-foreground"}`} />
                  </div>
                  <span className={`font-medium ${role === "student" ? "text-primary" : "text-foreground"}`} suppressHydrationWarning>
                    Student
                  </span>
                  {role === "student" && (
                    <div className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setRole("teacher")}
                  className={`relative flex items-center gap-3 p-4 rounded-xl border-2 transition-all duration-200 ${
                    role === "teacher"
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border hover:border-primary/50 hover:bg-muted/50"
                  }`}
                >
                  <div className={`p-2 rounded-lg ${role === "teacher" ? "bg-primary/10" : "bg-muted"}`}>
                    <BookOpen className={`size-5 ${role === "teacher" ? "text-primary" : "text-muted-foreground"}`} />
                  </div>
                  <span className={`font-medium ${role === "teacher" ? "text-primary" : "text-foreground"}`} suppressHydrationWarning>
                    Instructor
                  </span>
                  {role === "teacher" && (
                    <div className="absolute top-2 right-2 w-2 h-2 bg-primary rounded-full" />
                  )}
                </button>
              </div>
            </div>
            
            <TabsContent value="login" className="space-y-4">
              {/* Email Input */}
              <div className="space-y-2">
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 h-12 bg-muted/50 border-border focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    suppressHydrationWarning
                  />
                </div>
              </div>
              
              {/* Password Input */}
              <div className="space-y-2">
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10 h-12 bg-muted/50 border-border focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    suppressHydrationWarning
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                </div>
              </div>
              
              {/* Forgot Password */}
              <div className="flex justify-end">
                <button 
                  type="button"
                  className="text-sm text-muted-foreground hover:text-primary transition-colors"
                  onClick={() => toast.info("Password reset is not available yet — ask your course admin")}
                  suppressHydrationWarning
                >
                  Forgot password?
                </button>
              </div>
              
              {/* Login Button */}
              <Button
                onClick={() => handleSubmit("login")}
                disabled={isLoading}
                className="w-full h-12 text-base font-medium bg-gradient-to-r from-primary to-[oklch(0.5_0.2_280)] hover:opacity-90 transition-opacity"
                suppressHydrationWarning
              >
                {isLoading ? "Signing in..." : "Sign in"}
              </Button>
            </TabsContent>
            
            <TabsContent value="register" className="space-y-4">
              {/* Display name */}
              <div className="space-y-2">
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Display name (shown to classmates)"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    className="pl-10 h-12 bg-muted/50 border-border focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    suppressHydrationWarning
                  />
                </div>
              </div>

              {/* Email Input */}
              <div className="space-y-2">
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-10 h-12 bg-muted/50 border-border focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    suppressHydrationWarning
                  />
                </div>
              </div>
              
              {/* Password Input */}
              <div className="space-y-2">
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 size-5 text-muted-foreground" />
                  <Input
                    type={showPassword ? "text" : "password"}
                    placeholder="Password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10 h-12 bg-muted/50 border-border focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
                    suppressHydrationWarning
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                  >
                    {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                  </button>
                </div>
              </div>
              
              {/* Register Button */}
              <Button
                onClick={() => handleSubmit("register")}
                disabled={isLoading}
                className="w-full h-12 text-base font-medium bg-gradient-to-r from-primary to-[oklch(0.5_0.2_280)] hover:opacity-90 transition-opacity"
                suppressHydrationWarning
              >
                {isLoading ? "Creating account..." : "Create account"}
              </Button>
              
              {/* Terms */}
              <p className="text-xs text-muted-foreground text-center" suppressHydrationWarning>
                By signing up, you agree to our
                <button type="button" className="text-primary hover:underline mx-1" suppressHydrationWarning>Terms of Service</button>
                and
                <button type="button" className="text-primary hover:underline mx-1" suppressHydrationWarning>Privacy Policy</button>
              </p>
            </TabsContent>
          </Tabs>
          
          {/* Footer */}
          <p className="text-center text-sm text-muted-foreground mt-8" suppressHydrationWarning>
            PBL Studio · University engineering courses
          </p>
        </div>
      </div>
    </div>
  )
}
