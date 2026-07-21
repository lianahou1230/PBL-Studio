import { NextResponse } from "next/server"
import type { ApiErrorCodeType } from "@/lib/api-conventions"

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status })
}

export function fail(message: string, status = 400, code?: ApiErrorCodeType) {
  return NextResponse.json(
    {
      success: false,
      error: code ? { message, code } : { message },
    },
    { status },
  )
}
