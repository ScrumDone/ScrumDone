using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Services
{
    public interface IReportsService
    {
        Task<Guid> AddTempReportAsync(string reportData, string? parametersData, ReportType type, Guid userId, Guid? projectId);
        Task SaveReportAsync(Guid id, Guid userId, string? name = null);
        Task<ReportDto> GetReportAsync(Guid id);
        Task<PagedResultDto<ReportSummaryDto>> GetAvailableReportsAsync(GetReportsQuery query, Guid userId);
        Task RemoveReportAsync(Guid id, Guid userId);

        Task<ReportWorkloadDto> CreateWorkloadReportAsync(Guid id);
        Task<ReportSprintsDto> CreateSprintReportAsync(Guid id, int nPastSprints);
        Task<ReportVelocityDto> CreateVelocityReportAsync(Guid projectId, int nPastSprints);
        Task<CompletedReportDto> CreateCompletedReportAsync(CompletedReportQuery query);
        Task<SprintBurnupReportDto> CreateSprintBurnupReportAsync(Guid sprintId);
        Task<ProjectsAtRiskReportDto> CreateProjectsAtRiskReportAsync(Guid? companyId, bool onlyActive = true);
    }

}
