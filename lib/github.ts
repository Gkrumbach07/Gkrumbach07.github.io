const GITHUB_USERNAME = process.env.NEXT_PUBLIC_GITHUB_USERNAME || "octocat"
const GITHUB_TOKEN = process.env.GITHUB_TOKEN
const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql"

// Shown only when the activity data can't be loaded; normally the homepage
// features whatever has had the most activity in the last three months.
const FALLBACK_FEATURED_REPOS = [
  "ai-openshell/console",
  "Gkrumbach07/bwca-canoe",
  "opendatahub-io/odh-dashboard",
  "ai-openshell/sdk-go",
]
const FEATURED_COUNT = 4
const FEATURED_MONTHS = 3

export interface GitHubRepo {
  id: number
  name: string
  full_name: string
  description: string
  html_url: string
  homepage: string
  stargazers_count: number
  forks_count: number
  language: string
  topics: string[]
  pushed_at: string
  private: boolean
  visibility?: string
  archived: boolean
}

export interface GitHubEvent {
  id: string
  type: string
  repo: {
    name: string
    url: string
  }
  created_at: string
  payload: {
    size?: number
    commits?: { message: string }[]
    head?: string
    before?: string
    action?: string
    ref?: string
    ref_type?: string
    pull_request?: {
      title: string
      html_url: string
      state: string
      merged?: boolean
      additions?: number
      deletions?: number
    }
  }
}

export type MonthlyActivity = {
  month: string
  year: number
  commits: number
  pullRequests: number
  reviews: number
}

export type RepositoryContribution = {
  nameWithOwner: string
  url: string
  totalCommits: number
  totalPullRequestsOpen: number
  totalPullRequestsClosed: number
  totalPullRequestsMerged: number
  totalReviews: number
  monthlyActivity: MonthlyActivity[]
  commitsChange: number
  pullRequestsChange: number
  reviewsChange: number
  totalActivityChange: number
  lastActivityDate: string // ISO date string of most recent activity
  forkVariants?: RepositoryContribution[]
}

export async function getStarredRepos(): Promise<GitHubRepo[]> {
  if (!GITHUB_TOKEN) {
    console.error("GitHub token not configured")
    return []
  }

  try {
    const headers: HeadersInit = {
      Accept: "application/vnd.github.v3+json",
      Authorization: `Bearer ${GITHUB_TOKEN}`,
    }

    const res = await fetch(`https://api.github.com/users/${GITHUB_USERNAME}/starred?per_page=20`, {
      headers,
      next: { revalidate: 3600 },
    })

    if (!res.ok) {
      console.error(`GitHub API returned ${res.status}`)
      return []
    }
    return res.json()
  } catch (error) {
    console.error("Error fetching starred repos:", error)
    return []
  }
}

/** Activity in the most recent `months` calendar months, including any forks grouped under the repo. */
function recentActivity(repo: RepositoryContribution, months = FEATURED_MONTHS): number {
  const own = repo.monthlyActivity
    .slice(-months)
    .reduce((sum, m) => sum + m.commits + m.pullRequests + m.reviews, 0)
  return own + (repo.forkVariants ?? []).reduce((sum, v) => sum + recentActivity(v, months), 0)
}

/** The public, unarchived repos with the most recent activity. Expects `contributions` sorted by it. */
export async function getFeaturedRepos(contributions: RepositoryContribution[]): Promise<GitHubRepo[]> {
  if (!GITHUB_TOKEN) {
    console.error("GitHub token not configured")
    return []
  }

  // A few spares, in case some turn out to be archived
  const active = contributions
    .filter((repo) => recentActivity(repo) > 0)
    .slice(0, FEATURED_COUNT * 2)
    .map((repo) => repo.nameWithOwner)
  const names = active.length > 0 ? active : FALLBACK_FEATURED_REPOS

  const repos = await Promise.all(
    names.map(async (repoFullName): Promise<GitHubRepo | null> => {
      try {
        const res = await fetch(`https://api.github.com/repos/${repoFullName}`, {
          headers: {
            Accept: "application/vnd.github.v3+json",
            Authorization: `Bearer ${GITHUB_TOKEN}`,
          },
          next: { revalidate: 1800 },
        })

        if (!res.ok) {
          console.error(`Failed to fetch a featured repo: ${res.status}`)
          return null
        }
        return res.json()
      } catch (error) {
        console.error("Error fetching a featured repo:", error)
        return null
      }
    })
  )

  return repos
    .filter((repo): repo is GitHubRepo => repo !== null && isPublicRepo(repo) && !repo.archived)
    .slice(0, FEATURED_COUNT)
}

/** The token can read private and organization-internal repos, so only an explicit "public" passes. */
function isPublicRepo(repo: { private: boolean; visibility?: string }): boolean {
  return repo.private === false && repo.visibility === "public"
}

export async function getUserRepos(): Promise<GitHubRepo[]> {
  if (!GITHUB_TOKEN) {
    console.error("GitHub token not configured")
    return []
  }

  try {
    const headers: HeadersInit = {
      Accept: "application/vnd.github.v3+json",
      Authorization: `Bearer ${GITHUB_TOKEN}`,
    }

    const res = await fetch(`https://api.github.com/users/${GITHUB_USERNAME}/repos?sort=updated&per_page=50`, {
      headers,
      next: { revalidate: 3600 },
    })

    if (!res.ok) {
      console.error(`GitHub API returned ${res.status}`)
      return []
    }
    return res.json()
  } catch (error) {
    console.error("Error fetching user repos:", error)
    return []
  }
}

export async function getRecentActivity(): Promise<GitHubEvent[]> {
  if (!GITHUB_TOKEN) {
    console.error("GitHub token not configured")
    return []
  }

  try {
    const headers: HeadersInit = {
      Accept: "application/vnd.github.v3+json",
      Authorization: `Bearer ${GITHUB_TOKEN}`,
    }

    const res = await fetch(`https://api.github.com/users/${GITHUB_USERNAME}/events/public?per_page=100`, {
      headers,
      next: { revalidate: 1800 },
    })

    if (!res.ok) {
      console.error(`GitHub API returned ${res.status}`)
      return []
    }
    
    const events = await res.json()
    
    return events.map((event: GitHubEvent) => {
      if (event.type === 'PushEvent') {
        return {
          ...event,
          payload: {
            ...event.payload,
            size: 1,
          },
        }
      }
      return event
    })
  } catch (error) {
    console.error("Error fetching activity:", error)
    return []
  }
}

function getMonthDateRange(monthsAgo: number): { from: string; to: string } {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  
  const targetDate = new Date(year, month - monthsAgo, 1)
  const from = new Date(targetDate.getFullYear(), targetDate.getMonth(), 1)
  const to = new Date(targetDate.getFullYear(), targetDate.getMonth() + 1, 0, 23, 59, 59)
  
  return {
    from: from.toISOString(),
    to: to.toISOString(),
  }
}

function formatMonthShort(date: Date): string {
  return date.toLocaleDateString('en-US', { month: 'short' })
}

type MonthlyData = {
  [repoName: string]: {
    commits: number
    pullRequests: number
    reviews: number
    pullRequestsOpen: number
    pullRequestsClosed: number
    pullRequestsMerged: number
  }
}

export async function getRepositoryContributions(): Promise<RepositoryContribution[]> {
  if (!GITHUB_TOKEN) {
    console.error("GitHub token not configured")
    return []
  }

  try {
    const monthlyDataByRepo: { [month: string]: MonthlyData } = {}
    const repoUrls: { [repoName: string]: string } = {}
    const repoMetadata: { [repoName: string]: { isFork: boolean; parent: string | null } } = {}
    const repoLastActivityDate: { [repoName: string]: string } = {} // Track most recent activity date per repo
    
    // Fetch 6 months of data
    await Promise.all([0, 1, 2, 3, 4, 5].map(async (monthsAgo) => {
      const { from, to } = getMonthDateRange(monthsAgo)
      const monthDate = new Date(from)
      const monthKey = `${formatMonthShort(monthDate)} ${monthDate.getFullYear()}`
      
      const query = `
        query ContributionActivity($username: String!, $from: DateTime!, $to: DateTime!) {
          user(login: $username) {
            contributionsCollection(from: $from, to: $to) {
              commitContributionsByRepository(maxRepositories: 100) {
                repository {
                  nameWithOwner
                  url
                  isFork
                  isPrivate
                  visibility
                  parent {
                    nameWithOwner
                    url
                  }
                }
                contributions(first: 100) {
                  totalCount
                  nodes {
                    occurredAt
                  }
                }
              }
              
              pullRequestContributionsByRepository(maxRepositories: 100) {
                repository {
                  nameWithOwner
                  url
                  isFork
                  isPrivate
                  visibility
                  parent {
                    nameWithOwner
                    url
                  }
                }
                contributions(first: 100) {
                  totalCount
                  nodes {
                    occurredAt
                    pullRequest {
                      state
                      merged
                    }
                  }
                }
              }
              
              pullRequestReviewContributionsByRepository(maxRepositories: 100) {
                repository {
                  nameWithOwner
                  url
                  isFork
                  isPrivate
                  visibility
                  parent {
                    nameWithOwner
                    url
                  }
                }
                contributions(first: 100) {
                  totalCount
                  nodes {
                    occurredAt
                  }
                }
              }
            }
          }
        }
      `

      const headers: HeadersInit = {
        "Content-Type": "application/json",
        Authorization: `Bearer ${GITHUB_TOKEN}`,
      }

      const res = await fetch(GITHUB_GRAPHQL_URL, {
        method: "POST",
        headers,
        body: JSON.stringify({
          query,
          variables: {
            username: GITHUB_USERNAME,
            from,
            to,
          },
        }),
        next: { revalidate: 1800 },
      })

      if (!res.ok) {
        console.error(`GitHub GraphQL API returned ${res.status}`)
        return
      }

      const data = await res.json()
      
      if (data.errors) {
        console.error("GraphQL errors:", data.errors)
        return
      }

      const collection = data.data?.user?.contributionsCollection
      
      if (!collection) {
        return
      }

      // Initialize month data
      monthlyDataByRepo[monthKey] = {}

      // Helper: Check if repo should be included
      // Returns null if the repo should be hidden (private or user's fork)
      const shouldIncludeRepo = (repository: any) => {
        // Only show repositories anyone can open (this also drops organization-internal ones)
        if (repository.isPrivate !== false || repository.visibility !== "PUBLIC") {
          return null
        }
        
        const isFork = repository.isFork
        const isUserFork = repository.nameWithOwner.toLowerCase().startsWith(GITHUB_USERNAME.toLowerCase() + "/")
        
        // Hide user's own forks
        if (isFork && isUserFork) {
          return null
        }
        
        // Include the repo
        return {
          nameWithOwner: repository.nameWithOwner,
          url: repository.url,
        }
      }
      
      // Helper: Update the most recent activity date for a repo
      const updateLastActivityDate = (repoName: string, dateStr: string) => {
        if (!dateStr) return
        if (!repoLastActivityDate[repoName] || dateStr > repoLastActivityDate[repoName]) {
          repoLastActivityDate[repoName] = dateStr
        }
      }

      // Process commits
      collection.commitContributionsByRepository?.forEach((repo: any) => {
        const targetRepo = shouldIncludeRepo(repo.repository)
        if (!targetRepo) return // Skip private repos and user forks
        
        const repoName = targetRepo.nameWithOwner
        repoUrls[repoName] = targetRepo.url
        
        // Store metadata
        if (!repoMetadata[repoName]) {
          repoMetadata[repoName] = {
            isFork: repo.repository.isFork,
            parent: repo.repository.parent?.nameWithOwner || null,
          }
        }
        
        if (!monthlyDataByRepo[monthKey][repoName]) {
          monthlyDataByRepo[monthKey][repoName] = {
            commits: 0,
            pullRequests: 0,
            reviews: 0,
            pullRequestsOpen: 0,
            pullRequestsClosed: 0,
            pullRequestsMerged: 0,
          }
        }
        
        monthlyDataByRepo[monthKey][repoName].commits = repo.contributions.totalCount
        
        // Track most recent commit date
        repo.contributions.nodes?.forEach((node: any) => {
          if (node?.occurredAt) {
            updateLastActivityDate(repoName, node.occurredAt)
          }
        })
      })

      // Process pull requests
      collection.pullRequestContributionsByRepository?.forEach((repo: any) => {
        const targetRepo = shouldIncludeRepo(repo.repository)
        if (!targetRepo) return // Skip private repos and user forks
        
        const repoName = targetRepo.nameWithOwner
        repoUrls[repoName] = targetRepo.url
        
        // Store metadata
        if (!repoMetadata[repoName]) {
          repoMetadata[repoName] = {
            isFork: repo.repository.isFork,
            parent: repo.repository.parent?.nameWithOwner || null,
          }
        }
        
        if (!monthlyDataByRepo[monthKey][repoName]) {
          monthlyDataByRepo[monthKey][repoName] = {
            commits: 0,
            pullRequests: 0,
            reviews: 0,
            pullRequestsOpen: 0,
            pullRequestsClosed: 0,
            pullRequestsMerged: 0,
          }
        }
        
        let openCount = 0
        let closedCount = 0
        let mergedCount = 0
        
        repo.contributions.nodes?.forEach((node: any) => {
          if (!node?.pullRequest) return
          
          // Track most recent PR date
          if (node.occurredAt) {
            updateLastActivityDate(repoName, node.occurredAt)
          }
          
          if (node.pullRequest.state === "OPEN") {
            openCount++
          } else if (node.pullRequest.merged) {
            mergedCount++
          } else if (node.pullRequest.state === "CLOSED") {
            closedCount++
          }
        })
        
        monthlyDataByRepo[monthKey][repoName].pullRequests = repo.contributions.totalCount
        monthlyDataByRepo[monthKey][repoName].pullRequestsOpen = openCount
        monthlyDataByRepo[monthKey][repoName].pullRequestsClosed = closedCount
        monthlyDataByRepo[monthKey][repoName].pullRequestsMerged = mergedCount
      })

      // Process reviews
      collection.pullRequestReviewContributionsByRepository?.forEach((repo: any) => {
        const targetRepo = shouldIncludeRepo(repo.repository)
        if (!targetRepo) return // Skip private repos and user forks
        
        const repoName = targetRepo.nameWithOwner
        repoUrls[repoName] = targetRepo.url
        
        // Store metadata
        if (!repoMetadata[repoName]) {
          repoMetadata[repoName] = {
            isFork: repo.repository.isFork,
            parent: repo.repository.parent?.nameWithOwner || null,
          }
        }
        
        if (!monthlyDataByRepo[monthKey][repoName]) {
          monthlyDataByRepo[monthKey][repoName] = {
            commits: 0,
            pullRequests: 0,
            reviews: 0,
            pullRequestsOpen: 0,
            pullRequestsClosed: 0,
            pullRequestsMerged: 0,
          }
        }
        
        monthlyDataByRepo[monthKey][repoName].reviews = repo.contributions.totalCount
        
        // Track most recent review date
        repo.contributions.nodes?.forEach((node: any) => {
          if (node?.occurredAt) {
            updateLastActivityDate(repoName, node.occurredAt)
          }
        })
      })
    }))

    // Transform to repository-centric structure
    const repoContributions: { [repoName: string]: RepositoryContribution } = {}

    Object.entries(repoUrls).forEach(([repoName, url]) => {
      const monthlyActivity: MonthlyActivity[] = []
      let totalCommits = 0
      let totalPullRequestsOpen = 0
      let totalPullRequestsClosed = 0
      let totalPullRequestsMerged = 0
      let totalReviews = 0

      // Build monthly activity array
      for (let i = 0; i < 6; i++) {
        const targetDate = new Date()
        // Pin to the 1st: "6 months before Aug 31" would otherwise roll into March
        targetDate.setMonth(targetDate.getMonth() - (5 - i), 1)
        const monthKey = `${formatMonthShort(targetDate)} ${targetDate.getFullYear()}`
        
        const monthData = monthlyDataByRepo[monthKey]?.[repoName] || {
          commits: 0,
          pullRequests: 0,
          reviews: 0,
          pullRequestsOpen: 0,
          pullRequestsClosed: 0,
          pullRequestsMerged: 0,
        }

        monthlyActivity.push({
          month: formatMonthShort(targetDate),
          year: targetDate.getFullYear(),
          commits: monthData.commits,
          pullRequests: monthData.pullRequests,
          reviews: monthData.reviews,
        })

        totalCommits += monthData.commits
        totalReviews += monthData.reviews
        totalPullRequestsOpen += monthData.pullRequestsOpen
        totalPullRequestsClosed += monthData.pullRequestsClosed
        totalPullRequestsMerged += monthData.pullRequestsMerged
      }

      // Compare the last two complete months; the current one is still filling up
      const currentMonth = monthlyActivity[monthlyActivity.length - 2]
      const previousMonth = monthlyActivity[monthlyActivity.length - 3]
      
      const commitsChange = currentMonth.commits - previousMonth.commits
      const pullRequestsChange = currentMonth.pullRequests - previousMonth.pullRequests
      const reviewsChange = currentMonth.reviews - previousMonth.reviews
      const totalActivityChange = 
        (currentMonth.commits + currentMonth.pullRequests + currentMonth.reviews) -
        (previousMonth.commits + previousMonth.pullRequests + previousMonth.reviews)

      repoContributions[repoName] = {
        nameWithOwner: repoName,
        url,
        totalCommits,
        totalPullRequestsOpen,
        totalPullRequestsClosed,
        totalPullRequestsMerged,
        totalReviews,
        monthlyActivity,
        commitsChange,
        pullRequestsChange,
        reviewsChange,
        totalActivityChange,
        lastActivityDate: repoLastActivityDate[repoName] || new Date(0).toISOString(),
      }
    })

    // Group forks with the repo they came from, following chains of forks
    // (red-hat-data-services/x -> opendatahub-io/x -> upstream/x)
    const getRoot = (repoName: string) => {
      let root = repoName
      for (let depth = 0; depth < 5; depth++) {
        const parent = repoMetadata[root]?.parent
        if (!parent) break
        root = parent
      }
      return root
    }

    const groupedByRoot: { [root: string]: string[] } = {}

    Object.keys(repoContributions).forEach((repoName) => {
      const root = getRoot(repoName)
      if (!groupedByRoot[root]) {
        groupedByRoot[root] = []
      }
      groupedByRoot[root].push(repoName)
    })
    
    // For each group with multiple repos, find the most active and attach variants
    Object.values(groupedByRoot).forEach((repos) => {
      if (repos.length <= 1) return // No variants
      
      // Find the repo with the most total activity
      const findMostActive = (repoNames: string[]): string => {
        let mostActive = repoNames[0]
        let maxActivity = 0
        
        repoNames.forEach((repoName) => {
          const repo = repoContributions[repoName]
          if (!repo) return
          
          const totalActivity = 
            repo.totalCommits + 
            repo.totalPullRequestsOpen + 
            repo.totalPullRequestsClosed + 
            repo.totalPullRequestsMerged + 
            repo.totalReviews
          
          if (totalActivity > maxActivity) {
            maxActivity = totalActivity
            mostActive = repoName
          }
        })
        
        return mostActive
      }
      
      const mostActive = findMostActive(repos)
      
      // Capture full variant data before deletion
      const variants = repos
        .filter((r) => r !== mostActive)
        .map((r) => repoContributions[r])
        .filter((v): v is RepositoryContribution => v !== undefined)
      
      // Attach variants to the most active repo
      if (repoContributions[mostActive]) {
        repoContributions[mostActive].forkVariants = variants
      }
      
      // Remove the variant repos from the main list (they'll be accessible via dropdown)
      repos.forEach((repo) => {
        if (repo !== mostActive) {
          delete repoContributions[repo]
        }
      })
    })

    // Most active over the last few months first, so one stray review doesn't
    // outrank the main work; ties go to the most recently touched
    const sortedRepos = Object.values(repoContributions).sort(
      (a, b) =>
        recentActivity(b) - recentActivity(a) || b.lastActivityDate.localeCompare(a.lastActivityDate)
    )

    return sortedRepos
  } catch (error) {
    console.error("Error fetching contribution activity:", error)
    return []
  }
}
