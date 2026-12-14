using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.DTOs.Sprints;
using System.Text.Json.Serialization;
using ScrumDone.Api.DTOs.Projects;

namespace ScrumDone.Api.DTOs.Reports
{
    #region Workload related
    public class ReportWorkloadDto{
        public DateTimeOffset GeneratedAt { get; set; } = DateTimeOffset.UtcNow;
        public decimal CapacityHours { get; set; } = 40;
        public string ProjectName { get; set; }
        public List<ProjectsBasics> Projects { get; set; }
        public List<UserWorkload> UsersWorkloads { get; set; } = new List<UserWorkload>();
    };

    public class UserWorkload
    {
        public UserSummaryDto UserSummary { get; set; }
        public decimal CapacityHours { get; set; } = 40;
        public decimal OpenHours { get; set; }
        public int OpenCount { get; set; }
        public List<WorkloadPerProject> ByProject { get; set; }
        public string UserStatus { get; set; } = "OK";
    }

    public class ProjectsBasics
    {
        public string ProjectName { get; set; }
        public Guid ProjectId { get; set; }
    }

    public class WorkloadPerProject
    {
        public string ProjectName { get; set; }
        public Guid ProjectId { get; set; }
        public decimal Hours { get; set; }
        public int Count { get; set; }
    }
    #endregion

    #region Sprint performance related
    public class ReportSprintsDto
    {
        public MiniSprintSummary Sprint { get; set; }
        public ShortProjectSummary Project { get; set; }
        public decimal RecommendedMinHours { get; set; }
        public decimal RecommendedMaxHours { get; set; }
        public decimal AverageSprintHours { get; set; }
        public decimal PlannedHours { get; set; }
        public int PlannedCount { get; set; }
        public decimal OverloadHours { get; set; } = 0;
        public string Status { get; set; } = "OK";
        public List<PastSprintSummary> PastSprints { get; set; } = new List<PastSprintSummary>(); 
    }

    public class PastSprintSummary
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
        public decimal TotalHours { get; set; }
    }

    public class MiniSprintSummary
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
    }

    public class ShortProjectSummary
    {
        public Guid Id { get; set; }
        public string Name { get; set; }
    }
    #endregion
}