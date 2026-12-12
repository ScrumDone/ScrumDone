using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;
using System.Text.Json.Serialization;

namespace ScrumDone.Api.DTOs.Reports
{
    public class ReportWorkloadDto{
        public DateTimeOffset GeneratedAt = DateTimeOffset.UtcNow;
        public decimal CapacityHours = 40;
        public string ProjectName;
        public List<string> Projects;
        public List<UserWorkload> UsersWorkloads;
    };

    public class UserWorkload
    {
        public UserSummaryDto UserSummary;
        public decimal CapacityHours = 40;
        public decimal OpenHours;
        public int OpenCount;
        public List<WorkloadPerProject> ByProject;
        public string UserStatus = "OK";
    }

    public class WorkloadPerProject
    {
        public string ProjectName;
        public Guid ProjectId;
        public decimal Hours;
        public int Count;
    }

}