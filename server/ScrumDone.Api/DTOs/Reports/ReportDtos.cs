using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;
using System.Text.Json.Serialization;

namespace ScrumDone.Api.DTOs.Reports
{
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

}