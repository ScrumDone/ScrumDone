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

        [HttpGet("workload/{id}")]
        [ProducesResponseType(typeof(ReportWorkloadDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetWorkloadReport([FromRoute] Guid id)
        {
            return Ok(await _reportsService.CreateWorkloadReport(id));
        }

        [HttpGet("sprints/{id}")]
        [ProducesResponseType(typeof(ReportWorkloadDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprintsReport(
            [FromRoute] Guid id, 
            [FromQuery] SprintsReportQuery query,
            [FromServices] IValidator<SprintsReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            return Ok(await _reportsService.CreateSprintReport(id, query.nPastSprints));
        }

        [HttpGet("sprints-velocity/{id}")]
        [ProducesResponseType(typeof(ReportWorkloadDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetSprintsVelocityReport(
            [FromRoute] Guid id, 
            [FromQuery] SprintsReportQuery query,
            [FromServices] IValidator<SprintsReportQuery> validator)
        {
            await validator.ValidateAndThrowAsync(query);

            return Ok(await _reportsService.CreateVelocityReport(id, query.nPastSprints));
        }
    }
}
