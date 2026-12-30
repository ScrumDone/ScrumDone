using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Services
{
    public interface IReportsService
    {
        Task<Guid> AddTempReportAsync(string reportData, string? parametersData, ReportType type, Guid userId, Guid? projectId);
        Task SaveReportAsync(Guid id, SaveReportDto dto, Guid userId);
        Task<ReportDto> GetReportAsync(Guid id);
        Task<PagedResultDto<ReportSummaryDto>> GetAvailableReportsAsync(GetReportsQuery query, Guid userId);
        Task RemoveReportAsync(Guid id, Guid userId);

        Task<ReportEnvelopeDto<ReportWorkloadDto>> CreateWorkloadReportAsync(Guid? projectId, Guid[] userIds, Guid userId);
        Task<ReportEnvelopeDto<ReportSprintsDto>> CreateSprintReportAsync(Guid id, int nPastSprints, Guid userId);
        Task<ReportEnvelopeDto<ReportVelocityDto>> CreateVelocityReportAsync(Guid projectId, int nPastSprints, Guid userId);
        Task<ReportEnvelopeDto<CompletedReportDto>> CreateCompletedReportAsync(CompletedReportQuery query, Guid userId);
        Task<ReportEnvelopeDto<SprintBurnupReportDto>> CreateSprintBurnupReportAsync(Guid sprintId, Guid userId);
        Task<ReportEnvelopeDto<ProjectsAtRiskReportDto>> CreateProjectsAtRiskReportAsync(Guid? companyId, bool onlyActive, Guid userId);
    }

}
