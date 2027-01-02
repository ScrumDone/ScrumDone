using Bogus.DataSets;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic;
using ScrumDone.Api.Controllers.Consts;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Hubs;
using ScrumDone.Api.Mappers;
using System.ComponentModel;
using System.Net.NetworkInformation;
using System.Reflection.Emit;
using static Microsoft.EntityFrameworkCore.DbLoggerCategory;

namespace ScrumDone.Api.Services
{
    public class AssignmentsService : IAssignmentsService
    {
        private readonly AppDbContext _context;
        private readonly IFilesService _filesService;
        private readonly INotificationsService _notificationsService;
        private readonly AssignmentBroadcaster _broadcaster;

        public AssignmentsService(
            AppDbContext context, IFilesService filesService,
            INotificationsService notificationsService, AssignmentBroadcaster broadcaster)
        {
            _context = context;
            _filesService = filesService;
            _notificationsService = notificationsService;
            _broadcaster = broadcaster;
        }

        public const int MaxFamilySize = 100;               // must not exceed the maximum page size
        private const string BlockedStatusName = "Blocked"; // the only status outside the Kanban order

        public sealed class FamilyRow
        {
            public Guid Id { get; set; }
            public Guid? ParentAssignmentId { get; set; }
            public int Depth { get; set; }
        }

        private Task<List<FamilyRow>> LoadFamilyRowsAsync(Guid memberId) =>
            _context.Database.SqlQuery<FamilyRow>($"""
            WITH RECURSIVE up AS (
                SELECT "Id", "ParentAssignmentId", 0 AS hops
                FROM "Assignments" WHERE "Id" = {memberId} AND "IsDeleted" = false
                UNION ALL
                SELECT a."Id", a."ParentAssignmentId", up.hops + 1
                FROM "Assignments" a JOIN up ON a."Id" = up."ParentAssignmentId"
                WHERE a."IsDeleted" = false AND up.hops < 100
            ),
            tree AS (
                SELECT "Id", "ParentAssignmentId", 0 AS depth FROM up WHERE "ParentAssignmentId" IS NULL
                UNION ALL
                SELECT c."Id", c."ParentAssignmentId", t.depth + 1
                FROM "Assignments" c JOIN tree t ON c."ParentAssignmentId" = t."Id"
                WHERE c."IsDeleted" = false AND t.depth < 100
            )
            SELECT "Id", "ParentAssignmentId", depth AS "Depth" FROM tree
            """).ToListAsync();

        // ids of the task and everything below it
        private static HashSet<Guid> SubtreeIds(Guid rootId, List<FamilyRow> family)
        {
            var byParent = family.Where(r => r.ParentAssignmentId != null)
                .ToLookup(r => r.ParentAssignmentId!.Value, r => r.Id);
            var result = new HashSet<Guid> { rootId };
            var queue = new Queue<Guid>([rootId]);
            while (queue.Count > 0)
                foreach (var child in byParent[queue.Dequeue()])
                    if (result.Add(child)) queue.Enqueue(child);
            return result;
        }

        // a parent may not be further along than its child. Blocked is exempt on either side.
        private static void EnsureNotAhead(string parentName, AssignmentStatus parent, string childName, AssignmentStatus child)
        {
            if (parent.Name == BlockedStatusName || child.Name == BlockedStatusName) return;
            if (parent.Order > child.Order)
                throw new ConflictException(
                    $"'{parentName}' cannot be further along than its subtask '{childName}'. Move the subtask forward or the parent back first.");
        }

        // puts the task (with its subtree) under a new parent, or detaches it (null). The caller saves.
        private async Task<Assignment?> MoveUnderAsync(Assignment task, Guid? newParentId)
        {
            Assignment? newParent = null;

            if (newParentId is { } parentId)
            {
                newParent = await _context.Assignments.Include(a => a.Status).FirstOrDefaultAsync(a => a.Id == parentId)
                    ?? throw new NotFoundException(nameof(Assignment), parentId);

                if (newParent.ProjectId != task.ProjectId)
                    throw new BadRequestException("A subtask must be in the same project as its parent.");

                var subtree = SubtreeIds(task.Id, await LoadFamilyRowsAsync(task.Id));
                if (subtree.Contains(parentId))
                    throw new BadRequestException("A task cannot be placed under itself or under one of its own subtasks.");

                // moving within the same tree doesn't change its size, only moving in from outside does
                var target = await LoadFamilyRowsAsync(parentId);
                if (target.All(r => r.Id != task.Id) && target.Count + subtree.Count > MaxFamilySize)
                    throw new ConflictException($"A task family can have at most {MaxFamilySize} tasks.");
            }

            task.ParentAssignmentId = newParentId;
            return newParent;
        }

        private async Task EnsureProjectMembersAsync(Guid projectId, IReadOnlyCollection<Guid> userIds)
        {
            var memberCount = await _context.ProjectUserMTMTable
                .CountAsync(m => m.ProjectId == projectId && userIds.Contains(m.UserId));

            if (memberCount != userIds.Count)
                throw new BadRequestException("Every assignee must be a member of the project.");
        }

        private Task NotifyAboutAssignmentAsync(string typeName, Guid id, string name, IEnumerable<Guid> userIds, Guid authorId) =>
            _notificationsService.NotifyAsync(typeName, userIds, authorId, id,
                new NotificationItem { ResourceType = NotificationResourceType.Assignment, ResourceId = id, Name = name });

        private async Task NotifyIfBlockedAsync(AssignmentDetailDto task, Guid userId)
        {
            if (task.Status.Name != BlockedStatusName) return;

            var managerIds = await _context.ProjectUserMTMTable
                .Where(m => m.ProjectId == task.ProjectId
                            && _context.UserRoles.Any(ur => ur.UserId == m.UserId
                                && _context.Roles.Any(r => r.Id == ur.RoleId && r.Name == AppRoles.Manager)))
                .Select(m => m.UserId)
                .ToListAsync();

            await NotifyAboutAssignmentAsync(NotificationTypeNames.AssignmentBlocked, task.Id, task.Name, managerIds, userId);
        }

        private async Task<Assignment?> LoadParentAsync(Assignment task) =>
            task.ParentAssignmentId is { } parentId
                ? await _context.Assignments.Include(a => a.Status).FirstAsync(a => a.Id == parentId)
                : null;

        // checks the status against the parent and the subtasks, then sets it if it differs. The caller saves.
        private async Task ApplyStatusAsync(Assignment task, Guid statusId, Assignment? parent)
        {
            var status = await _context.AssignmentStatuses.FirstOrDefaultAsync(s => s.Id == statusId)
                ?? throw new NotFoundException(nameof(AssignmentStatus), statusId);

            if (parent != null)
                EnsureNotAhead(parent.Name, parent.Status, task.Name, status);

            if (task.StatusId == status.Id) return;

            var children = await _context.Assignments.AsNoTracking().Include(a => a.Status)
                .Where(a => a.ParentAssignmentId == task.Id).ToListAsync();
            foreach (var child in children)
                EnsureNotAhead(task.Name, status, child.Name, child.Status);

            task.StatusId = status.Id;
            task.CompletedAt = status.Name == "Done" ? DateTimeOffset.UtcNow : null;
        }

        public async Task<PagedResultDto<AssignmentListItemDto>> GetAssignmentsAsync(AssignmentQueryDto dto, Guid? userId = null)
        {
            var q = _context.Assignments
                .AsNoTracking()
                .AsQueryable();

            if (userId is not null)
            {
                q = q.Where(a => a.Project.TeamMembers.Any(tm => tm.UserId == userId));
            }

            if (dto.ProjectIds?.Any() == true)
            {
                q = q.Where(t =>
                    dto.ProjectIds.Contains(t.ProjectId));
            }

            if (dto.Backlog == true)
            {
                q = q.Where(t =>
                    t.SprintId == null);
            }
            else if (dto.SprintIds?.Any() == true)
            {
                q = q.Where(t =>
                    t.SprintId.HasValue &&
                    dto.SprintIds.Contains(t.SprintId.Value));
            }

            if (dto.AssigneeIds?.Any() == true)
            {
                q = q.Where(t =>
                    t.Assignees.Any(a =>
                        dto.AssigneeIds.Contains(a.UserId)));
            }

            if (dto.PriorityIds?.Any() == true)
            {
                q = q.Where(t =>
                    t.PriorityId.HasValue &&
                    dto.PriorityIds.Contains(t.PriorityId.Value));
            }

            if (dto.StatusIds?.Any() == true)
            {
                q = q.Where(t =>
                    dto.StatusIds.Contains(t.StatusId));
            }

            if (dto.LabelIds?.Any() == true)
            {
                q = q.Where(t =>
                    t.Labels.Any(l =>
                        dto.LabelIds.Contains(l.AssignmentLabelId)));
            }

            if (dto.ExcludeNoDeadline == true && (!dto.DueOnOrAfter.HasValue && !dto.DueOnOrBefore.HasValue))
            {
                q = q.Where(t =>
                    t.DueDate != null);
            }
            else
            {
                if (dto.DueOnOrAfter.HasValue)
                {
                    q = dto.ExcludeNoDeadline == true
                        ? q.Where(t => t.DueDate >= dto.DueOnOrAfter.Value)
                        : q.Where(t => t.DueDate >= dto.DueOnOrAfter.Value || t.DueDate == null);
                }

                if (dto.DueOnOrBefore.HasValue)
                {
                    q = dto.ExcludeNoDeadline == true
                        ? q.Where(t => t.DueDate <= dto.DueOnOrBefore.Value)
                        : q.Where(t => t.DueDate <= dto.DueOnOrBefore.Value || t.DueDate == null);
                }
            }

            var totalCount = await q.CountAsync();

            var items = await q
                .OrderBy(t => t.DueDate == null)
                .ThenBy(t => t.DueDate)
                .ThenByDescending(t => t.Priority != null ? t.Priority.Order : 0)
                .ThenBy(t => t.Id)
                .Skip((dto.Page - 1) * dto.Limit)
                .Take(dto.Limit)
                .Select(t => new AssignmentListItemDto(
                    t.Id,
                    t.Name,
                    t.Description,
                    t.CreatedAt,
                    t.UpdatedAt,
                    t.DueDate,
                    t.TimeEstimate,
                    new AssignmentStatusDto(t.Status.Id, t.Status.Name, t.Status.HexColor, t.Status.Order),
                    t.Priority != null
                        ? new AssignmentPriorityDto(t.Priority.Id, t.Priority.Name, t.Priority.HexColor, t.Priority.Order)
                        : null,
                    t.Assignees.Select(a => new UserSummaryDto(
                        a.User.Id,
                        a.User.Name,
                        a.User.ProfilePictureUrl != null && a.User.ProfilePictureUrl.StartsWith("avatars/")
                            ? "/api/users/" + a.User.Id + "/profile-picture?v=" + a.User.UpdatedAt.UtcTicks
                            : null)),
                    t.Labels.Select(l => new AssignmentLabelDto(
                        l.AssignmentLabel.Id,
                        l.AssignmentLabel.Name,
                        l.AssignmentLabel.HexColor)),
                    t.ProjectId,
                    t.Project.Name,
                    t.SprintId,
                    t.ParentAssignmentId,
                    t.SubAssignments.Count()
                ))
                .AsSplitQuery()
                .ToListAsync();

            var results = new PagedResultDto<AssignmentListItemDto>
            (
                items,
                dto.Page,
                dto.Limit,
                totalCount
            );

            return results;
        }

        public async Task<AssignmentDetailDto> GetAssignmentByIdAsync(Guid id, Guid? userId = null)
        {
            if (userId is not null)
            {
                if (!await _context.Assignments.AnyAsync(a => a.Id == id && a.Project.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var assignment = await _context.Assignments
                .AsSingleQuery() // small result, splitting only adds round trips
                .Where(t => t.Id == id)
                .Select(t => new AssignmentDetailDto
                (
                    t.Id,
                    t.Name,
                    t.Description,
                    t.CreatedAt,
                    t.UpdatedAt,
                    t.DueDate,
                    t.TimeEstimate,
                    new AssignmentStatusDto(t.Status.Id, t.Status.Name, t.Status.HexColor, t.Status.Order),
                    t.Priority != null
                        ? new AssignmentPriorityDto(t.Priority.Id, t.Priority.Name, t.Priority.HexColor, t.Priority.Order)
                        : null,
                    t.Assignees.Select(a => new UserSummaryDto(
                        a.User.Id,
                        a.User.Name,
                        a.User.ProfilePictureUrl != null && a.User.ProfilePictureUrl.StartsWith("avatars/")
                            ? "/api/users/" + a.User.Id + "/profile-picture?v=" + a.User.UpdatedAt.UtcTicks
                            : null)),
                    t.Labels.Select(l => new AssignmentLabelDto(
                        l.AssignmentLabel.Id,
                        l.AssignmentLabel.Name,
                        l.AssignmentLabel.HexColor)),
                    t.Project.Name,
                    t.ProjectId,
                    t.Sprint != null ? t.Sprint.Name : null,
                    t.SprintId,
                    t.ParentAssignment != null ? t.ParentAssignment.Name : null,
                    t.ParentAssignmentId,
                    t.SubAssignments.Count()
                ))
                .FirstOrDefaultAsync()
                ?? throw new NotFoundException(nameof(Assignment), id);

            return assignment;
        }

        public async Task<AssignmentDetailDto> CreateAssignmentAsync(AssignmentCreateDto dto, Guid userId)
        {
            AssignmentStatus status;

            if (dto.StatusId.HasValue)
            {
                status = await _context.AssignmentStatuses
                    .FirstOrDefaultAsync(s => s.Id == dto.StatusId.Value)
                    ?? throw new NotFoundException(nameof(AssignmentStatus), dto.StatusId.Value);
            }
            else
            {
                status = await _context.AssignmentStatuses
                    .FirstOrDefaultAsync(s => s.Order == 0)
                    ?? throw new InvalidOperationException("Default assignment status is not configured.");
            }

            if (dto.SprintId.HasValue)
            {
                await EnsureSprintBelongsToProjectAsync(dto.SprintId.Value, dto.ProjectId);
            }

            var assigneeIds = dto.AssigneeIds?.ToList() ?? [];
            await EnsureProjectMembersAsync(dto.ProjectId, assigneeIds);

            var now = DateTimeOffset.UtcNow;

            Assignment? parent = null;
            if (dto.ParentAssignmentId is { } parentId)
            {
                parent = await _context.Assignments.Include(a => a.Status).FirstOrDefaultAsync(a => a.Id == parentId)
                    ?? throw new NotFoundException(nameof(Assignment), parentId);

                if (parent.ProjectId != dto.ProjectId)
                    throw new BadRequestException("A subtask must be in the same project as its parent.");
                if ((await LoadFamilyRowsAsync(parent.Id)).Count >= MaxFamilySize)
                    throw new ConflictException($"A task family can have at most {MaxFamilySize} tasks.");

                EnsureNotAhead(parent.Name, parent.Status, dto.Name, status);   // a new subtask may not start behind its parent
            }

            var assignment = new Assignment
            {
                Id = Guid.NewGuid(),
                Name = dto.Name,
                Description = dto.Description,
                DueDate = dto.DueDate,
                TimeEstimate = dto.TimeEstimate,
                ProjectId = dto.ProjectId,
                ParentAssignmentId = parent?.Id,
                SprintId = dto.SprintId,
                StatusId = status.Id,
                PriorityId = dto.PriorityId,
                CompletedAt = status.Name == "Done" ? now : null,
                AddedToSprintAt = dto.SprintId.HasValue ? now : null,
                Assignees = assigneeIds.Select(aId => new AssignmentUserMTMRelation
                {
                    UserId = aId
                    //AssignmentId = Id
                }).ToList(),
                Labels = dto.LabelIds?.Select(lId => new AssignmentAssignmentLabelMTMRelation
                {
                    AssignmentLabelId = lId
                    //AssignmentId = Id
                }).ToList() ?? []
            };

            _context.Assignments.Add(assignment);
            await _context.SaveChangesAsync();

            await NotifyAboutAssignmentAsync(
                NotificationTypeNames.AssignmentAssigned, assignment.Id, assignment.Name, assigneeIds, userId);

            // I think extra roundtrip justified here bacause of many relationships created
            // Side benefit is adding fault tolerance
            // Eliminate this db hit by calling all needed data right away in case of performance issues
            var result = await GetAssignmentByIdAsync(assignment.Id);
            await NotifyIfBlockedAsync(result, userId);

            return result;
        }

        public async Task<AssignmentDetailDto> UpdateAssignmentAsync(Guid id, AssignmentUpdateDto dto, Guid userId)
        {
            var now = DateTimeOffset.UtcNow;
            
            var assignment = await _context.Assignments
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

            var dueDateChanged = dto.SetProperties.Contains(nameof(dto.DueDate)) && assignment.DueDate != dto.DueDate;

            if (dto.SetProperties.Contains(nameof(dto.Name))) assignment.Name = dto.Name!;
            if (dto.SetProperties.Contains(nameof(dto.Description))) assignment.Description = dto.Description;
            if (dto.SetProperties.Contains(nameof(dto.DueDate))) assignment.DueDate = dto.DueDate;
            if (dto.SetProperties.Contains(nameof(dto.TimeEstimate))) assignment.TimeEstimate = dto.TimeEstimate;
            if (dto.SetProperties.Contains(nameof(dto.PriorityId))) assignment.PriorityId = dto.PriorityId;
            if (dto.SetProperties.Contains(nameof(dto.SprintId)) && assignment.SprintId != dto.SprintId)
            {
                if (dto.SprintId.HasValue)
                {
                    await EnsureSprintBelongsToProjectAsync(dto.SprintId.Value, assignment.ProjectId);
                }

                assignment.SprintId = dto.SprintId;
                
                if(dto.SprintId != null)
                {
                    assignment.AddedToSprintAt = now;
                }
                else
                {
                    assignment.AddedToSprintAt = null;
                }

            }

            var statusChanged = dto.SetProperties.Contains(nameof(dto.StatusId)) && assignment.StatusId != dto.StatusId;
            var parentChanged = dto.SetProperties.Contains(nameof(dto.ParentAssignmentId))
                                && assignment.ParentAssignmentId != dto.ParentAssignmentId;

            // parent changes within a project run one at a time, otherwise two concurrent ones could form a cycle
            await using var transaction = parentChanged ? await _context.Database.BeginTransactionAsync() : null;
            if (parentChanged)
                await _context.Database.ExecuteSqlAsync(
                    $"SELECT pg_advisory_xact_lock(hashtext({assignment.ProjectId.ToString()}))");

            if (statusChanged || parentChanged)
            {
                var parent = parentChanged
                    ? await MoveUnderAsync(assignment, dto.ParentAssignmentId)
                    : await LoadParentAsync(assignment);

                // the task's status AFTER this request
                await ApplyStatusAsync(assignment, statusChanged ? dto.StatusId!.Value : assignment.StatusId, parent);
            }
            //if (dto.SetProperties.Contains(nameof(dto.ProjectId))) assignment.ProjectId = dto.ProjectId!.Value;

            await _context.SaveChangesAsync();
            if (transaction != null) await transaction.CommitAsync();

            var result = await GetAssignmentByIdAsync(assignment.Id);

            if (statusChanged) await NotifyIfBlockedAsync(result, userId);
            if (dueDateChanged && result.Status.Name != "Done")
            {
                await NotifyAboutAssignmentAsync(NotificationTypeNames.AssignmentDueDateChanged, result.Id, result.Name,
                    result.Assignees.Select(a => a.Id), userId);
            }

            return result;
        }

        private async Task EnsureSprintBelongsToProjectAsync(Guid sprintId, Guid projectId)
        {
            var sprint = await _context.Sprints
                .Where(s => s.Id == sprintId)
                .Select(s => new { s.ProjectId })
                .FirstOrDefaultAsync()
                ?? throw new NotFoundException(nameof(Sprint), sprintId);

            if (sprint.ProjectId != projectId)
            {
                throw new BadRequestException("Sprint does not belong to the assignment's project.");
            }
        }

        // Only for StandardUser
        public async Task<AssignmentDetailDto> MinimalUpdateAssignmentAsync(Guid id, AssignmentUpdateDto dto, Guid userId)
        {
            if (!await _context.Assignments.AnyAsync(a => a.Id == id && a.Project.TeamMembers.Any(tm => tm.UserId == userId)))
            {
                throw new UnauthorizedAccessException();
            }

            var assignment = await _context.Assignments
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

            if (dto.SetProperties.Contains(nameof(dto.Name))) throw new UnauthorizedAccessException();
            if (dto.SetProperties.Contains(nameof(dto.Description))) throw new UnauthorizedAccessException();
            if (dto.SetProperties.Contains(nameof(dto.DueDate))) throw new UnauthorizedAccessException();
            if (dto.SetProperties.Contains(nameof(dto.TimeEstimate))) throw new UnauthorizedAccessException();
            if (dto.SetProperties.Contains(nameof(dto.PriorityId))) throw new UnauthorizedAccessException();
            if (dto.SetProperties.Contains(nameof(dto.SprintId))) throw new UnauthorizedAccessException();
            if (dto.SetProperties.Contains(nameof(dto.ParentAssignmentId))) throw new UnauthorizedAccessException();

            var statusChanged = dto.SetProperties.Contains(nameof(dto.StatusId)) && assignment.StatusId != dto.StatusId;
            if (statusChanged)
                await ApplyStatusAsync(assignment, dto.StatusId!.Value, await LoadParentAsync(assignment));

            //if (dto.SetProperties.Contains(nameof(dto.ProjectId))) assignment.ProjectId = dto.ProjectId!.Value;

            await _context.SaveChangesAsync();

            var result = await GetAssignmentByIdAsync(assignment.Id);
            if (statusChanged) await NotifyIfBlockedAsync(result, userId);

            return result;
        }

        public async Task DeleteAssignmentAsync(Guid id, Guid userId)
        {
            var assignment = await _context.Assignments
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

            var files = await _context.Files
                .Where(f => f.AssignmentId == id || f.Message!.AssignmentId == id)
                .ToListAsync();

            _context.Files.RemoveRange(files);

            // the children become root tasks of their own trees. No status check is needed, because they have no parent any more.
            var children = await _context.Assignments.Where(a => a.ParentAssignmentId == id).ToListAsync();
            foreach (var child in children) child.ParentAssignmentId = null;

            var assigneeIds = await _context.AssignmentUserMTMTable
                .Where(a => a.AssignmentId == id)
                .Select(a => a.UserId)
                .ToListAsync();

            _context.Assignments.Remove(assignment);
            await _context.SaveChangesAsync();

            await _filesService.DeleteObjectsAsync(files);

            // the assignment cannot be opened anymore, its project can
            await _notificationsService.NotifyAsync(NotificationTypeNames.AssignmentDeleted, assigneeIds, userId, null,
                new NotificationItem
                {
                    ResourceType = NotificationResourceType.Assignment, Name = assignment.Name, ProjectId = assignment.ProjectId
                });
        }

        public async Task<AssignmentFamilyDto> GetFamilyAsync(Guid id, Guid? userId = null)
        {
            if (userId is not null)
            {
                if (!await _context.Assignments.AnyAsync(a => a.Id == id && a.Project.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                }
            }

            var rows = await LoadFamilyRowsAsync(id);
            if (rows.Count == 0) throw new NotFoundException(nameof(Assignment), id);

            var ids = rows.Select(r => r.Id).ToList();
            var details = await _context.Assignments.AsNoTracking()
                .Where(a => ids.Contains(a.Id))
                .Select(a => new
                {
                    a.Id,
                    a.Name,
                    a.SprintId,
                    a.DueDate,
                    Status = new AssignmentStatusDto(a.Status.Id, a.Status.Name, a.Status.HexColor, a.Status.Order)
                })
                .ToDictionaryAsync(a => a.Id);

            // depth-first order: a parent, then each of its children with their own subtrees (no recursion)
            var byParent = rows.Where(r => r.ParentAssignmentId != null).ToLookup(r => r.ParentAssignmentId!.Value);
            var root = rows.First(r => r.Depth == 0);
            var ordered = new List<FamilyRow>();
            var stack = new Stack<FamilyRow>([root]);
            while (stack.Count > 0)
            {
                var node = stack.Pop();
                ordered.Add(node);
                foreach (var child in byParent[node.Id].OrderByDescending(c => details[c.Id].Name))
                    stack.Push(child);                       // pushed in reverse, so they come out alphabetically
            }

            var nodes = ordered.Select(r => new AssignmentFamilyNodeDto(
                r.Id, details[r.Id].Name, r.ParentAssignmentId, r.Depth,
                details[r.Id].Status, details[r.Id].SprintId, details[r.Id].DueDate)).ToList();

            return new AssignmentFamilyDto(root.Id, nodes.Count, MaxFamilySize, nodes);
        }

        public async Task<IEnumerable<UserSummaryDto>> UpdateAssigneesAsync(Guid id, AssignmentAssigneesUpdateDto dto, Guid userId)
        {
            var assignment = await _context.Assignments
                .Include(t => t.Assignees)
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

            var toRemove = assignment.Assignees
                .Where(a => !dto.UserIds.Contains(a.UserId))
                .ToList();
            _context.RemoveRange(toRemove);


            var toAdd = dto.UserIds
                .Where(uid => !assignment.Assignees
                .Any(a => a.UserId == uid))
                .ToList();

            await EnsureProjectMembersAsync(assignment.ProjectId, toAdd);

            foreach (var uid in toAdd)
                assignment.Assignees.Add(new AssignmentUserMTMRelation { UserId = uid });

            var removedIds = toRemove.Select(a => a.UserId).ToList();
            await _context.SaveChangesAsync();

            await NotifyAboutAssignmentAsync(NotificationTypeNames.AssignmentAssigned, id, assignment.Name, toAdd, userId);
            await NotifyAboutAssignmentAsync(NotificationTypeNames.AssignmentUnassigned, id, assignment.Name, removedIds, userId);

            // load users for return
            var users = await _context.Users
                .Where(u => dto.UserIds.Contains(u.Id))
                .ToListAsync();

            return users.Select(u => u.ToSummaryDto());
        }

        public async Task<IEnumerable<AssignmentLabelDto>> UpdateLabelsAsync(Guid id, AssignmentLabelsUpdateDto dto, Guid? userId = null)
        {
            var assignment = await _context.Assignments
                .Include(t => t.Labels)
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

            if (userId is not null && !await _context.Projects.AnyAsync(p => p.Id == assignment.ProjectId && p.TeamMembers.Any(tm => tm.UserId == userId)))
            {
                throw new UnauthorizedAccessException();
            }

            var toRemove = assignment.Labels
                .Where(a => !dto.LabelIds.Contains(a.AssignmentLabelId))
                .ToList();
            _context.RemoveRange(toRemove);


            var toAdd = dto.LabelIds
                .Where(uid => !assignment.Labels
                .Any(a => a.AssignmentLabelId == uid))
                .ToList();

            foreach (var uid in toAdd)
                assignment.Labels.Add(new AssignmentAssignmentLabelMTMRelation { AssignmentLabelId = uid });

            await _context.SaveChangesAsync();


            // load labels for return
            var labels = await _context.AssignmentLabels
                .Where(l => dto.LabelIds.Contains(l.Id))
                .ToListAsync();

            return labels.Select(l => new AssignmentLabelDto(
                l.Id,
                l.Name,
                l.HexColor
            ));
        }

        // messages

        public async Task<PagedResultDto<MessageDto>> GetMessagesForAssignmentAsync(Guid id, MessagesQueryDto query, Guid userId, bool isStandardUser)
        {
            if (!await _context.Assignments.AnyAsync(a => a.Id == id))
            {
                throw new NotFoundException(nameof(Assignment), id);
            }

            if (isStandardUser)
            {
               if (!await _context.Assignments.AnyAsync(a => a.Id == id && a.Project.TeamMembers.Any(tm => tm.UserId == userId)))
                {
                    throw new UnauthorizedAccessException();
                } 
            }
            
            var messagesFromDb = await _context.Messages
                .IgnoreQueryFilters()
                .AsNoTracking()
                .Where(m => m.AssignmentId == id)
                .OrderBy(m => m.CreatedAt)
                .Include(m => m.Author)
                .Include(m => m.Reactions)
                .ToListAsync();

            var childrenLookup = messagesFromDb
                .Where(m => m.ParentMessageId != null)
                .ToLookup(m => m.ParentMessageId!.Value);

            var flatSorted = new List<MessageDto>();
            var rootMessages = messagesFromDb
                .Where(m => m.ParentMessageId == null)
                .Reverse();

            Flatten(rootMessages, childrenLookup, flatSorted, userId);

            var total = flatSorted.Count;
            var messages = flatSorted
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .ToList();

            var messagesPaginated = new PagedResultDto<MessageDto>(messages, query.Page, query.Limit, total);
            return messagesPaginated;
        }

        private void Flatten(IEnumerable<Message> messages, ILookup<Guid, Message> lookup, List<MessageDto> flatSorted, Guid userId)
        {
            foreach (var message in messages)
            {
                var dto = message.ToDto(userId);
                if (message.IsDeleted) 
                {
                    dto.Text = string.Empty;
                }

                flatSorted.Add(dto);

                var responses = lookup[message.Id];
                if (responses.Any())
                {
                    Flatten(responses, lookup, flatSorted, userId);
                }
            }
        }

        public async Task<MessageDto> CreateMessageForAssignmentAsync(Guid id, MessageCreateDto dto, Guid authorId)
        {
            var message = await BuildMessageAsync(id, dto, authorId);

            _context.Messages.Add(message);
            await _context.SaveChangesAsync();

            return await AnnounceMessageAsync(message);
        }

        public async Task<MessageDto> CreateMessageWithFilesAsync(
            Guid id, MessageCreateDto dto, IReadOnlyList<IFormFile> files, Guid authorId, CancellationToken ct)
        {
            var message = await BuildMessageAsync(id, dto, authorId);
            await _filesService.SaveMessageWithFilesAsync(message, files, ct);

            return await AnnounceMessageAsync(message);
        }

        // Sends the saved message to everyone who has the assignment open and notifies those it concerns.
        private async Task<MessageDto> AnnounceMessageAsync(Message message)
        {
            var id = message.AssignmentId;
            var result = message.ToDto(message.AuthorId);
            await _broadcaster.SendAsync(id, LiveEvents.MessageCreated, result);

            var assignment = await _context.Assignments
                .Where(a => a.Id == id)
                .Select(a => new { a.Name, AssigneeIds = a.Assignees.Select(u => u.UserId).ToList() })
                .FirstAsync();

            // the author of the parent message, unless they have left the project
            var repliedToIds = await _context.Messages
                .Where(m => m.Id == message.ParentMessageId && m.Assignment.Project.TeamMembers.Any(tm => tm.UserId == m.AuthorId))
                .Select(m => m.AuthorId)
                .ToListAsync();

            // all assignees hear about every comment and reply, but one person never twice about the same one
            var item = new NotificationItem
            {
                ResourceType = NotificationResourceType.Message, ResourceId = message.Id, Name = assignment.Name, AssignmentId = id
            };
            await _notificationsService.NotifyAsync(
                NotificationTypeNames.MessageReply, repliedToIds, message.AuthorId, id, item);
            await _notificationsService.NotifyAsync(
                NotificationTypeNames.MessageCreated, assignment.AssigneeIds.Except(repliedToIds), message.AuthorId, id, item);

            return result;
        }

        // Checks access and the parent message; the caller saves the result.
        private async Task<Message> BuildMessageAsync(Guid id, MessageCreateDto dto, Guid authorId)
        {
            var assignmentExist = await _context.Assignments.AnyAsync(a => a.Id == id);

            if (!assignmentExist)
            {
                throw new NotFoundException(nameof(Assignment), id);
            }

            if (!await _context.Assignments.AnyAsync(a => a.Id == id && a.Project.TeamMembers.Any(tm => tm.UserId == authorId)))
            {
                throw new UnauthorizedAccessException();
            }

            if (dto.ParentMessageId.HasValue)
            {
                var parentMessageExist = await _context.Messages.AnyAsync(m => m.Id == dto.ParentMessageId && m.AssignmentId == id);
                if (!parentMessageExist)
                {
                    throw new NotFoundException(nameof(Message), dto.ParentMessageId.Value);
                }
            }


            return new Message
            {
                Id = Guid.NewGuid(),
                AssignmentId = id,
                ParentMessageId = dto.ParentMessageId,
                Text = dto.Text,
                AuthorId = authorId,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow,
                IsDeleted = false
            };
        }

        // priorities

        public async Task<IEnumerable<AssignmentPriorityDto>> GetPrioritiesAsync()
        {
            var priorities = await _context.AssignmentPriorities
                .OrderBy(p => p.Order)
                .ToListAsync();

            return priorities.Select(p => new AssignmentPriorityDto(
                p.Id,
                p.Name,
                p.HexColor,
                p.Order
            )); 
        }

        // statuses

        public async Task<IEnumerable<AssignmentStatusDto>> GetStatusesAsync()
        {
            var statuses = await _context.AssignmentStatuses
                .OrderBy(s => s.Order)
                .ToListAsync();
                
            var total = statuses.Count();
            
            return statuses.Select(s => new AssignmentStatusDto(
                s.Id,
                s.Name,
                s.HexColor,
                s.Order
            ));
        }
    }
}
