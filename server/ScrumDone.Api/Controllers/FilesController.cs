using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;

namespace ScrumDone.Api.Controllers
{
    [Authorize]
    [Route("api/[controller]")]
    [ApiController]
    public class FilesController : ControllerBase
    {
        private readonly IFilesService _filesService;
        public FilesController(IFilesService filesService)
        {
            _filesService = filesService;
        }

        // (multipart/form-data with one field named "file")
        [HttpPost]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(FilesService.MaxFileSizeBytes + 1024 * 1024)]   // a little extra for multipart overhead
        [ProducesResponseType(typeof(FileDto), StatusCodes.Status201Created)]
        public async Task<IActionResult> Upload(
            [FromForm] FileUploadDto dto,
            [FromServices] IValidator<FileUploadDto> validator,
            CancellationToken ct)
        {
            await validator.ValidateAndThrowAsync(dto);
            if (User.GetUserId() is not Guid authorId)
            {
                return Unauthorized();
            }

            return StatusCode(StatusCodes.Status201Created, await _filesService.UploadAsync(dto, authorId, ct));
        }

        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<FileDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> List(
            [FromQuery] FilesQueryDto query,
            [FromServices] IValidator<FilesQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _filesService.ListAsync(query, userId));
        }

        // (the file itself, as a download)
        [HttpGet("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Download([FromRoute] Guid id, CancellationToken ct)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var (response, name) = await _filesService.DownloadAsync(id, userId, ct);

            Response.RegisterForDispose(response);                       // releases the bucket connection when done
            return File(response.ResponseStream, "application/octet-stream", name);   // a name makes it an attachment
        }

        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Remove([FromRoute] Guid id, CancellationToken ct)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _filesService.RemoveAsync(id, userId, ct);
            return NoContent();
        }

    }
}
