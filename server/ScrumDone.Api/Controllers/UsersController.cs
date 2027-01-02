using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ScrumDone.Api.Services;
using ScrumDone.Api.Utilities;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Users;
using FluentValidation;
using Microsoft.AspNetCore.Identity;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Auth;
using Microsoft.AspNetCore.Authorization;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Middleware;



namespace ScrumDone.Api.Controllers
{
    [Route("api/[controller]")]
    [ApiController]
    public class UsersController : ControllerBase
    {
        // We don't have login yet, I propose only listing preseeded users
        // As of now we don't log authors anyways (asside from company notes)
        // If time allows we can persue it further with artifitial sessions
        // I would leave ony GET users for now

        private readonly IUsersService _usersService;
        private readonly IProfilePicturesService _profilePicturesService;
        private readonly UserManager<User> _userManager;

        public UsersController(
            IUsersService usersService,
            IProfilePicturesService profilePicturesService,
            UserManager<User> userManager)
        {
            _usersService = usersService;
            _profilePicturesService = profilePicturesService;
            _userManager = userManager;
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet]
        [ProducesResponseType(typeof(PagedResultDto<UserListItemDto>), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetUsers(
            [FromQuery] UserQueryDto query,
            [FromServices] IValidator<UserQueryDto> validator)
        {
            await validator.ValidateAndThrowAsync(query);
            return Ok(await _usersService.GetUsersAsync(query, includeBlocked: User.IsInRole(AppRoles.Admin)));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
        public async Task<IActionResult> GetUser(
            [FromRoute] Guid id)
        {
            return Ok(await _usersService.GetUserAsync(id));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("current")]
        [ProducesResponseType(typeof(PagedResultDto<UserSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetCurrentUser()
        {
            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out var userId))
            {
                return Unauthorized();
            }

            return Ok(await _usersService.GetUserAsync(userId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPatch("current")]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> EditCurrentUser(
            [FromBody] UserUpdateDto dto,
            [FromServices] IValidator<UserUpdateDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out var userId))
            {
                return Unauthorized();
            }

            return Ok(await _usersService.EditUserAsync(userId, dto));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpPut("current/profile-picture")]
        [EnableRateLimiting(RateLimits.Uploads)]
        [Consumes("multipart/form-data")]
        [RequestSizeLimit(ProfilePicturesService.MaxFileSizeBytes + 1024 * 1024)]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        public async Task<IActionResult> UploadCurrentProfilePicture(
            [FromForm] ProfilePictureUploadDto dto,
            [FromServices] IValidator<ProfilePictureUploadDto> validator,
            CancellationToken ct)
        {
            await validator.ValidateAndThrowAsync(dto);

            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out var userId))
            {
                return Unauthorized();
            }

            return Ok(await _profilePicturesService.UploadAsync(userId, dto, ct));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpDelete("current/profile-picture")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        public async Task<IActionResult> DeleteCurrentProfilePicture(CancellationToken ct)
        {
            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out var userId))
            {
                return Unauthorized();
            }

            await _profilePicturesService.RemoveAsync(userId, ct);
            return NoContent();
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/profile-picture")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status401Unauthorized)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetProfilePicture([FromRoute] Guid id, CancellationToken ct)
        {
            var userIdString = _userManager.GetUserId(User);
            if (!Guid.TryParse(userIdString, out _))
            {
                return Unauthorized();
            }

            var (content, contentType) = await _profilePicturesService.DownloadAsync(id, ct);
            Response.RegisterForDispose(content);
            return File(content, contentType);
        }

        // Admin
        [Authorize(Roles = $"{AppRoles.Admin}")]
        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> AdminEditUser(
            [FromRoute] Guid id,
            [FromBody] UserUpdateAsAdminDto dto,
            [FromServices] IValidator<UserUpdateAsAdminDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            return Ok(await _usersService.EditUserAsAdminAsync(id, dto));
        }

        // Admin
        [Authorize(Roles = $"{AppRoles.Admin}")]
        [HttpPut("{id:guid}/block")]
        [ProducesResponseType(typeof(PagedResultDto<UserSummaryDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> RemoveUser(
            [FromRoute] Guid id)
        {
            if (User.GetUserId() is not Guid currentUserId)
            {
                return Unauthorized();
            }

            await _usersService.BlockUserAsync(id, currentUserId);
            return Ok();
        }

        [Authorize(Roles = $"{AppRoles.Admin}")]
        [HttpPut("{id:guid}/unblock")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> UnblockUser([FromRoute] Guid id)
        {
            await _usersService.UnblockUserAsync(id);
            return Ok();
        }

        [Authorize(Roles = $"{AppRoles.Admin}")]
        [HttpPut("{id:guid}/roles")]
        [ProducesResponseType(StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> AddRoles(
            [FromRoute] Guid id,
            [FromBody] UserAddRolesDto dto,
            [FromServices] IValidator<UserAddRolesDto> validator)
        {
            await validator.ValidateAndThrowAsync(dto);

            // Kto zmienia role – serwis nie pozwoli odebrać sobie roli Admin.
            Guid? currentUserId = Guid.TryParse(_userManager.GetUserId(User), out var parsedId) ? parsedId : null;

            return Ok(await _usersService.ModifyRolesAsync(id, dto, currentUserId));
        }

        [Authorize(Roles = $"{AppRoles.Admin},{AppRoles.Manager},{AppRoles.Standard}")]
        [HttpGet("{id:guid}/roles")]
        [ProducesResponseType(typeof(IEnumerable<RoleDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        public async Task<IActionResult> GetRolesOfUser([FromRoute] Guid id)
        {
            return Ok(await _usersService.GetRolesOfUserAsync(id));
        }

        /*
        [HttpGet("{id:guid}")]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status501NotImplemented)]
        public async Task<IActionResult> GetUserById([FromRoute] Guid id)
        {
            return StatusCode(StatusCodes.Status501NotImplemented);
            return Ok(await _usersService.GetUserByIdAsync(id));
        }

        [HttpPost]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status201Created)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)] // idk, what happens if role id is not found
        [ProducesResponseType(StatusCodes.Status501NotImplemented)]
        public async Task<IActionResult> CreateUser(
            [FromBody] UserCreateDto dto,
            [FromServices] IValidator<UserCreateDto> validator
        )
        {
            return StatusCode(StatusCodes.Status501NotImplemented);
            await validator.ValidateAndThrowAsync(dto);
            var result = await _usersService.CreateUserAsync(dto);
            return CreatedAtAction(nameof(GetUserById), new { id = result.Id }, result);
        }

        [HttpPatch("{id:guid}")]
        [ProducesResponseType(typeof(UserSummaryDto), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status501NotImplemented)]
        public async Task<IActionResult> UpdateUser(
            [FromRoute] Guid id,
            [FromBody] UserUpdateDto dto,
            [FromServices] IValidator<UserUpdateDto> validator
        )
        {
            return StatusCode(StatusCodes.Status501NotImplemented);
            await validator.ValidateAndThrowAsync(dto);
            return Ok(await _usersService.UpdateUserAsync(id, dto));
        }

        [HttpDelete("{id:guid}")]
        [ProducesResponseType(StatusCodes.Status204NoContent)]
        [ProducesResponseType(StatusCodes.Status400BadRequest)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status501NotImplemented)]
        public async Task<IActionResult> DeleteUser([FromRoute] Guid id)
        {
            return StatusCode(StatusCodes.Status501NotImplemented);
            await _usersService.DeleteUserAsync(id);
            return NoContent();
        }

        // special
        [HttpGet("/permissions")]
        [ProducesResponseType(typeof(IEnumerable<UserPermissionDto>), StatusCodes.Status200OK)]
        [ProducesResponseType(StatusCodes.Status404NotFound)]
        [ProducesResponseType(StatusCodes.Status501NotImplemented)]
        public async Task<IActionResult> GetUserRoles()
        {
            return StatusCode(StatusCodes.Status501NotImplemented);
            return Ok(await _usersService.GetUserRolesAsync());
        }
        */
    }
}
