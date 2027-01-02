using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Middleware;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Controllers
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class ReportsController : ControllerBase
    {
        private readonly UserManager<User> _userManager;
        private readonly IReportsService _reportsService;

        public ReportsController(UserManager<User> userManager,
            IReportsService reportsService)
        {
            _userManager = userManager;
            _reportsService = reportsService;
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpPost("save/{reportId:guid}")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> SaveReport(
            [FromRoute] Guid reportId,
            [FromBody] SaveReportDto dto,
            [FromServices] IValidator<SaveReportDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _reportsService.SaveReportAsync(reportId, dto, userId);

            return Ok();
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("{reportId:guid}")]
        [ProducesResponseType(typeof(ReportDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetReport(
            [FromRoute] Guid reportId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.GetReportAsync(reportId));
        }
        
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("all")]
        [ProducesResponseType(typeof(PagedResultDto<ReportSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetAvailableReports(
            [FromQuery] GetReportsQuery query,
            [FromServices] IValidator<GetReportsQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.GetAvailableReportsAsync(query, userId));
        } 

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpDelete("{reportId:guid}")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveReport(
            [FromRoute] Guid reportId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _reportsService.RemoveReportAsync(reportId, userId);

            return Ok();
        }  

        /// <summary>
        /// Workload of people from all projects. No userIds = everyone.
        /// </summary>
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("workload")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<ReportWorkloadDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetTeamWorkloadReport([FromQuery] Guid[]? userIds)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.CreateWorkloadReportAsync(null, userIds ?? [], userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("workload/{projectId:guid}")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<ReportWorkloadDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetWorkloadReport([FromRoute] Guid projectId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.CreateWorkloadReportAsync(projectId, [], userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("sprints/{projectId:guid}")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<ReportSprintsDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprintsReport(
            [FromRoute] Guid projectId, 
            [FromQuery] SprintsReportQuery query,
            [FromServices] IValidator<SprintsReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.CreateSprintReportAsync(projectId, query.nPastSprints, userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("sprints-velocity/{projectId:guid}")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<ReportVelocityDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprintsVelocityReport(
            [FromRoute] Guid projectId, 
            [FromQuery] SprintsReportQuery query,
            [FromServices] IValidator<SprintsReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.CreateVelocityReportAsync(projectId, query.nPastSprints, userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("completed-report")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<CompletedReportDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCompletedReport(
            [FromQuery] CompletedReportQuery query,
            [FromServices] IValidator<CompletedReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.CreateCompletedReportAsync(query, userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("burnup-report/{sprintId:guid}")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<SprintBurnupReportDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetBurnupReport([FromRoute] Guid sprintId)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }  

            return Ok(await _reportsService.CreateSprintBurnupReportAsync(sprintId, userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager}")]
        [HttpGet("risks-report")]
        [EnableRateLimiting(RateLimits.ReportGeneration)]
        [ProducesResponseType(typeof(ReportEnvelopeDto<ProjectsAtRiskReportDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetProjectsAtRiskReport(
            [FromQuery] Guid? companyId,
            [FromQuery] bool onlyActive = true)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _reportsService.CreateProjectsAtRiskReportAsync(companyId, onlyActive, userId));
        }
    }
}
