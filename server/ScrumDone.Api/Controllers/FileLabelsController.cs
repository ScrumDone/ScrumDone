using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.Services;

namespace ScrumDone.Api.Controllers
{
    [Authorize]
    [Route("api/file-labels")]
    [ApiController]
    public class FileLabelsController : ControllerBase
    {
        private readonly IFileLabelsService _fileLabelsService;

        public FileLabelsController(IFileLabelsService fileLabelsService)
        {
            _fileLabelsService = fileLabelsService;
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet]
        [ProducesResponseType(typeof(IEnumerable<FileLabelDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetFileLabels()
        {
            return Ok(await _fileLabelsService.GetFileLabelsAsync());
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPost]
        [ProducesResponseType(typeof(FileLabelDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> CreateFileLabel(
            [FromBody] FileLabelCreateDto dto,
            [FromServices] IValidator<FileLabelCreateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            var result = await _fileLabelsService.CreateFileLabelAsync(dto);
            return CreatedAtAction(nameof(GetFileLabels), result);
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(FileLabelDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status409Conflict)]
        public async Task<IActionResult> UpdateFileLabel(
            [FromRoute] Guid id,
            [FromBody] FileLabelUpdateDto dto,
            [FromServices] IValidator<FileLabelUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _fileLabelsService.UpdateFileLabelAsync(id, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DeleteFileLabel([FromRoute] Guid id)
        {
            await _fileLabelsService.DeleteFileLabelAsync(id);
            return NoContent();
        }
    }
}
