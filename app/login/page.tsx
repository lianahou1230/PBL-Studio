"use client"

import { useRouter } from "next/navigation"
import { AuthPage } from "@/components/auth/auth-page"

export default function LoginPage() {
  const router = useRouter()
  return (
    <AuthPage
      onLoginSuccess={() => {
        router.replace("/")
      }}
    />
  )
}
