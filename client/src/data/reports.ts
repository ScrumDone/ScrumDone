export interface ReportsQuickStats {
  activeProjectsCount: number;
  completedProjectsCount: number;
  atRiskProjects: string[];
  tasksCompletedThisMonth: number;
  topUserThisMonth: {
    name: string;
    initials: string;
    hours: number;
  };
}

export const reportsQuickStats: ReportsQuickStats = {
  activeProjectsCount: 8,
  completedProjectsCount: 4,
  atRiskProjects: ["Portal klienta", "Nexus"],
  tasksCompletedThisMonth: 46,
  topUserThisMonth: {
    name: "Eryk Baczyński",
    initials: "EB",
    hours: 52,
  },
};
