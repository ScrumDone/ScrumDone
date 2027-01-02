using Bogus.DataSets;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Microsoft.VisualBasic;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Assignments;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Files;
using ScrumDone.Api.DTOs.Messages;
using ScrumDone.Api.DTOs.Users;
using ScrumDone.Api.Exceptions;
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

        public AssignmentsService(AppDbContext context, IFilesService filesService)
        {
            _context = context;
            _filesService = filesService;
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
                    //t.Subtasks.Select(s => s.Id).ToList(),
                    t.ProjectId,
                    t.Project.Name,
                    t.SprintId
                //t.ParentAssignmentId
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
                    t.SprintId
                ))
                .FirstOrDefaultAsync()
                ?? throw new NotFoundException(nameof(Assignment), id);

            return assignment;
        }

        public async Task<AssignmentDetailDto> CreateAssignmentAsync(AssignmentCreateDto dto)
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

            var now = DateTimeOffset.UtcNow;

            var assignment = new Assignment
            {
                Id = Guid.NewGuid(),
                Name = dto.Name,
                Description = dto.Description,
                DueDate = dto.DueDate,
                TimeEstimate = dto.TimeEstimate,
                ProjectId = dto.ProjectId,
                SprintId = dto.SprintId,
                StatusId = status.Id,
                PriorityId = dto.PriorityId,
                CompletedAt = status.Name == "Done" ? now : null,
                AddedToSprintAt = dto.SprintId.HasValue ? now : null,
                Assignees = dto.AssigneeIds?.Select(aId => new AssignmentUserMTMRelation
                {
                    UserId = aId
                    //AssignmentId = Id
                }).ToList() ?? [],
                Labels = dto.LabelIds?.Select(lId => new AssignmentAssignmentLabelMTMRelation
                {
                    AssignmentLabelId = lId
                    //AssignmentId = Id
                }).ToList() ?? []
            };

            _context.Assignments.Add(assignment);
            await _context.SaveChangesAsync();

            // I think extra roundtrip justified here bacause of many relationships created
            // Side benefit is adding fault tolerance
            // Eliminate this db hit by calling all needed data right away in case of performance issues
            return await GetAssignmentByIdAsync(assignment.Id);
        }

        public async Task<AssignmentDetailDto> UpdateAssignmentAsync(Guid id, AssignmentUpdateDto dto)
        {
            var now = DateTimeOffset.UtcNow;
            
            var assignment = await _context.Assignments
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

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

            if (dto.SetProperties.Contains(nameof(dto.StatusId)) && assignment.StatusId != dto.StatusId)
            {
                assignment.StatusId = dto.StatusId!.Value;

                var status = await _context.AssignmentStatuses.FirstOrDefaultAsync(s => s.Id == dto.StatusId.Value);
                if (status == null)
                {
                    throw new NotFoundException(nameof(AssignmentStatus), dto.StatusId.Value);
                }
                
                if (status.Name == "Done")
                {
                    assignment.CompletedAt = now;
                }
                else
                {
                    assignment.CompletedAt = null;
                }
            } 
            //if (dto.SetProperties.Contains(nameof(dto.ProjectId))) assignment.ProjectId = dto.ProjectId!.Value;

            await _context.SaveChangesAsync();

            return await GetAssignmentByIdAsync(assignment.Id);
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
            var now = DateTimeOffset.UtcNow;
            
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

            if (dto.SetProperties.Contains(nameof(dto.StatusId)) && assignment.StatusId != dto.StatusId)
            {
                assignment.StatusId = dto.StatusId!.Value;

                var status = await _context.AssignmentStatuses.FirstOrDefaultAsync(s => s.Id == dto.StatusId.Value);
                if (status == null)
                {
                    throw new NotFoundException(nameof(AssignmentStatus), dto.StatusId.Value);
                }
                
                if (status.Name == "Done")
                {
                    assignment.CompletedAt = now;
                }
                else
                {
                    assignment.CompletedAt = null;
                }
            } 
            //if (dto.SetProperties.Contains(nameof(dto.ProjectId))) assignment.ProjectId = dto.ProjectId!.Value;

            await _context.SaveChangesAsync();

            return await GetAssignmentByIdAsync(assignment.Id);
        }

        public async Task DeleteAssignmentAsync(Guid id)
        {
            var assignment = await _context.Assignments
                .FirstOrDefaultAsync(t => t.Id == id)
                ?? throw new NotFoundException(nameof(Assignment), id);

            var files = await _context.Files
                .Where(f => f.AssignmentId == id || f.Message!.AssignmentId == id)
                .ToListAsync();

            _context.Files.RemoveRange(files);
            _context.Assignments.Remove(assignment);
            await _context.SaveChangesAsync();

            await _filesService.DeleteObjectsAsync(files);

            return;
        }

        public async Task<IEnumerable<UserSummaryDto>> UpdateAssigneesAsync(Guid id, AssignmentAssigneesUpdateDto dto)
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

            foreach (var uid in toAdd)
                assignment.Assignees.Add(new AssignmentUserMTMRelation { UserId = uid });

            await _context.SaveChangesAsync();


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

            return message.ToDto(authorId);
        }

        public async Task<MessageDto> CreateMessageWithFilesAsync(
            Guid id, MessageCreateDto dto, IReadOnlyList<IFormFile> files, Guid authorId, CancellationToken ct)
        {
            var message = await BuildMessageAsync(id, dto, authorId);
            await _filesService.SaveMessageWithFilesAsync(message, files, ct);

            return message.ToDto(authorId);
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
