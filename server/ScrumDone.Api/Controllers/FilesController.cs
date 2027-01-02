using FluentValidation;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Middleware;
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
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPost]
        [EnableRateLimiting(RateLimits.Uploads)]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(FilesService.MaxFileSizeBytes + 1024 * 1024)]   // a little extra for multipart overhead
        [ProducesResponseType(typeof(FileDto), StatusCodes.Status201Created)]
        public async Task<IActionResult> Upload(
            [FromForm] FileUploadDto dto,
            [FromServices] IValidator<FileUploadDto> validator,
            CancellationToken ct)
        {
            BindUploadLabelIds(dto);
            await validator.ValidateAndThrowAsync(dto);
            if (User.GetUserId() is not Guid authorId)
            {
                return Unauthorized();
            }

            return StatusCode(StatusCodes.Status201Created, await _filesService.UploadAsync(dto, authorId, ct));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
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

            return Ok(await _filesService.ListAsync(
                query, userId, User.IsInRole(AppRoles.Standard), User.IsInRole(AppRoles.Admin)));
        }

        // (the file itself, as a download)
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Download([FromRoute] Guid id, CancellationToken ct)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var (response, name) = await _filesService.DownloadAsync(
                id, userId, User.IsInRole(AppRoles.Standard), User.IsInRole(AppRoles.Admin), ct);

            Response.RegisterForDispose(response);                       // releases the bucket connection when done
            return File(response.ResponseStream, "application/octet-stream", name);   // a name makes it an attachment
        }

        // (404 when the file has no thumbnail; the client then falls back to the file itself)
        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/thumbnail")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> DownloadThumbnail([FromRoute] Guid id, CancellationToken ct)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            var response = await _filesService.DownloadThumbnailAsync(
                id, userId, User.IsInRole(AppRoles.Standard), User.IsInRole(AppRoles.Admin), ct);

            Response.RegisterForDispose(response);
            return File(response.ResponseStream, "application/octet-stream", "thumbnail");   // as above, never rendered from our origin
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(FileDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Update(
            [FromRoute] Guid id,
            [FromBody] FileUpdateDto dto,
            [FromServices] IValidator<FileUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _filesService.UpdateAsync(id, dto, userId, User.IsInRole(AppRoles.Admin)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> Remove([FromRoute] Guid id, CancellationToken ct)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            await _filesService.RemoveAsync(id, userId, User.IsInRole(AppRoles.Admin), ct);
            return NoContent();
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPut("{id:guid}/labels")]
        [ProducesResponseType(typeof(IEnumerable<FileLabelDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateLabels(
            [FromRoute] Guid id,
            [FromBody] FileLabelsUpdateDto dto,
            [FromServices] IValidator<FileLabelsUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _filesService.UpdateLabelsAsync(id, dto, userId, User.IsInRole(AppRoles.Admin)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/access")]
        [ProducesResponseType(typeof(IEnumerable<UserSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetAccess([FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _filesService.GetAccessAsync(id, userId, User.IsInRole(AppRoles.Admin)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPatch("{id:guid}/access")]
        [ProducesResponseType(typeof(IEnumerable<UserSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UpdateAccess(
            [FromRoute] Guid id,
            [FromBody] FileAccessUpdateDto dto,
            [FromServices] IValidator<FileAccessUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);
            if (User.GetUserId() is not Guid userId)
            {
                return Unauthorized();
            }

            return Ok(await _filesService.UpdateAccessAsync(id, dto, userId, User.IsInRole(AppRoles.Admin)));
        }

        // multipart clients send LabelIds as repeated form fields; the default binder
        // often leaves the collection empty, so we read the raw form values here
        private void BindUploadLabelIds(FileUploadDto dto)
        {
            if (!Request.HasFormContentType) return;

            var raw = Request.Form["LabelIds"];
            if (raw.Count == 0)
                raw = Request.Form["labelIds"];
            if (raw.Count == 0) return;

            var ids = new List<Guid>();
            foreach (var value in raw)
            {
                if (string.IsNullOrWhiteSpace(value)) continue;
                foreach (var part in value.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
                {
                    if (!Guid.TryParse(part, out var id))
                        throw new BadHttpRequestException($"Invalid label id '{part}'.");
                    ids.Add(id);
                }
            }

            dto.LabelIds = ids;
        }

    }
}
