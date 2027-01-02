using Microsoft.AspNetCore.SignalR;
using Microsoft.EntityFrameworkCore;
using ScrumDone.Api.Data;
using ScrumDone.Api.DTOs.Common;
using ScrumDone.Api.DTOs.Notifications;
using ScrumDone.Api.Exceptions;
using ScrumDone.Api.Hubs;
using ScrumDone.Api.Mappers;

namespace ScrumDone.Api.Services
{
    public class NotificationsService : INotificationsService
    {
        private static readonly TimeZoneInfo TimeZone = TimeZoneInfo.FindSystemTimeZoneById("Europe/Warsaw");
        private const int ReminderHour = 7;

        // Merging reads a notification and writes it back, so at the same time two would lose each other's items
        private static readonly SemaphoreSlim MergeLock = new(1, 1);

        private readonly AppDbContext _context;
        private readonly IHubContext<LiveHub> _hub;
        private readonly ILogger<NotificationsService> _logger;

        public NotificationsService(AppDbContext context, IHubContext<LiveHub> hub, ILogger<NotificationsService> logger)
        {
            _context = context;
            _hub = hub;
            _logger = logger;
        }

        public async Task<PagedResultDto<NotificationDto>> GetNotificationsAsync(NotificationQueryDto query, Guid userId)
        {
            var q = _context.Notifications
                .AsNoTracking()
                .Where(n => n.NotifiedId == userId);

            if (query.IsRead.HasValue)
            {
                q = q.Where(n => n.IsRead == query.IsRead.Value);
            }

            var total = await q.CountAsync();

            var notifications = await q
                .Include(n => n.Author)
                .Include(n => n.NotificationType)
                .OrderByDescending(n => n.CreatedAt)
                .ThenBy(n => n.Id)
                .Skip((query.Page - 1) * query.Limit)
                .Take(query.Limit)
                .ToListAsync();

            return new PagedResultDto<NotificationDto>(
                notifications.Select(n => ToDto(n, n.NotificationType, n.Author)), query.Page, query.Limit, total);
        }

        public async Task MarkAsReadAsync(Guid id, Guid userId)
        {
            var notification = await _context.Notifications
                .FirstOrDefaultAsync(n => n.Id == id && n.NotifiedId == userId)
                ?? throw new NotFoundException(nameof(Notification), id);

            notification.IsRead = true;
            await _context.SaveChangesAsync();
        }

        public async Task MarkAllAsReadAsync(Guid userId)
        {
            var unread = await _context.Notifications
                .Where(n => n.NotifiedId == userId && !n.IsRead)
                .ToListAsync();

            foreach (var notification in unread) notification.IsRead = true;
            await _context.SaveChangesAsync();
        }

        public async Task NotifyAsync(
            string typeName, IEnumerable<Guid> userIds, Guid? authorId, Guid? resourceId, params NotificationItem[] items)
        {
            try
            {
                // nobody is notified about their own action, blocked users about nothing
                var now = DateTimeOffset.UtcNow;
                var ids = userIds.ToList();
                var recipientIds = await _context.Users
                    .Where(u => ids.Contains(u.Id) && u.Id != authorId && (u.LockoutEnd == null || u.LockoutEnd <= now))
                    .Select(u => u.Id)
                    .ToListAsync();
                if (recipientIds.Count == 0) return;

                var type = await _context.NotificationTypes.FirstAsync(t => t.Name == typeName);
                var author = await _context.Users.FirstOrDefaultAsync(u => u.Id == authorId);

                List<Notification> notifications;
                await MergeLock.WaitAsync();
                try
                {
                    // an unread notification about the same thing is moved to the top instead of adding another one
                    notifications = resourceId == null ? [] : await _context.Notifications
                        .Where(n => recipientIds.Contains(n.NotifiedId) && !n.IsRead
                                    && n.NotificationTypeId == type.Id && n.ResourceId == resourceId)
                        .ToListAsync();

                    foreach (var userId in recipientIds.Except(notifications.Select(n => n.NotifiedId)).ToList())
                    {
                        var notification = new Notification
                        {
                            Id = Guid.NewGuid(),
                            NotificationTypeId = type.Id,
                            ResourceId = resourceId,
                            NotifiedId = userId
                        };
                        _context.Notifications.Add(notification);
                        notifications.Add(notification);
                    }

                    foreach (var notification in notifications)
                    {
                        notification.CreatedAt = now;
                        notification.AuthorId = authorId;

                        // keep what was mentioned before, so that it can still be opened
                        notification.Items.RemoveAll(old => items.Any(i => i.ResourceId == old.ResourceId));
                        notification.Items.AddRange(items.Select(i => new NotificationItem
                        {
                            ResourceType = i.ResourceType,
                            ResourceId = i.ResourceId,
                            Name = i.Name,
                            AssignmentId = i.AssignmentId,
                            ProjectId = i.ProjectId
                        }));
                    }

                    await _context.SaveChangesAsync();
                }
                finally
                {
                    MergeLock.Release();
                }

                foreach (var notification in notifications)
                {
                    await _hub.Clients.User(notification.NotifiedId.ToString())
                        .SendAsync(LiveEvents.Notification, ToDto(notification, type, author));
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Sending notification {Type} for {ResourceId} failed", typeName, resourceId);
            }
        }

        // One summary per user per day, sent in the morning. Safe to call repeatedly.
        public async Task SendDeadlineRemindersAsync(DateTimeOffset now)
        {
            var localNow = TimeZoneInfo.ConvertTime(now, TimeZone);
            if (localNow.Hour < ReminderHour) return;

            var today = StartOfDay(localNow.Date);
            var tomorrow = StartOfDay(localNow.Date.AddDays(1));
            var dayAfter = StartOfDay(localNow.Date.AddDays(2));

            var due = await _context.AssignmentUserMTMTable
                .Where(r => r.Assignment.DueDate >= tomorrow && r.Assignment.DueDate < dayAfter
                            && r.Assignment.Status.Name != "Done" && r.Assignment.Project.IsActive)
                .OrderBy(r => r.Assignment.DueDate)
                .Select(r => new { r.UserId, r.AssignmentId, r.Assignment.Name })
                .ToListAsync();

            var alreadyReminded = await _context.Notifications
                .Where(n => n.NotificationType.Name == NotificationTypeNames.AssignmentsDueTomorrow && n.CreatedAt >= today)
                .Select(n => n.NotifiedId)
                .ToListAsync();

            foreach (var tasks in due.GroupBy(r => r.UserId).Where(g => !alreadyReminded.Contains(g.Key)))
            {
                await NotifyAsync(NotificationTypeNames.AssignmentsDueTomorrow, [tasks.Key], null, null,
                    tasks.Select(t => new NotificationItem
                    {
                        ResourceType = NotificationResourceType.Assignment, ResourceId = t.AssignmentId, Name = t.Name
                    }).ToArray());
            }
        }

        // in UTC, because Postgres accepts only that
        private static DateTimeOffset StartOfDay(DateTime date) =>
            new(TimeZoneInfo.ConvertTimeToUtc(date, TimeZone));

        private static NotificationDto ToDto(Notification n, NotificationType type, User? author) => new(
            n.Id, n.IsRead, n.CreatedAt, type.Name, type.HexColor,
            n.Items.Select(i => new NotificationItemDto(i.ResourceType, i.ResourceId, i.Name, i.AssignmentId, i.ProjectId)).ToList(),
            author?.ToSummaryDto());
    }
}
