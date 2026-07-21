/** Active = still enrolled in the course (leftAt is null). */
export function activeCourseMembership(userId: string) {
  return { userId, leftAt: null } as const
}
