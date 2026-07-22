"use client"

import { useEffect, useState } from "react"
import type React from "react"
import { ArrowLeft, BookOpen, Calendar, Check, Crown, Plus, RefreshCcw, Target, Users, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import {
  applyToTeam,
  approveTeamApplication,
  cancelMyGroupApplication,
  createProjectTeam,
  getProjectDetail,
  getProjectTeams,
  leaveProjectTeam,
  rejectTeamApplication,
} from "@/lib/api-client"

type TeamApplicationStatus = "none" | "pending" | "joined" | "rejected"
type UserTeamStatus = "none" | "pending" | "joined"

interface TeamMember {
  name: string
  isLeader: boolean
}

interface Team {
  id: string
  name: string
  researchDirection?: string | null
  members: TeamMember[]
  maxMembers: number
  userStatus: TeamApplicationStatus
  isProjectCompleted?: boolean
  pendingApplications?: { userId: string; name: string }[]
}

interface ProjectDetailData {
  id: string
  name: string
  timeline: string
  goal: string
  background: string
  maxGroupSize: number
}

interface ProjectIntroProps {
  projectId: string
  onBack: () => void
  onStartProject?: () => void
}

export function ProjectIntro({ projectId, onBack, onStartProject }: ProjectIntroProps) {
  const [project, setProject] = useState<ProjectDetailData | null>(null)
  const [teams, setTeams] = useState<Team[]>([])
  const [teamName, setTeamName] = useState("")
  const [researchDirection, setResearchDirection] = useState("")
  const [loading, setLoading] = useState(true)
  const [isCreatingTeam, setIsCreatingTeam] = useState(false)
  const [isLeavingTeam, setIsLeavingTeam] = useState(false)
  const [userStatus, setUserStatus] = useState<UserTeamStatus>("none")
  const [pendingTeamId, setPendingTeamId] = useState<string | null>(null)
  const [joinedTeamId, setJoinedTeamId] = useState<string | null>(null)
  const [joinedAsLeader, setJoinedAsLeader] = useState(false)
  const [teamStatuses, setTeamStatuses] = useState<Record<string, TeamApplicationStatus>>({})

  const joinedTeam = joinedTeamId ? teams.find((team) => team.id === joinedTeamId) : null
  const cannotLeaveTeam = joinedAsLeader && (joinedTeam?.members.length ?? 0) > 1

  const loadProject = async () => {
    const response = await getProjectDetail(projectId)
    setProject(response.project)
  }

  const loadTeams = async () => {
    const response = await getProjectTeams(projectId)
    const mappedTeams: Team[] = response.teams.map((team) => ({
      id: team.id,
      name: team.name,
      researchDirection: team.researchDirection ?? null,
      maxMembers: team.maxMembers,
      members: team.members,
      userStatus: team.userStatus as TeamApplicationStatus,
      isProjectCompleted: team.isProjectCompleted,
      pendingApplications: team.pendingApplications ?? [],
    }))
    setTeams(mappedTeams)

    const statusMap: Record<string, TeamApplicationStatus> = {}
    mappedTeams.forEach((team) => {
      statusMap[team.id] = team.userStatus
    })
    setTeamStatuses(statusMap)

    if (response.joinedTeamId) {
      setUserStatus("joined")
      setJoinedTeamId(response.joinedTeamId)
      setJoinedAsLeader(response.joinedAsLeader)
      setPendingTeamId(null)
      return
    }

    setJoinedAsLeader(false)
    const pendingTeam = response.teams.find((team) => team.userStatus === "pending")
    if (pendingTeam) {
      setUserStatus("pending")
      setPendingTeamId(pendingTeam.id)
      setJoinedTeamId(null)
    } else {
      setUserStatus("none")
      setJoinedTeamId(null)
      setPendingTeamId(null)
    }
  }

  const loadAll = async () => {
    setLoading(true)
    try {
      await Promise.all([loadProject(), loadTeams()])
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't load project")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadAll()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId])

  const handleCreateTeam = async () => {
    if (!teamName.trim()) {
      toast.error("Enter a team name")
      return
    }
    setIsCreatingTeam(true)
    try {
      await createProjectTeam(projectId, {
        name: teamName,
        researchDirection: researchDirection.trim() || undefined,
        maxMembers: project?.maxGroupSize,
      })
      setTeamName("")
      setResearchDirection("")
      await loadTeams()
      toast.success("Team created")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't create team")
    } finally {
      setIsCreatingTeam(false)
    }
  }

  const handleApplyJoin = async (teamId: string) => {
    try {
      await applyToTeam(projectId, teamId)
      await loadTeams()
      toast.success("Application sent — awaiting team lead approval")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't submit application")
    }
  }

  const handleCancelApplication = async () => {
    try {
      await cancelMyGroupApplication(projectId)
      await loadTeams()
      toast.success("Withdrawn")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't withdraw")
    }
  }

  const handleApproveApplicant = async (teamId: string, applicantUserId: string) => {
    try {
      await approveTeamApplication(projectId, teamId, applicantUserId)
      await loadTeams()
      toast.success("Approved")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't approve")
    }
  }

  const handleRejectApplicant = async (teamId: string, applicantUserId: string) => {
    try {
      await rejectTeamApplication(projectId, teamId, applicantUserId)
      await loadTeams()
      toast.success("Declined")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't decline")
    }
  }

  const handleLeaveTeam = async () => {
    if (cannotLeaveTeam) {
      toast.error("Cannot leave while other members remain on the team")
      return
    }
    setIsLeavingTeam(true)
    try {
      const result = await leaveProjectTeam(projectId)
      await loadTeams()
      toast.success(result.groupDeleted ? "Team disbanded" : "Left team")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Couldn't leave team")
    } finally {
      setIsLeavingTeam(false)
    }
  }

  const canEnterWorkspace = userStatus === "joined"

  const bottomMessage = () => {
    if (userStatus === "none") return "Join or create a team to enter the workspace"
    if (userStatus === "pending") return "Waiting for team lead approval"
    if (joinedTeam) return <>You joined <span className="font-semibold text-primary mx-1">&ldquo;{joinedTeam.name}&rdquo;</span>. You can enter the workspace.</>
    return "You joined a team. Enter the workspace when ready."
  }

  if (loading) {
    return <div className="min-h-screen bg-background flex items-center justify-center text-muted-foreground">Loading...</div>
  }

  if (!project) {
    return (
      <div className="min-h-screen bg-background">
        <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
          <div className="mx-auto flex h-14 max-w-7xl items-center px-4 sm:px-6 lg:px-8">
            <Button variant="ghost" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground -ml-2">
              <ArrowLeft className="size-4" />
              Back to course home
            </Button>
          </div>
        </header>
        <div className="flex flex-col items-center justify-center gap-4 py-24">
          <p className="text-muted-foreground">Project not found or you do not have access.</p>
          <Button variant="outline" onClick={onBack}>Back to course home</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-50 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Button variant="ghost" onClick={onBack} className="gap-2 text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" />
            Back to course home
          </Button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="space-y-8">
          <section className="rounded-xl bg-gradient-to-br from-primary/8 via-card to-primary/3 p-6 sm:p-8 border border-border">
            <h1 className="text-2xl font-bold text-foreground sm:text-3xl text-balance mb-6">{project.name}</h1>
            <div className="grid gap-6 md:grid-cols-3">
              <InfoBlock icon={<Calendar className="size-5 text-primary" />} title="Timeline" content={project.timeline} />
              <InfoBlock icon={<Target className="size-5 text-accent" />} title="Project goal" content={project.goal} className="md:col-span-2" />
              <InfoBlock icon={<BookOpen className="size-5 text-muted-foreground" />} title="Background" content={project.background} className="md:col-span-3" />
            </div>
          </section>

          <section className="space-y-4">
            <h2 className="text-lg font-semibold text-foreground">Form a team</h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card className="border-2 border-dashed border-border">
                <CardHeader>
                  <CardTitle className="text-base">Create a team</CardTitle>
                  <CardDescription>Start a team for this project</CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup>
                    <Field>
                      <FieldLabel>Team name<span className="text-destructive ml-1">*</span></FieldLabel>
                      <Input placeholder="Enter team name" value={teamName} onChange={(event) => setTeamName(event.target.value)} disabled={userStatus !== "none"} />
                    </Field>
                    <Field>
                      <FieldLabel>Project focus<span className="text-muted-foreground ml-1">(optional)</span></FieldLabel>
                      <Input placeholder="Brief project focus" value={researchDirection} onChange={(event) => setResearchDirection(event.target.value)} disabled={userStatus !== "none"} />
                    </Field>
                  </FieldGroup>
                  <p className="text-xs text-muted-foreground mt-4 mb-4">Max members: {project.maxGroupSize} (set by instructor)</p>
                  <Button onClick={handleCreateTeam} className="w-full gap-2" disabled={userStatus !== "none" || isCreatingTeam}>
                    <Plus className="size-4" />
                    {isCreatingTeam ? "Creating..." : "Create team"}
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Join an existing team</CardTitle>
                  <CardDescription>Apply to a team that has open spots</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {teams.length === 0 ? (
                      <p className="text-center text-muted-foreground py-8">No teams yet.</p>
                    ) : (
                      teams.map((team) => (
                        <TeamCard
                          key={team.id}
                          team={team}
                          status={teamStatuses[team.id] || "none"}
                          userHasPending={userStatus === "pending"}
                          userHasJoined={userStatus === "joined"}
                          isPendingTeam={pendingTeamId === team.id}
                          isJoinedTeam={joinedTeamId === team.id}
                          onApply={() => handleApplyJoin(team.id)}
                          onCancel={handleCancelApplication}
                          onReapply={() => handleApplyJoin(team.id)}
                          onApproveApplicant={handleApproveApplicant}
                          onRejectApplicant={handleRejectApplicant}
                        />
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>
        </div>
      </main>

      <div className="fixed bottom-0 left-0 right-0 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 z-50">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-foreground text-sm">
              <Users className="size-5 text-primary shrink-0" />
              <span>{bottomMessage()}</span>
            </div>
            <div className="flex gap-2">
              <Button onClick={onStartProject} disabled={!canEnterWorkspace} className="shrink-0 bg-accent hover:bg-accent/90 text-accent-foreground disabled:opacity-50">
                Enter workspace
              </Button>
              {userStatus === "joined" && (
                <Button
                  variant="outline"
                  onClick={handleLeaveTeam}
                  disabled={isLeavingTeam || cannotLeaveTeam}
                  className="shrink-0"
                  title={cannotLeaveTeam ? "Cannot leave while other members remain on the team" : undefined}
                >
                  {isLeavingTeam ? "Leaving..." : joinedAsLeader ? "Disband team" : "Leave team"}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function InfoBlock({ icon, title, content, className = "" }: { icon: React.ReactNode; title: string; content: string; className?: string }) {
  return (
    <div className={`flex gap-3 ${className}`}>
      <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-secondary">{icon}</div>
      <div>
        <h3 className="font-medium text-foreground">{title}</h3>
        <p className="text-sm text-muted-foreground mt-1 leading-relaxed">{content}</p>
      </div>
    </div>
  )
}

interface TeamCardProps {
  team: Team
  status: TeamApplicationStatus
  userHasPending: boolean
  userHasJoined: boolean
  isPendingTeam: boolean
  isJoinedTeam: boolean
  onApply: () => void
  onCancel: () => void | Promise<void>
  onReapply: () => void
  onApproveApplicant: (teamId: string, applicantUserId: string) => void | Promise<void>
  onRejectApplicant: (teamId: string, applicantUserId: string) => void | Promise<void>
}

function TeamCard({
  team,
  status,
  userHasPending,
  userHasJoined,
  isPendingTeam,
  isJoinedTeam,
  onApply,
  onCancel,
  onReapply,
  onApproveApplicant,
  onRejectApplicant,
}: TeamCardProps) {
  const isFull = team.members.length >= team.maxMembers
  const progressPercent = team.maxMembers > 0 ? (team.members.length / team.maxMembers) * 100 : 0
  const leader = team.members.find((member) => member.isLeader)

  const renderActionButton = () => {
    if (isJoinedTeam || status === "joined") {
      return <Badge className="bg-green-100 text-green-700 shrink-0"><Check className="size-3 mr-1" />Joined</Badge>
    }
    if (userHasJoined) return null
    if (team.isProjectCompleted) {
      if (isPendingTeam && status === "pending") {
        return (
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm text-muted-foreground">Pending</span>
            <Button size="sm" variant="ghost" onClick={onCancel} className="h-7 px-2 text-xs text-destructive">
              <X className="size-3.5 mr-1" />
              Withdraw
            </Button>
          </div>
        )
      }
      return <Button size="sm" variant="secondary" disabled>Project completed</Button>
    }
    if (isFull) return <Button size="sm" variant="secondary" disabled>Full</Button>
    if (status === "rejected") {
      return (
        <Button size="sm" variant="outline" onClick={onReapply} disabled={userHasPending} className="gap-1.5 shrink-0">
          <RefreshCcw className="size-3.5" />
          Reapply
        </Button>
      )
    }
    if (isPendingTeam && status === "pending") {
      return (
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-sm text-muted-foreground">Pending</span>
          <Button size="sm" variant="ghost" onClick={onCancel} className="h-7 px-2 text-xs text-destructive">
            <X className="size-3.5 mr-1" />
            Withdraw
          </Button>
        </div>
      )
    }
    return (
      <Button size="sm" variant="outline" disabled={userHasPending} onClick={onApply} className="shrink-0">
        Apply to join
      </Button>
    )
  }

  return (
    <div className={`rounded-lg border p-4 space-y-3 transition-colors ${isJoinedTeam || status === "joined" ? "border-green-300 bg-green-50/50" : "border-border hover:border-primary/30"}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h4 className="font-medium text-foreground">{team.name}</h4>
          {team.researchDirection ? (
            <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
              Project focus: {team.researchDirection}
            </p>
          ) : null}
          <p className="text-xs text-muted-foreground mt-0.5">Members {team.members.length}/{team.maxMembers}</p>
        </div>
        {renderActionButton()}
      </div>
      {leader && (
        <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Crown className="size-3.5 text-[oklch(0.75_0.18_85)]" />
          Team lead: {leader.name}
        </div>
      )}
      <Progress value={progressPercent} className="h-1.5" />
      {team.pendingApplications && team.pendingApplications.length > 0 && !team.isProjectCompleted && (
        <div className="pt-2 border-t border-border/80 space-y-2">
          <p className="text-xs font-medium text-foreground">Pending applications</p>
          {team.pendingApplications.map((application) => (
            <div key={application.userId} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">{application.name}</span>
              <div className="flex gap-1">
                <Button type="button" size="sm" variant="secondary" className="h-7 text-xs" onClick={() => void onApproveApplicant(team.id, application.userId)}>
                  Approve
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs text-destructive" onClick={() => void onRejectApplicant(team.id, application.userId)}>
                  Decline
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
