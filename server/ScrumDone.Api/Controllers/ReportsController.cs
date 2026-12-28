using FluentValidation;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Reports;
using ScrumDone.Api.Services;

namespace ScrumDone.Api.Controllers
{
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

        [HttpGet("workload/{projectId}")]
        [ProducesResponseType(typeof(ReportWorkloadDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetWorkloadReport([FromRoute] Guid projectId)
        {
            return Ok(await _reportsService.CreateWorkloadReport(projectId));
        }

        [HttpGet("sprints/{projectId}")]
        [ProducesResponseType(typeof(ReportWorkloadDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprintsReport(
            [FromRoute] Guid projectId, 
            [FromQuery] SprintsReportQuery query,
            [FromServices] IValidator<SprintsReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            return Ok(await _reportsService.CreateSprintReport(projectId, query.nPastSprints));
        }

        [HttpGet("sprints-velocity/{projectId}")]
        [ProducesResponseType(typeof(ReportWorkloadDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprintsVelocityReport(
            [FromRoute] Guid projectId, 
            [FromQuery] SprintsReportQuery query,
            [FromServices] IValidator<SprintsReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            return Ok(await _reportsService.CreateVelocityReport(projectId, query.nPastSprints));
        }
    }
}
