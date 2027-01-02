using Bogus.Extensions.UnitedKingdom;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Projects;
using ScrumDone.Api.DTOs.Sprints;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Mappers;
using ScrumDone.Api.Exceptions;
using Bogus.DataSets;
using Bogus.Extensions.Extras;
using Microsoft.AspNetCore.Identity;
using ScrumDone.Api.DTOs.Auth;
using ScrumDone.Api.Controllers.Consts;

namespace ScrumDone.Api.Services
{
    public class UsersService : IUsersService
    {
        public const string AdminRole = AppRoles.Admin;

        private readonly AppDbContext _context;
        private RoleManager<IdentityRole<Guid>> _roleManager;
        private UserManager<User> _userManager;

        public UsersService(AppDbContext context, RoleManager<IdentityRole<Guid>> roleManager, UserManager<User> userManager)
        {
            _context = context;
            _roleManager = roleManager;
            _userManager = userManager;
        }

        public async Task<PagedResultDto<UserListItemDto>> GetUsersAsync(UserQueryDto query, bool includeBlocked)
        {
            var usersFromDb = await _context.Users
                .OrderByDescending(u => u.Name)
                .ThenBy(u => u.Id)
                .ToListAsync();
            
            var total = usersFromDb.Count();

            var users = usersFromDb
                .Skip((query.Page -1) * query.Limit)
                .Take(query.Limit)
                .Select(u => u.ToListItemDto(includeBlocked));

            return new PagedResultDto<UserListItemDto>(users, query.Page, query.Limit, total);
        }

        public async Task<UserSummaryDto> GetUserAsync(Guid userId)
        {
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);

            if (user is null)
            {
                throw new NotFoundException(nameof(User), userId);
            }

            var userDto = user.ToSummaryDto();

            return userDto;
        }

        public async Task<UserSummaryDto> EditUserAsync(Guid userId, UserUpdateDto dto)
        {
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);

            if (user is null)
            {
                throw new NotFoundException(nameof(User), userId);
            }

            if (dto.SetProperties.Contains(nameof(dto.Name))) user.Name = dto.Name;

            await _context.SaveChangesAsync();
            var userDto = user.ToSummaryDto();

            return userDto;
        }

        public async Task<UserSummaryDto> EditUserAsAdminAsync(Guid userId, UserUpdateAsAdminDto dto)
        {
            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == userId);

            if (user is null)
            {
                throw new NotFoundException(nameof(User), userId);
            }
            await using var transaction = await _context.Database.BeginTransactionAsync();

            if (dto.SetProperties.Contains(nameof(dto.Name))) user.Name = dto.Name!.Trim(); ;

            if (dto.SetProperties.Contains(nameof(dto.UserName)))
            {
                var userName = dto.UserName!.Trim();
                var normalizedUserName = _userManager.NormalizeName(userName);

                if (await _context.Users.AnyAsync(u => u.Id != userId && u.NormalizedUserName == normalizedUserName))
                    throw new ConflictException($"Some user already uses this username: {userName}");

                if (await _context.Invitations.AnyAsync(i =>
                        i.UserName.ToLower() == userName.ToLower() && i.ExpiresAt > DateTimeOffset.UtcNow))
                    throw new ConflictException($"This username is already reserved by a pending invitation: {userName}");

                await _userManager.SetUserNameAsync(user, userName);
            }

            if (dto.SetProperties.Contains(nameof(dto.Email)))
            {
                var email = dto.Email!.Trim().ToLowerInvariant();
                var normalizedEmail = _userManager.NormalizeEmail(email);

                if (await _context.Users.AnyAsync(u => u.Id != userId && u.NormalizedEmail == normalizedEmail))
                    throw new ConflictException($"Some user already uses this email address: {email}");

                if (await _context.Invitations.AnyAsync(i =>
                        i.Email.ToLower() == email && i.ExpiresAt > DateTimeOffset.UtcNow))
                    throw new ConflictException($"This email is already reserved by a pending invitation: {email}");

                await _userManager.SetEmailAsync(user, email);
            }

            await _context.SaveChangesAsync();
            await transaction.CommitAsync();

            return user.ToSummaryDto();
        }

        public async Task BlockUserAsync(Guid id, Guid currentUserId)
        {
            // Jedyny admin po zablokowaniu siebie nie miałby jak się odblokować.
            if (id == currentUserId)
            {
                throw new BadRequestException("You cannot block your own account.");
            }

            var user = await _context.Users.FirstOrDefaultAsync(u => u.Id == id);

            if (user is null)
            {
                throw new NotFoundException(nameof(User), id);
            }
            await using var transaction = await _context.Database.BeginTransactionAsync();
            await _userManager.SetLockoutEnabledAsync(user, true);
            await _userManager.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
            await _userManager.UpdateSecurityStampAsync(user);
            await transaction.CommitAsync();
        } 

        public async Task UnblockUserAsync(Guid id)
        {
            var user = await _userManager.FindByIdAsync(id.ToString())
                ?? throw new NotFoundException(nameof(User), id);

            var result = await _userManager.SetLockoutEndDateAsync(user, null);
            if (!result.Succeeded)
                throw new BadRequestException(string.Join(" ", result.Errors.Select(e => e.Description)));
        }

        public async Task<IEnumerable<RoleDto>> GetRolesOfUserAsync(Guid userId)
        {
            var user = await _userManager.FindByIdAsync(userId.ToString())
                ?? throw new NotFoundException(nameof(User), userId);

            return await GetRoleDtosAsync(user);
        }

        public async Task<IEnumerable<RoleDto>> ModifyRolesAsync(Guid id, UserAddRolesDto dto, Guid? currentUserId)
        {
            if (dto.RolesIds.Count == 0)
                throw new BadRequestException("At least one role is required.");

            var roleIds = dto.RolesIds.Distinct().ToList();

            var rolesAddNames = await _roleManager.Roles
                .Where(r => roleIds.Contains(r.Id))
                .Select(r => r.Name!)
                .ToListAsync();

            var rolesRemoveNames = await _roleManager.Roles
                .Where(r => !roleIds.Contains(r.Id))
                .Select(r => r.Name!)
                .ToListAsync();

            if (rolesAddNames.Count != roleIds.Count)
                throw new BadRequestException("One or more roles were not found.");

            var user = await _userManager.FindByIdAsync(id.ToString());
            if (user is null)
            {
                throw new NotFoundException(nameof(User), id);
            }
            if (rolesAddNames.Count == 0)
            {
                throw new BadRequestException("No valid role provided");
            }

            // Admin nie może odebrać roli Admin samemu sobie (np. przez pomyłkę – nie miałby jak jej odzyskać).
            // Sprawdzane przed transakcją, więc role zostają nietknięte.
            if (currentUserId == id
                && rolesRemoveNames.Contains(AdminRole)
                && await _userManager.IsInRoleAsync(user, AdminRole))
            {
                throw new BadRequestException("You cannot remove your own Admin role.");
            }

            await using var transaction = await _context.Database.BeginTransactionAsync();

            foreach (var role in rolesAddNames)
            {
                if (!await _userManager.IsInRoleAsync(user, role))
                {
                    var result = await _userManager.AddToRoleAsync(user, role);
                    if (!result.Succeeded)
                        throw new BadRequestException(string.Join(" ", result.Errors.Select(e => e.Description)));
                }
            }

            foreach (var role in rolesRemoveNames)
            {
                if (await _userManager.IsInRoleAsync(user, role))
                {
                    var result = await _userManager.RemoveFromRoleAsync(user, role);
                    if (!result.Succeeded)
                        throw new BadRequestException(string.Join(" ", result.Errors.Select(e => e.Description)));
                }
            }

            await transaction.CommitAsync();

            return await GetRoleDtosAsync(user);
        }

        private async Task<List<RoleDto>> GetRoleDtosAsync(User user)
        {
            var roleNames = await _userManager.GetRolesAsync(user);

            return await _roleManager.Roles
                .Where(r => r.Name != null && roleNames.Contains(r.Name))
                .Select(r => new RoleDto(r.Id, r.Name!))
                .ToListAsync();
        }
    }
}
