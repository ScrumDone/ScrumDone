using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;

namespace ScrumDone.Api.Services
{
    public interface IReportsService
    {
        Task<ReportWorkloadDto> CreateWorkloadReport(Guid id);
        Task<ReportSprintsDto> CreateSprintReport(Guid id, int nPastSprints);
        Task<ReportVelocityDto> CreateVelocityReport(Guid projectId, int nPastSprints);
    }

}
