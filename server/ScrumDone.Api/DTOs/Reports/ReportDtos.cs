using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.DTOs.Assignments;

namespace ScrumDone.Api.DTOs.Reports
{
    #region Project at risk
    public class ProjectsAtRiskReportDto
    {
        public DateOnly GeneratedAt { get; set; }
        public ProjectsAtRiskSummaryDto Summary { get; set; } = new();
        public List<ProjectAtRiskItemDto> Projects { get; set; } = new();
    }

    public class ProjectsAtRiskSummaryDto
    {
        public int AtRisk { get; set; }
        public int Watch { get; set; }
        public int OnTrack { get; set; }
    }

    public class ProjectAtRiskItemDto
    {
        public Guid ProjectId { get; set; } // lub int
        public string Name { get; set; } = string.Empty;
        public string HexColor { get; set; } = string.Empty;
        public DateOnly StartDate { get; set; }
        public DateOnly PlannedEndDate { get; set; }
        public int TimeElapsedPct { get; set; }
        public int WorkDonePct { get; set; }
        public decimal DoneHours { get; set; }
        public decimal TotalHours { get; set; }
        public decimal RemainingHours { get; set; }
        public DateOnly? ForecastEndDate { get; set; }
        public int DelayDays { get; set; }
        public string Status { get; set; } = string.Empty;
        public int UnestimatedCount { get; set; }
    }
    #endregion

    #region Sprint burnup
    public class SprintBurnupReportDto
    {
        public SprintInfoDto Sprint { get; set; } = new();
        public ProjectInfoDto Project { get; set; } = new();
        public DateTimeOffset GeneratedAt { get; set; }
        public MetricSummaryDto Planned { get; set; } = new();
        public MetricSummaryDto Done { get; set; } = new();
        public int CompletionPct { get; set; }
        public int OverdueCount { get; set; }
        public List<StatusBreakdownDto> StatusBreakdown { get; set; } = new();
        public List<BurnupPointDto> Burnup { get; set; } = new();
        public List<ScopeChangeDto> ScopeChanges { get; set; } = new();
        public List<UnfinishedAssignmentDto> Unfinished { get; set; } = new();
        public int UnfinishedTotal { get; set; }
    }

    public class SprintInfoDto
    {
        public Guid Id { get; set; } // lub int
        public string Name { get; set; } = string.Empty;
        public DateTimeOffset StartDate { get; set; }
        public DateTimeOffset EndDate { get; set; }
    }

    public class ProjectInfoDto
    {
        public Guid Id { get; set; } // lub int
        public string Name { get; set; } = string.Empty;
    }

    public class MetricSummaryDto
    {
        public int Count { get; set; }
        public decimal Hours { get; set; }
    }

    public class StatusBreakdownDto
    {
        public Guid StatusId { get; set; } // lub int
        public string Name { get; set; } = string.Empty;
        public string HexColor { get; set; } = string.Empty;
        public int Count { get; set; }
    }

    public class BurnupPointDto
    {
        public int Day { get; set; }
        public DateTime Date { get; set; }
        public decimal ScopeHours { get; set; }
        public decimal DoneHours { get; set; }
    }

    public class ScopeChangeDto
    {
        public int Day { get; set; }
        public decimal DeltaHours { get; set; }
    }

    public class UnfinishedAssignmentDto
    {
        public Guid Id { get; set; } // lub int
        public string Name { get; set; } = string.Empty;
        public BadgeDto Status { get; set; } = new();
        public BadgeDto? Priority { get; set; } = new();
        public DateTimeOffset? DueDate { get; set; }
        public bool IsOverdue { get; set; }
    }

    public class BadgeDto
    {
        public string Name { get; set; } = string.Empty;
        public string HexColor { get; set; } = string.Empty;
    }
    #endregion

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
    public class SprintsReportQuery
    {
        public int nPastSprints { get; set; }
    }

    public class ReportSprintsDto
    {
        public DateTimeOffset CreatedAt { get; set; }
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

    public class ReportVelocityDto
    {
        public DateTimeOffset CreatedAt { get; set; }
        public ShortProjectSummary Project { get; set; } = null!;
        public List<SprintVelocitySummary> Sprints { get; set; } = new();
        
        public decimal AverageVelocityHours { get; set; }
        public decimal MinVelocityHours { get; set; }
        public decimal MaxVelocityHours { get; set; }
        
        public decimal BacklogRemainingHours { get; set; }
        public int SprintsRemaining { get; set; }
        public int SprintLengthDays { get; set; }
        
        public DateTimeOffset? ExpectedFinishDate { get; set; }
        public DateTimeOffset? ForecastFinishDate { get; set; }
        public int? DelayDays { get; set; }
    }

    public class SprintVelocitySummary
    {
        public Guid Id { get; set; }
        public string Name { get; set; } = string.Empty;
        public DateTimeOffset StartDate { get; set; }
        public DateTimeOffset EndDate { get; set; }
        public decimal PlannedHours { get; set; }
        public decimal DoneHours { get; set; }
    }

    #region Completed Report
    public class CompletedReportQuery
    {
        public DateTimeOffset? From { get; set; }
        public DateTimeOffset? To { get; set; }
        public Guid? ProjectId { get; set; }
        public Guid? CompanyId { get; set; }
    }

    public class CompletedReportDto
    {
        public DateTimeOffset CreatedAt { get; set; }
        public ReportPeriodDto Period { get; set; } = new();
        public ReportScopeDto Scope { get; set; } = new();
        public ReportTotalsDto Totals { get; set; } = new();
        public List<ProjectReportDto> Projects { get; set; } = new();
    }

    public class ReportPeriodDto
    {
        public DateTimeOffset? From { get; set; }
        public DateTimeOffset? To { get; set; }
    }

    public class ReportScopeDto
    {
        public Guid? CompanyId { get; set; } // lub int? w zależności od typu ID
        public string? CompanyName { get; set; }
        public Guid? ProjectId { get; set; }
        public string? ProjectName { get; set; }
    }

    public class ReportTotalsDto
    {
        public int CompletedCount { get; set; }
        public decimal EstimateHours { get; set; } // lub double / int
        public int ProjectCount { get; set; }
    }

    public class ProjectReportDto
    {
        public Guid ProjectId { get; set; } // lub int
        public string Name { get; set; } = string.Empty;
        public int CompletedCount { get; set; }
        public decimal EstimateHours { get; set; }
        public List<AssignmentListItemDto> Assignments { get; set; } = new();
    }

    public class CompletedReportDtov1
    {
        public DateTimeOffset CreatedAt { get; set; }
        public Guid? CompanyId { get; set; }
        public Guid? ProjectId { get; set; }
        public string? CompanyName { get; set; }
        public string? ProjectName { get; set; }
        public DateTimeOffset? From { get; set; }
        public DateTimeOffset? To { get; set; }
        public List<AssignmentListItemDto> CompletedAssingments { get; set; } = new List<AssignmentListItemDto>();
    }
    #endregion
}
