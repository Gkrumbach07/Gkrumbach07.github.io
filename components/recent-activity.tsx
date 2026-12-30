"use client"

import { useState } from "react"
import { SectionHeader } from "./section-header"
import { RepositoryContributionCard } from "./repository-contribution-card"
import type { RepositoryContribution } from "@/lib/github"

const INITIAL_COUNT = 6

type RecentActivityProps = {
  repositories: RepositoryContribution[]
}

export function RecentActivity({ repositories }: RecentActivityProps) {
  const [showAll, setShowAll] = useState(false)

  if (!repositories || repositories.length === 0) {
    return (
      <section className="py-20 px-6 md:px-12 lg:px-24 bg-card">
        <SectionHeader title="Contribution Activity" />
        
        <div className="max-w-3xl mx-auto">
          <div className="p-12 rounded-lg border border-border bg-background text-center">
            <p className="text-lg text-muted-foreground font-mono">
              No recent contribution activity
            </p>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="py-20 px-6 md:px-12 lg:px-24 bg-card">
      <SectionHeader title="Contribution Activity" />
      <p className="text-center text-sm text-muted-foreground mb-8 -mt-4">
        Last 6 months
      </p>
      
      <div className="container mx-auto grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6">
        {(showAll ? repositories : repositories.slice(0, INITIAL_COUNT)).map((repo) => (
          <RepositoryContributionCard key={repo.nameWithOwner} repository={repo} />
        ))}
      </div>

      {repositories.length > INITIAL_COUNT && (
        <div className="flex justify-center mt-8">
          <button
            type="button"
            onClick={() => setShowAll(!showAll)}
            aria-expanded={showAll}
            className="px-6 py-3 font-mono text-sm text-primary hover:text-primary/80 transition-colors"
          >
            {showAll ? "Show fewer" : `Show all ${repositories.length} repositories`}
          </button>
        </div>
      )}
    </section>
  )
}
